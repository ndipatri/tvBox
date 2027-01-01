// Takes a picture of a web page for a website filter, with headless Chromium
// (setup installs it) at the TV's size. Nothing on the page can be touched:
// the TV shows the picture, loaded again on the filter's refresh. A cookie
// notice is turned down first, by decline_cookies/.
'use strict';
const { execFileSync } = require('child_process');
const http = require('http');
const https = require('https');
const fs = require('fs');
const os = require('os');
const path = require('path');
const readline = require('readline');
const crypto = require('crypto');
const { startTied } = require('./tied.js');

const TIMEOUT_MS = 60 * 1000; // a page that takes longer counts as not loading
const DECLINE = path.join(__dirname, 'decline_cookies'); // an extension that turns down cookie notices
const DRAW_MS = 8000; // how long the page's scripts get to draw it, in the page's own time

// Runs a command in a process group of its own, so that on a timeout, or
// when `signal` aborts, it and every process it started (Chromium's
// renderers) are killed together. Resolves when it exits 0; rejects saying
// why not. It settles as soon as it is killed, not waiting for helpers that
// might hold its output open.
function run(cmd, args, { timeout, signal, stdout = false }) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const settle = (fn, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (signal) signal.removeEventListener('abort', onAbort);
      fn(value);
    };
    const child = startTied(cmd, args, { detached: true, stdio: ['ignore', stdout ? 'pipe' : 'ignore', 'pipe'] });
    const kill = (why) => {
      try { process.kill(-child.pid, 'SIGKILL'); } catch (e) { /* gone already */ }
      child.stderr.destroy();
      if (stdout) child.stdout.destroy();
      settle(reject, new Error(why));
    };
    let stderr = '';
    const hear = (d) => { stderr = (stderr + d).slice(-4000); };
    child.stderr.on('data', hear);
    if (stdout) child.stdout.on('data', typeof stdout === 'function' ? (d) => stdout(String(d)) : hear); // where mpv says what went wrong
    const timer = setTimeout(() => kill('it took over ' + timeout / 1000 + ' seconds'), timeout);
    const onAbort = () => kill('it was stopped');
    if (signal) {
      if (signal.aborted) return onAbort();
      signal.addEventListener('abort', onAbort);
    }
    child.on('error', (e) => settle(reject, e));
    // Done: any helper it left behind goes too.
    child.on('exit', () => { try { process.kill(-child.pid, 'SIGKILL'); } catch (e) { /* none left */ } });
    child.on('close', (code, signal2) => {
      if (code === 0) return settle(resolve);
      // Chromium's own log lines start "[pid:tid:…]"; of those, only errors say why.
      const lines = stderr.trim().split('\n').filter((l) => l && (!/^\[\d+:\d+:/.test(l) || /ERROR|FATAL/.test(l)));
      settle(reject, new Error(lines.slice(-1)[0] || cmd + ' stopped (' + (signal2 || 'exit code ' + code) + ')'));
    });
  });
}

const PROFILE_PREFIX = 'tvbox-chromium-';
const SMALL_PREFIX = 'tvbox-small-'; // small_picture.js's folders, and photos on their way to a page
const PICTURE_SIZE = { portrait: [1080, 1920], landscape: [1920, 1080] }; // a page's, by which way the TV faces

// Profiles, and small pictures of uploads, left in the temp folder by a run the box was restarted during.
function clearLeftovers(tmp = os.tmpdir()) {
  let names = [];
  try { names = fs.readdirSync(tmp); } catch (e) { return; }
  for (const n of names) {
    if (n.startsWith(PROFILE_PREFIX) || n.startsWith(SMALL_PREFIX)) fs.rmSync(path.join(tmp, n), { recursive: true, force: true });
  }
}

// ---------- Did the whole page load? ----------

// Network failures (Chromium's net error codes): the connection, the name
// lookup, a timeout, an answer cut short. Not what a page does to itself
// (cancelled, blocked) nor an answer the site gave, such as 404.
function isNetworkFailure(code) {
  return (code <= -100 && code > -200) || [-7, -21, -324, -337, -354, -355, -356].includes(code);
}

// Reads Chromium's network log (--log-net-log: a line of constants, then one
// event a line) for pieces of the page that never arrived. Resolves with the
// first as '<path>: <error>', or null when all did. Only pieces from the
// page's own host count (and where it redirects to): ads and trackers fail
// all the time. A piece asked for again that then arrived is fine. Read a
// line at a time, as a news site's log runs to 25 MB. A log that can't be
// read says nothing: null.
async function missingPiece(netLog, url) {
  const missing = new Map(); // address without its query -> error code
  try {
    const hosts = new Set([new URL(url).host]);
    const asked = new Map(); // request id -> address
    let names = null;
    let alive; let started; let redirected; let end;
    for await (const line of readline.createInterface({ input: fs.createReadStream(netLog), crlfDelay: Infinity })) {
      if (!names) {
        if (!line.startsWith('{"constants":')) return null;
        const c = JSON.parse(line.replace(/,\s*$/, '') + '}').constants;
        alive = c.logEventTypes.REQUEST_ALIVE;
        started = c.logEventTypes.URL_REQUEST_START_JOB;
        redirected = c.logEventTypes.URL_REQUEST_REDIRECTED;
        end = c.logEventPhase.PHASE_END;
        names = new Map(Object.entries(c.netError).map(([name, code]) => [code, name]));
        continue;
      }
      if (![alive, started, redirected].some((type) => line.includes('"type":' + type + '}'))) continue;
      let e;
      try { e = JSON.parse(line.replace(/[\],\s]*$/, '')); } catch (err) { continue; }
      const id = e.source && e.source.id;
      const params = e.params || {};
      if (e.type === redirected) {
        if (!asked.has(id) || !params.location) continue;
        const from = asked.get(id);
        const to = new URL(params.location, from);
        if (from === new URL(url).href) hosts.add(to.host); // the page itself moved
        asked.set(id, to.href);
      } else if (params.url) {
        asked.set(id, new URL(params.url).href);
      } else if (e.type === alive && e.phase === end && asked.has(id)) {
        const piece = asked.get(id).split(/[?#]/)[0];
        if (isNetworkFailure(params.net_error)) missing.set(piece, params.net_error);
        else if (!params.net_error) missing.delete(piece);
      }
    }
    for (const [piece, code] of missing) {
      const at = new URL(piece);
      if (hosts.has(at.host)) return at.pathname + ': ' + (names.get(code) || 'error ' + code);
    }
  } catch (e) { /* unreadable: nothing to say */ }
  return null;
}

let picturesTaken = 0; // with the time, makes each picture's file name new

function newPicture(dir) {
  fs.mkdirSync(dir, { recursive: true });
  return path.join(dir, 'page-' + Date.now() + '-' + (++picturesTaken) + '.png');
}

// Resolves with the picture's path (a new file in `dir` each time), or
// rejects saying why the page couldn't be loaded. `signal` stops it (the
// filter stopped showing the page); `runChromium` is for the tests' fake.
async function takePicture(url, width, height, options) {
  return (await capture(url, width, height, options)).file;
}

// The same, as { file }, or { file, incomplete: why } when pieces of the page
// never arrived.
async function capture(url, width, height, { dir, signal, runChromium = run }) {
  const file = newPicture(dir);
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), PROFILE_PREFIX));
  const netLog = path.join(profile, 'net-log.json');
  try {
    await runChromium('chromium', [
      '--headless',
      '--disable-gpu',
      '--hide-scrollbars',
      '--mute-audio',
      '--no-first-run',
      '--no-default-browser-check',
      '--load-extension=' + DECLINE,
      '--disable-extensions-except=' + DECLINE,
      '--disable-sync',
      '--disable-background-networking',
      '--disable-component-update',
      '--user-data-dir=' + profile,
      '--log-net-log=' + netLog,
      '--window-size=' + width + ',' + height,
      '--virtual-time-budget=' + DRAW_MS,
      '--screenshot=' + file,
      url,
    ], { timeout: TIMEOUT_MS, signal });
    let size = 0;
    try { size = fs.statSync(file).size; } catch (e) { /* none */ }
    if (!size) throw new Error('Chromium saved no picture');
    const incomplete = await missingPiece(netLog, url);
    return incomplete ? { file, incomplete } : { file };
  } catch (e) {
    fs.rmSync(file, { force: true }); // half a picture, from a run stopped partway
    throw e;
  } finally {
    fs.rmSync(profile, { recursive: true, force: true });
  }
}

// ---------- Does the site let the box in? ----------

const CHECK_MS = 15 * 1000;
const CHECK_BYTES = 4096; // read no more than this of the answer
const TINY = 512; // an answer this small with no HTML in it is a refusal

// The user agent headless Chromium sends, so the check asks as the box
// really does: HeadlessChrome and its version (read once).
let userAgentCache = null;
function headlessUserAgent() {
  if (userAgentCache) return userAgentCache;
  let version = '0.0.0.0';
  try {
    const m = /(\d+\.\d+\.\d+\.\d+)/.exec(execFileSync('chromium', ['--version'], { timeout: 10000 }).toString());
    if (m) version = m[1];
  } catch (e) { /* no Chromium: the picture will say so */ }
  userAgentCache = 'Mozilla/5.0 (X11; Linux aarch64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/' +
    version + ' Safari/537.36';
  return userAgentCache;
}

// Asks for the page as the box, reading only the start of the answer.
// Resolves { refused: why } when the site answers with an error status or a
// tiny page with no HTML in it (CNN: 200 and just "Unknown Error"), and {}
// otherwise, including when it can't be reached: Chromium then has its go.
function checkSite(url, { userAgent = headlessUserAgent(), redirects = 5 } = {}) {
  return new Promise((resolve) => {
    let done = false;
    const finish = (result) => { if (!done) { done = true; resolve(result); } };
    let request;
    try {
      const get = url.startsWith('https:') ? https.get : http.get;
      request = get(url, { headers: { 'User-Agent': userAgent, Accept: 'text/html,*/*' }, timeout: CHECK_MS }, (res) => {
        const status = res.statusCode;
        if (status >= 300 && status < 400 && res.headers.location && redirects > 0) {
          res.resume();
          const next = new URL(res.headers.location, url).toString();
          checkSite(next, { userAgent, redirects: redirects - 1 }).then(finish);
          return;
        }
        if (status >= 400) {
          res.resume();
          return finish({ refused: 'it answered ' + status + (res.statusMessage ? ' ' + res.statusMessage : '') });
        }
        let body = Buffer.alloc(0);
        let whole = true;
        res.on('data', (d) => {
          body = Buffer.concat([body, d]);
          if (body.length >= CHECK_BYTES) { whole = false; res.destroy(); judge(); }
        });
        res.on('end', judge);
        res.on('error', judge);
        function judge() {
          const text = body.toString('utf8');
          if (whole && body.length < TINY && !/<html|<body|<!doctype/i.test(text)) {
            const said = text.replace(/\s+/g, ' ').trim().slice(0, 80);
            return finish({ refused: said ? 'it answered only "' + said + '"' : 'it answered with an empty page' });
          }
          finish({});
        }
      });
    } catch (e) {
      return finish({});
    }
    request.on('timeout', () => { request.destroy(); finish({}); });
    request.on('error', () => finish({}));
  });
}

// ---------- The note on the TV ----------

function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

// The note shown in place of a site that refuses the box.
function noteHtml(filterName, url, why) {
  let host = url;
  try { host = new URL(url).host; } catch (e) { /* as given */ }
  return '<!doctype html><html><head><meta charset="utf-8"><style>' +
    'html,body{margin:0;height:100%;background:#111;color:#eee;font-family:sans-serif}' +
    'body{display:flex;flex-direction:column;justify-content:center;padding:0 8vw;box-sizing:border-box}' +
    'h1{font-size:9vmin;margin:0 0 4vmin;color:#fff}p{font-size:5vmin;line-height:1.35;margin:0 0 3vmin}' +
    '.why{color:#f5b041}.hint{color:#aaa}</style></head><body>' +
    '<h1>' + escapeHtml(filterName) + '</h1>' +
    '<p><b>' + escapeHtml(host) + '</b> won\'t let the box show its pages.</p>' +
    '<p class="why">' + escapeHtml(why.charAt(0).toUpperCase() + why.slice(1)) + '.</p>' +
    '<p class="hint">Pick another site for this playlist.</p>' +
    '</body></html>';
}

// A picture of a website filter's page, or of the note when the site
// refuses the box: { file }, { file, incomplete } or { file, refused }. `check` and
// `take` are a live page's own (live_page.js), `runChromium` the tests' fake.
async function takePagePicture(url, width, height, { dir, signal, filterName, check = checkSite, runChromium = run, take = () => capture(url, width, height, { dir, signal, runChromium }) }) {
  const { refused } = await check(url);
  if (!refused) return take();
  fs.mkdirSync(dir, { recursive: true });
  const notePage = path.join(dir, 'note-' + Date.now() + '-' + (++picturesTaken) + '.html');
  fs.writeFileSync(notePage, noteHtml(filterName || '', url, refused));
  try {
    return { file: await takePicture('file://' + notePage, width, height, { dir, signal, runChromium }), refused };
  } finally {
    fs.rmSync(notePage, { force: true });
  }
}

// ---------- Last good pictures, kept across restarts ----------

const SAVED_MOST = 20; // pictures kept, the newest ones

function savedPath(savedDir, url, shape) {
  return path.join(savedDir, crypto.createHash('sha256').update(url).digest('hex').slice(0, 16) + '-' + shape + '.png');
}

// Keeps a copy of a site's picture on the card, in place of its last one.
function savePicture(savedDir, url, shape, file) {
  fs.mkdirSync(savedDir, { recursive: true });
  const to = savedPath(savedDir, url, shape);
  fs.copyFileSync(file, to + '.tmp');
  fs.renameSync(to + '.tmp', to);
  const kept = fs.readdirSync(savedDir).filter((n) => n.endsWith('.png'))
    .map((n) => ({ n, at: fs.statSync(path.join(savedDir, n)).mtimeMs })).sort((a, b) => b.at - a.at);
  for (const { n } of kept.slice(SAVED_MOST)) fs.rmSync(path.join(savedDir, n), { force: true });
}

// A new copy in `dir` of the picture kept for a site, or null.
function savedPicture(savedDir, url, shape, dir) {
  const from = savedPath(savedDir, url, shape);
  if (!fs.existsSync(from)) return null;
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, 'saved-' + Date.now() + '-' + (++picturesTaken) + '.png');
  fs.copyFileSync(from, file);
  return file;
}

module.exports = { newPicture, takePicture, takePagePicture, checkSite, noteHtml, run, clearLeftovers, SMALL_PREFIX, PICTURE_SIZE, missingPiece, savePicture, savedPicture };
