// A web page running on the TV, in a browser of its own (browser.js): loaded
// out of sight, with its videos waiting for its turn, and a picture of it
// taken to show whenever the page can't be (player.js).
'use strict';
const fs = require('fs');
const path = require('path');
const { startBrowser } = require('./browser.js');
const { WORLD, SOURCE } = require('./in_page.js');
const { takePagePicture, checkSite, newPicture } = require('./webshot.js');

const LOAD_MS = 60 * 1000; // a page that takes longer counts as not loading
const QUIET_MS = 500; // done once nothing has been fetched for this long,
const SETTLE_MS = 8000; // or this long after its load event
const LENGTH_MS = 3000; // for its videos to say how long they are
const DRAWN_MS = 100; // for what was put over it to be drawn
const SIZE_MS = 3000; // for its window to be the TV's size, after a turn
const RESTART_MS = 60 * 1000; // a browser that didn't start is left alone this long
const NOT_WAITED_FOR = ['Media', 'EventSource', 'WebSocket', 'Ping']; // they may never end

// Chromium's names for what webshot.js's isNetworkFailure has by number.
const NETWORK_FAILURE = /^net::ERR_((CONNECTION|NAME|SSL|ADDRESS|TUNNEL|PROXY|SOCKET|SOCKS)_\w+|TIMED_OUT|NETWORK_CHANGED|NETWORK_ACCESS_DENIED|INTERNET_DISCONNECTED|EMPTY_RESPONSE|HTTP2_PROTOCOL_ERROR|CONTENT_LENGTH_MISMATCH|INCOMPLETE_CHUNKED_ENCODING|QUIC_PROTOCOL_ERROR)$/;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// `screen` is screen.js's; `workspace` is the page's own on it; `dir` is for
// its browser's files, and `pictures` for the pictures.
class LivePage {
  constructor({ screen, workspace, dir, pictures }) {
    Object.assign(this, { screen, workspace, dir, pictures });
    this.up = false; // a page has loaded, and is watched
    this.whole = () => false; // whether its videos start again at each turn
    this.onStop = null; // (why): its page is gone, though nobody asked
    this.browser = null;
    this.failedAt = -Infinity;
    this.started = 0;
  }

  get running() { return Boolean(this.browser); }

  // How long its browser has run, in milliseconds.
  get age() { return this.browser ? Date.now() - this.browser.startedAt : 0; }

  // ---------- Its browser ----------

  async open() {
    if (this.browser) return;
    if (Date.now() - this.failedAt < RESTART_MS) throw new Error("the browser didn't start a moment ago");
    const profile = path.join(this.dir, 'browser-' + this.workspace + '-' + (++this.started));
    let browser;
    try {
      browser = await startBrowser({ start: (args, options) => this.screen.startPage('chromium', args, this.workspace, options), profile });
      this.pid = browser.child.pid;
      const pages = (await browser.send('Target.getTargets')).targetInfos.filter((t) => t.type === 'page');
      if (!pages.length) throw new Error('the browser has no page');
      this.target = pages[0].targetId;
      this.worlds = new Map(); // session + context id -> { session, id, frame }
      this.session = (await browser.send('Target.attachToTarget', { targetId: this.target, flatten: true })).sessionId;
      browser.onEvent = (method, params, session) => this.heard(method, params, session);
      browser.onEnd = (why) => this.ended(why);
      if (browser.ended) throw new Error(browser.ended);
      this.browser = browser;
      await browser.send('Target.setDiscoverTargets', { discover: true });
      const tree = await this.send('Page.getFrameTree');
      this.frame = tree.frameTree.frame.id;
      await this.send('Network.enable');
      await this.send('Page.setLifecycleEventsEnabled', { enabled: true });
      await this.prepare(this.session);
    } catch (e) {
      this.failedAt = Date.now();
      this.browser = null;
      if (browser) browser.stop();
      throw e;
    }
  }

  // The page's session, or that of a frame in it with a process of its own.
  async prepare(session) {
    const send = (method, params) => this.browser.send(method, params, session);
    await Promise.all([
      send('Page.enable'),
      send('Runtime.enable'),
      send('Inspector.enable'),
      send('Page.addScriptToEvaluateOnNewDocument', { source: SOURCE, worldName: WORLD }),
      send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: true, flatten: true, filter: [{ type: 'iframe' }] }),
    ]);
  }

  send(method, params, timeout) {
    if (!this.browser) return Promise.reject(new Error('it has no browser'));
    return this.browser.send(method, params, this.session, timeout);
  }

  ended(why) {
    this.browser = null;
    this.up = false;
    if (this.loading) this.loading.fail(new Error(why));
    else if (this.onStop) this.onStop(why);
  }

  // Ends its browser, on purpose.
  stop() {
    const { browser } = this;
    this.browser = null;
    this.up = false;
    if (browser) browser.stop();
    if (this.loading) this.loading.fail(new Error('it was stopped'));
  }

  heard(method, params, session) {
    const { browser } = this;
    if (!browser) return;
    const quietly = (sent) => { sent.catch(() => {}); };
    if (method === 'Runtime.executionContextCreated') {
      const { id, name, auxData } = params.context;
      if (name !== WORLD) return;
      const world = { session, id, frame: auxData && auxData.frameId };
      this.worlds.set(session + ' ' + id, world);
      if (this.held) quietly(this.inWorld(world, 'tvbox.hold()'));
    } else if (method === 'Runtime.executionContextDestroyed') {
      this.worlds.delete(session + ' ' + params.executionContextId);
    } else if (method === 'Runtime.executionContextsCleared' || method === 'Target.detachedFromTarget') {
      const gone = method === 'Target.detachedFromTarget' ? params.sessionId : session;
      for (const [key, world] of this.worlds) if (world.session === gone) this.worlds.delete(key);
    } else if (method === 'Target.attachedToTarget') {
      const child = params.sessionId;
      quietly(this.prepare(child).catch(() => {}).then(() => browser.send('Runtime.runIfWaitingForDebugger', {}, child)));
    } else if (method === 'Target.targetCreated') {
      const { type, targetId } = params.targetInfo;
      if (type === 'page' && targetId !== this.target) quietly(browser.send('Target.closeTarget', { targetId }));
    } else if (method === 'Page.javascriptDialogOpening') {
      // "Leave this page?" is a yes, as it is the box that is leaving.
      quietly(browser.send('Page.handleJavaScriptDialog', { accept: params.type === 'beforeunload' }, session));
    } else if (method === 'Inspector.targetCrashed' && session === this.session) {
      browser.stop();
      this.ended('it crashed');
    } else if (this.loading && session === this.session) {
      this.loading.heard(method, params);
    } else if (this.up && session === this.session) {
      // One that loads itself again, or goes elsewhere, and can't get there.
      const why = unreached(method, params, this.frame);
      if (why) {
        browser.stop();
        this.ended(why);
      }
    }
  }

  // ---------- In the page ----------

  async inWorld({ session, id }, expression, timeout) {
    if (!this.browser) throw new Error('it has no browser');
    const { result, exceptionDetails } = await this.browser.send('Runtime.evaluate', { expression, contextId: id, returnByValue: true }, session, timeout);
    if (exceptionDetails) throw new Error((exceptionDetails.exception && exceptionDetails.exception.description) || exceptionDetails.text);
    return result.value;
  }

  // In the page itself, whose answer counts.
  top(expression, timeout) {
    const world = [...this.worlds.values()].filter((w) => w.frame === this.frame).pop();
    return world ? this.inWorld(world, expression, timeout) : Promise.reject(new Error('the page is changing'));
  }

  // And in every frame in it, where one that can't answer is let be.
  async everywhere(expression, timeout) {
    const frames = [...this.worlds.values()].filter((w) => w.frame !== this.frame);
    return Promise.all([this.top(expression, timeout), ...frames.map((w) => this.inWorld(w, expression, timeout).catch(() => null))]);
  }

  // Its videos wait, those it starts later too, until go().
  hold() { this.held = true; return this.everywhere('tvbox.hold(' + Boolean(this.whole()) + ')'); }

  go(timeout) { this.held = false; return this.everywhere('tvbox.go()', timeout); }

  // Whether a video on it plays. Rejects when the page doesn't answer.
  async plays(timeout) { return (await this.everywhere('tvbox.plays()', timeout)).some(Boolean); }

  // The seconds of the longest video in view on it, or 0.
  async longest() {
    for (const end = Date.now() + LENGTH_MS; ; await sleep(100)) {
      const all = (await this.everywhere('tvbox.longest()')).filter(Boolean);
      if (all.every((one) => one.known) || Date.now() >= end) return Math.max(0, ...all.map((one) => one.seconds));
    }
  }

  // Puts the address code and the strip over it: { key, code, strip }, drawn
  // again only under another key, or when they are gone.
  async draw({ key, code, strip }, timeout) {
    const name = JSON.stringify(key);
    if (await this.top('tvbox.isUp(' + name + ')', timeout)) return;
    await this.top('tvbox.draw(' + name + ', ' + JSON.stringify({ code, strip }) + ')', timeout);
  }

  show() { return this.screen.front(this.workspace, this.pid); }

  // ---------- Loading ----------

  // Nothing is on it.
  blank() {
    this.held = true;
    this.up = false;
    this.send('Page.navigate', { url: 'about:blank' }).catch(() => {});
  }

  // Loads a page, out of sight, and takes a picture of it: { file }, with
  // `incomplete` when pieces of it never arrived; or { file, refused }, where
  // the picture is a note, as the site won't let the box in.
  // With `video`, the seconds of its longest one, if it has any.
  // `over` is what will be over it (draw), drawn once the picture is taken;
  // `whole()` says whether its videos start again at each turn.
  async load(url, width, height, { signal, filterName, over, whole = () => false } = {}) {
    await this.open();
    this.whole = whole;
    if (signal && signal.aborted) throw new Error('it was stopped');
    return takePagePicture(url, width, height, {
      dir: this.pictures,
      signal,
      filterName,
      check: (at) => checkSite(at, { userAgent: this.browser ? this.browser.userAgent : undefined }),
      take: () => this.capture(url, width, height, signal, over),
    });
  }

  async capture(url, width, height, signal, over) {
    if (signal && signal.aborted) throw new Error('it was stopped');
    this.up = false;
    const back = await this.screen.aside(this.workspace, this.pid);
    const loading = this.loading = new Loading(url, this.frame);
    const onAbort = () => loading.fail(new Error('it was stopped'));
    const timer = setTimeout(() => loading.fail(new Error('it took over ' + LOAD_MS / 1000 + ' seconds')), LOAD_MS);
    if (signal) signal.addEventListener('abort', onAbort);
    if (signal && signal.aborted) onAbort();
    try {
      return await Promise.race([loading.failed, this.loadNow(loading, url, width, height, over)]);
    } finally {
      clearTimeout(timer);
      if (signal) signal.removeEventListener('abort', onAbort);
      this.loading = null;
      await back().catch(() => this.stop()); // it would stay where nobody sees it
    }
  }

  async loadNow(loading, url, width, height, over) {
    // Once it has failed or been stopped, it does nothing more to the page,
    // where the next load may have begun.
    const on = () => { if (loading.over) throw new Error('it was stopped'); };
    this.held = false; // some pages aren't done until a video has begun
    // From an empty page: an address with a # loads nothing over itself.
    await this.send('Page.navigate', { url: 'about:blank' });
    for (const end = Date.now() + SIZE_MS; Date.now() < end; await sleep(100)) {
      on();
      const { result } = await this.send('Runtime.evaluate', { expression: '[innerWidth, innerHeight]', returnByValue: true });
      if (Math.abs(result.value[0] - width) <= 2 && Math.abs(result.value[1] - height) <= 2) break;
    }
    on();
    loading.gone = null;
    const { errorText, loaderId } = await this.send('Page.navigate', { url }, LOAD_MS);
    if (errorText) throw new Error(errorText);
    loading.first = loaderId;
    if (loading.newest !== loaderId) loading.newest = null; // the page before it
    await loading.done();
    on();
    if (loading.gone) throw new Error(loading.gone);
    const incomplete = loading.missing();
    const dpr = (await this.send('Runtime.evaluate', { expression: 'devicePixelRatio', returnByValue: true })).result.value;
    const clip = dpr === 1 ? {} : { clip: { x: 0, y: 0, width, height, scale: 1 / dpr } };
    on();
    const { data } = await this.send('Page.captureScreenshot', { format: 'png', ...clip }, LOAD_MS);
    on();
    const video = await this.longest().catch(() => 0);
    on();
    await this.hold();
    on();
    if (over) {
      await this.draw(over);
      await sleep(DRAWN_MS);
      on();
    }
    if (loading.gone) throw new Error(loading.gone);
    this.up = true;
    const file = newPicture(this.pictures);
    fs.writeFileSync(file, Buffer.from(data, 'base64'));
    return Object.assign({ file }, incomplete ? { incomplete } : {}, video ? { video } : {});
  }
}

// Why what the page went to can't be shown, or null.
function unreached(method, p, frame) {
  if (method === 'Page.frameNavigated' && p.frame.id === frame && p.frame.unreachableUrl) return "it went to a page that can't be reached";
  if (method === 'Network.responseReceived' && p.type === 'Document' && p.frameId === frame && p.response.status >= 400) return 'it went to a page that answered ' + p.response.status;
  return null;
}

// One load: whether it is done, and which pieces of the page never arrived.
// Only those from the page's own host count (and where it redirects to): ads
// and trackers fail all the time. One asked for again that then arrived is fine.
class Loading {
  constructor(url, frame) {
    this.frame = frame;
    this.over = false; // it failed, or was stopped
    this.failed = new Promise((resolve, reject) => { this.fail = (e) => { this.over = true; reject(e); }; });
    this.failed.catch(() => {});
    this.hosts = new Set([new URL(url).host]);
    this.asked = new Map(); // request id -> { url, waited }
    this.lost = new Map(); // address without its query -> why
    this.loads = new Set(); // documents whose load event has come
    this.newest = null; // the document it is on
    this.loadedAt = null;
    this.gone = null; // why what it went to can't be shown
    this.quietSince = Date.now();
  }

  heard(method, p) {
    this.gone = unreached(method, p, this.frame) || this.gone;
    if (method === 'Network.requestWillBeSent') {
      if (p.type === 'Document' && p.frameId === this.frame) { try { this.hosts.add(new URL(p.request.url).host); } catch (e) { /* not one */ } }
      // A frame from another site ends in its own session; the load event waits for it.
      const frame = p.type === 'Document' && p.frameId !== this.frame;
      this.asked.set(p.requestId, { url: p.request.url, waited: !frame && !NOT_WAITED_FOR.includes(p.type) });
    } else if (method === 'Network.loadingFinished' || method === 'Network.loadingFailed') {
      const request = this.asked.get(p.requestId);
      if (!request) return;
      this.asked.delete(p.requestId);
      if (request.waited) this.quietSince = Date.now();
      const piece = request.url.split(/[?#]/)[0];
      if (method === 'Network.loadingFinished') this.lost.delete(piece);
      else if (!p.canceled && !p.blockedReason && NETWORK_FAILURE.test(p.errorText)) this.lost.set(piece, p.errorText.replace('net::', ''));
    } else if (method === 'Page.lifecycleEvent' && p.frameId === this.frame) {
      if (p.name === 'init') { this.newest = p.loaderId; this.loadedAt = null; }
      if (p.name === 'load') { this.loads.add(p.loaderId); this.loadedAt = Date.now(); }
    }
  }

  // The page's load event and then half a second with nothing being fetched,
  // or 8 seconds. One that sends itself elsewhere first is waited for there.
  async done() {
    for (; !this.over; await sleep(50)) {
      if (this.loadedAt === null || !this.loads.has(this.newest || this.first)) continue;
      const now = Date.now();
      const quiet = ![...this.asked.values()].some((r) => r.waited) && now - Math.max(this.quietSince, this.loadedAt) >= QUIET_MS;
      if (quiet || now - this.loadedAt >= SETTLE_MS) return;
    }
  }

  missing() {
    for (const [piece, why] of this.lost) {
      const at = new URL(piece);
      if (this.hosts.has(at.host)) return at.pathname + ': ' + why;
    }
    return null;
  }
}

module.exports = { LivePage };
