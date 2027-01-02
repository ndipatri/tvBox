// A real browser for the tests of the chat's page: Chromium, with nothing but
// Node's own modules, steered over a pipe with its DevTools protocol. Things
// are found by role and name, in the tree a screen reader reads. Not a test itself.
//
// The page is opened as http://tvbox.local/, as a phone does, so it isn't a
// "secure context" (localhost would be). A small relay takes that name to the
// box of the test. Nothing else can be reached.
'use strict';
const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const PLACES = [
  process.env.TVBOX_TEST_BROWSER, '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium',
];
const NAME = 'tvbox.local';
const SIZE = { width: 390, height: 760 }; // of a phone
const nap = (ms) => new Promise((r) => setTimeout(r, ms));

function findBrowser() {
  const found = PLACES.find((p) => p && fs.existsSync(p));
  if (!found) throw new Error('These tests need Chromium or Chrome, and there is none here. Name one in TVBOX_TEST_BROWSER.');
  return found;
}

// Starts one: { phone(), end() }.
async function openBrowser() {
  const program = findBrowser();
  let boxPort = 0;
  const wires = new Set();
  const relay = net.createServer((from) => {
    if (!boxPort) return void from.destroy();
    const to = net.connect(boxPort, '127.0.0.1');
    wires.add(from);
    for (const [a, b] of [[from, to], [to, from]]) {
      a.pipe(b);
      a.on('error', () => b.destroy());
      a.on('close', () => { wires.delete(from); b.destroy(); });
    }
    return undefined;
  });
  await new Promise((r) => { relay.listen(0, '127.0.0.1', r); });
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'tvbox-browser-'));
  const child = spawn(program, [
    '--headless=new', '--remote-debugging-pipe', '--user-data-dir=' + profile, '--no-first-run', '--no-default-browser-check', '--disable-background-networking',
    '--disable-component-update', '--disable-sync', '--disable-extensions', '--mute-audio', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage', '--lang=en-US',
    '--host-resolver-rules=MAP ' + NAME + ' 127.0.0.1:' + relay.address().port + ', MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
    ...(process.getuid && process.getuid() === 0 ? ['--no-sandbox'] : []), 'about:blank',
  ], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'], detached: true }); // so all of its processes can be stopped at once

  let n = 0;
  let gone = null;
  const waiting = new Map();
  const listeners = new Map(); // by session
  let heard = Buffer.alloc(0);
  child.stdio[4].on('data', (d) => {
    heard = Buffer.concat([heard, d]);
    for (let end = heard.indexOf(0); end >= 0; end = heard.indexOf(0)) {
      const m = JSON.parse(heard.subarray(0, end).toString());
      heard = heard.subarray(end + 1);
      const w = waiting.get(m.id);
      if (w) {
        waiting.delete(m.id);
        if (m.error) w.no(new Error(w.method + ': ' + m.error.message)); else w.yes(m.result);
      } else if (m.method && listeners.has(m.sessionId)) listeners.get(m.sessionId)(m.method, m.params);
    }
  });
  child.stdio[3].on('error', () => {});
  child.on('exit', () => { gone = new Error('The browser stopped.'); for (const w of waiting.values()) w.no(gone); });
  const ask = (method, params = {}, sessionId) => new Promise((yes, no) => {
    if (gone) return void no(gone);
    waiting.set(++n, { yes, no, method });
    child.stdio[3].write(JSON.stringify({ id: n, method, params, sessionId }) + '\0');
    return undefined;
  });

  // A phone: its own storage and its own kept files, until it is put away.
  async function phone() {
    const { browserContextId } = await ask('Target.createBrowserContext');
    return {
      tab: (options) => openTab(ask, listeners, browserContextId, options),
      away: () => ask('Target.disposeBrowserContext', { browserContextId }).catch(() => {}),
    };
  }
  return {
    phone,
    // Which box the name leads to, or 0: none answers.
    lead: (port) => { boxPort = port; for (const w of wires) w.destroy(); },
    end: async () => {
      relay.close();
      for (const w of wires) w.destroy();
      const over = new Promise((r) => { child.once('exit', r); });
      try { process.kill(-child.pid, 'SIGKILL'); } catch (e) { child.kill('SIGKILL'); }
      await over;
      fs.rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    },
  };
}

// A page of a phone. `first`: a script that runs before the page's own.
// `meet(request)`: what happens to a request the page makes of the box's /api or
// app, before it goes: nothing, 'fail', or { status, body, type } in its place.
// `answered(request)` is waited for once the box has answered, before the page hears.
async function openTab(ask_, listeners, browserContextId, { first, meet, answered, size = SIZE } = {}) {
  const { targetId } = await ask_('Target.createTarget', { url: 'about:blank', browserContextId });
  const { sessionId } = await ask_('Target.attachToTarget', { targetId, flatten: true });
  const ask = (method, params) => ask_(method, params, sessionId);
  const asked = []; // every request: { url, path, method, status, bytes, cached, id }
  const errors = []; // what the browser told of: errors, and what the page's rules stopped
  let chooser = null;
  const pausedAt = async (p) => {
    const at = new URL(p.request.url);
    const request = { path: at.pathname + at.search, method: p.request.method, status: p.responseStatusCode };
    if (p.responseStatusCode !== undefined || p.responseErrorReason) {
      if (answered) await answered(request);
      return ask('Fetch.continueRequest', { requestId: p.requestId });
    }
    const does = meet && await meet(request);
    if (does === 'fail') return ask('Fetch.failRequest', { requestId: p.requestId, errorReason: 'ConnectionFailed' });
    if (does) {
      return ask('Fetch.fulfillRequest', {
        requestId: p.requestId, responseCode: does.status || 200, body: Buffer.from(does.body || '').toString('base64'),
        responseHeaders: [{ name: 'Content-Type', value: does.type || 'application/json' }],
      });
    }
    return ask('Fetch.continueRequest', { requestId: p.requestId, interceptResponse: Boolean(answered) });
  };
  const byId = new Map();
  listeners.set(sessionId, (method, p) => {
    if (method === 'Fetch.requestPaused') pausedAt(p).catch(() => {}); // the page may have gone meanwhile
    if (method === 'Page.fileChooserOpened' && chooser) chooser(p);
    if (method === 'Page.javascriptDialogOpening') errors.push('a window opened: ' + p.message);
    if (method === 'Page.javascriptDialogOpening') ask('Page.handleJavaScriptDialog', { accept: true }).catch(() => {});
    if (method === 'Runtime.exceptionThrown') errors.push(p.exceptionDetails.text + ' ' + ((p.exceptionDetails.exception || {}).description || ''));
    if (method === 'Runtime.consoleAPICalled' && ['error', 'assert'].includes(p.type)) errors.push(p.args.map((a) => a.value || a.description).join(' '));
    if (method === 'Log.entryAdded' && p.entry.level === 'error') errors.push(p.entry.text + ' ' + (p.entry.url || ''));
    if (method === 'Network.requestWillBeSent') {
      const url = new URL(p.request.url);
      const one = { id: p.requestId, url: p.request.url, host: url.host, path: url.pathname + url.search, method: p.request.method, body: p.request.postData, status: null, bytes: 0, cached: false };
      byId.set(p.requestId, one);
      asked.push(one);
    }
    const one = byId.get(p && p.requestId);
    if (!one) return;
    if (method === 'Network.responseReceived') Object.assign(one, { status: p.response.status, headers: p.response.headers });
    if (method === 'Network.requestServedFromCache') one.cached = true;
    if (method === 'Network.loadingFinished') Object.assign(one, { bytes: p.encodedDataLength, over: true });
    if (method === 'Network.loadingFailed') Object.assign(one, { failed: p.errorText || p.blockedReason, over: true });
  });
  for (const d of ['Page', 'Runtime', 'Log', 'Network', 'DOM', 'Accessibility']) await ask(d + '.enable');
  await ask('Emulation.setDeviceMetricsOverride', { ...size, deviceScaleFactor: 1, mobile: true });
  await ask('Emulation.setTouchEmulationEnabled', { enabled: true });
  await ask('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0.0.0 Mobile Safari/537.36', platform: 'Linux armv81' });
  await ask('Emulation.setTimezoneOverride', { timezoneId: 'America/New_York' });
  if (first) await ask('Page.addScriptToEvaluateOnNewDocument', { source: first });
  if (meet || answered) await ask('Fetch.enable', { patterns: ['/api/*', '/chat*'].map((p) => ({ urlPattern: 'http://' + NAME + p })) });

  // What `source` gives in the page; a promise is waited for.
  const js = async (source) => {
    const r = await ask('Runtime.evaluate', { expression: source, returnByValue: true, awaitPromise: true, userGesture: true });
    if (r.exceptionDetails) throw new Error('in the page: ' + ((r.exceptionDetails.exception || {}).description || r.exceptionDetails.text));
    return r.result.value;
  };
  // What a screen reader is told, in its order: { role, name, value, says (its description), off, on, open, wrong, at() }.
  async function tree() {
    let nodes;
    try { ({ nodes } = await ask('Accessibility.getFullAXTree')); } catch (e) { return []; } // it is being loaded
    const byNode = new Map(nodes.map((x) => [x.nodeId, x]));
    const inOrder = [];
    // What Flutter has said to a screen reader stays in the page for a while, apart from the app's own words.
    const spoken = new Set();
    for (const x of nodes.filter((n) => (n.properties || []).some((p) => p.name === 'live' && p.value.value !== 'off') && n.backendDOMNodeId)) {
      try { if (/^flt-announcement/i.test((await ask('DOM.describeNode', { backendNodeId: x.backendDOMNodeId })).node.localName)) spoken.add(x.nodeId); } catch (e) { /* it is gone */ }
    }
    const walk = (x, within) => {
      if (!x || spoken.has(x.nodeId)) return;
      const role = x.role && x.role.value;
      const up = x.ignored ? within : [...within, x.nodeId];
      if (!x.ignored && !['none', 'generic', 'InlineTextBox', 'RootWebArea'].includes(role)) inOrder.push(thing(x, role, within));
      for (const c of x.childIds || []) walk(byNode.get(c), up);
    };
    const thing = (x, role, within) => {
      const has = Object.fromEntries((x.properties || []).map((p) => [p.name, p.value.value]));
      const yes = (v) => v === true || v === 'true';
      return {
        role, id: x.nodeId, within, node: x.backendDOMNodeId, name: tidy(x.name && x.name.value), value: x.value ? String(x.value.value) : '', says: tidy(x.description && x.description.value),
        off: yes(has.disabled), on: yes(has.checked), open: yes(has.expanded), canOpen: has.expanded !== undefined, wrong: yes(has.invalid), live: has.live, at: () => where(x.backendDOMNodeId),
      };
    };
    walk(nodes.find((x) => !x.parentId), []);
    return inOrder;
  }
  // Where something is on the screen, or null.
  async function where(backendNodeId) {
    try {
      const { model: { border: q } } = await ask('DOM.getBoxModel', { backendNodeId });
      const [x, y] = [Math.min(q[0], q[4]), Math.min(q[1], q[5])];
      const [width, height] = [Math.abs(q[4] - q[0]), Math.abs(q[5] - q[1])];
      return { x, y, width, height, right: x + width, bottom: y + height, middle: { x: x + width / 2, y: y + height / 2 } };
    } catch (e) { return null; }
  }
  const touch = async (x, y, ms = 30) => {
    await ask('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    await nap(ms);
    await ask('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  const key = async (name, { code = name, vk, letters, modifiers = 0, commands } = {}) => {
    const k = { key: name, code, windowsVirtualKeyCode: vk, modifiers };
    await ask('Input.dispatchKeyEvent', { type: letters ? 'keyDown' : 'rawKeyDown', text: letters, commands, ...k });
    await ask('Input.dispatchKeyEvent', { type: 'keyUp', ...k });
  };
  return {
    ask, js, tree, where, touch, key, asked, errors, size,
    go: (at) => ask('Page.navigate', { url: 'http://' + NAME + at }),
    reload: () => ask('Page.reload'),
    // The wheel, over a place on the page: down when `by` is over 0.
    wheel: (by, x = size.width / 2, y = 300) => ask('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY: by }),
    drag: async (from, to) => {
      const mouse = (type, p, more) => ask('Input.dispatchMouseEvent', { type, ...p, button: 'left', buttons: 1, clickCount: 1, ...more });
      await mouse('mousePressed', from);
      for (let i = 1; i <= 8; i++) { await mouse('mouseMoved', { x: from.x + ((to.x - from.x) * i) / 8, y: from.y + ((to.y - from.y) * i) / 8 }); await nap(16); }
      await mouse('mouseReleased', to, { buttons: 0 });
    },
    write: (text) => ask('Input.insertText', { text }),
    // Does `open`, which opens the browser's window for picking, and picks these files in it.
    pickIn: async (open, files) => {
      await ask('Page.setInterceptFileChooserDialog', { enabled: true });
      const opened = new Promise((r, no) => { chooser = r; setTimeout(() => no(new Error('no window for picking files opened')), 10000).unref(); });
      await open();
      const { backendNodeId } = await opened;
      await ask('DOM.setFileInputFiles', { files, backendNodeId });
    },
    picture: async () => Buffer.from((await ask('Page.captureScreenshot', { format: 'png' })).data, 'base64'),
    // The phone was locked for a while, or another app was open.
    leaveAndComeBack: () => js(`(() => {
      const be = (hidden) => { for (const [k, v] of [['hidden', hidden], ['visibilityState', hidden ? 'hidden' : 'visible']]) Object.defineProperty(document, k, { configurable: true, get: () => v }); document.dispatchEvent(new Event('visibilitychange')); };
      be(true); be(false);
    })()`),
    close: () => ask_('Target.closeTarget', { targetId }).catch(() => {}),
  };
}
const tidy = (text) => String(text || '').replace(/\s+/g, ' ').trim();

module.exports = { openBrowser, nap };
