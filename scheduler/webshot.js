// Takes a picture of a web page for a website filter, with headless Chromium
// (setup installs it) at the TV's size. Nothing on the page can be touched:
// the TV shows the picture, loaded again on the filter's refresh.
'use strict';
const { spawn, execFileSync } = require('child_process');
const http = require('http');
const https = require('https');
const fs = require('fs');
const os = require('os');
const path = require('path');

const TIMEOUT_MS = 60 * 1000; // a page that takes longer counts as not loading
const DRAW_MS = 8000; // how long the page's scripts get to draw it, in the page's own time

// Runs a command in a process group of its own, so that on a timeout, or
// when `signal` aborts, it and every process it started (Chromium's
// renderers) are killed together. Resolves when it exits 0; rejects saying
// why not. It settles as soon as it is killed, not waiting for helpers that
// might hold its output open.
function run(cmd, args, { timeout, signal }) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const settle = (fn, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (signal) signal.removeEventListener('abort', onAbort);
      fn(value);
    };
    const child = spawn(cmd, args, { detached: true, stdio: ['ignore', 'ignore', 'pipe'] });
    const kill = (why) => {
      try { process.kill(-child.pid, 'SIGKILL'); } catch (e) { /* gone already */ }
      child.stderr.destroy();
      settle(reject, new Error(why));
    };
    let stderr = '';
    child.stderr.on('data', (d) => { stderr = (stderr + d).slice(-4000); });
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

// Profiles left in the temp folder by a run the box was restarted during.
function clearLeftovers(tmp = os.tmpdir()) {
  let names = [];
  try { names = fs.readdirSync(tmp); } catch (e) { return; }
  for (const n of names) {
    if (n.startsWith(PROFILE_PREFIX)) fs.rmSync(path.join(tmp, n), { recursive: true, force: true });
  }
}

let picturesTaken = 0; // with the time, makes each picture's file name new

// Resolves with the picture's path (a new file in `dir` each time), or
// rejects saying why the page couldn't be loaded. `signal` stops it (the
// filter stopped showing the page); `runChromium` is for the tests' fake.
async function takePicture(url, width, height, { dir, signal, runChromium = run }) {
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, 'page-' + Date.now() + '-' + (++picturesTaken) + '.png');
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), PROFILE_PREFIX));
  try {
    await runChromium('chromium', [
      '--headless',
      '--disable-gpu',
      '--hide-scrollbars',
      '--mute-audio',
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-extensions',
      '--disable-sync',
      '--disable-background-networking',
      '--disable-component-update',
      '--user-data-dir=' + profile,
      '--window-size=' + width + ',' + height,
      '--virtual-time-budget=' + DRAW_MS,
      '--screenshot=' + file,
      url,
    ], { timeout: TIMEOUT_MS, signal });
    let size = 0;
    try { size = fs.statSync(file).size; } catch (e) { /* none */ }
    if (!size) throw new Error('Chromium saved no picture');
    return file;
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
    '<p class="hint">Pick another site for this filter under Filters.</p>' +
    '</body></html>';
}

// A picture of a website filter's page, or of the note when the site
// refuses the box: { file } or { file, refused }. `check` and `runChromium`
// are for the tests' fakes.
async function takePagePicture(url, width, height, { dir, signal, filterName, check = checkSite, runChromium = run }) {
  const { refused } = await check(url);
  if (!refused) return { file: await takePicture(url, width, height, { dir, signal, runChromium }) };
  fs.mkdirSync(dir, { recursive: true });
  const notePage = path.join(dir, 'note-' + Date.now() + '-' + (++picturesTaken) + '.html');
  fs.writeFileSync(notePage, noteHtml(filterName || '', url, refused));
  try {
    return { file: await takePicture('file://' + notePage, width, height, { dir, signal, runChromium }), refused };
  } finally {
    fs.rmSync(notePage, { force: true });
  }
}

module.exports = { takePicture, takePagePicture, checkSite, noteHtml, run, clearLeftovers };
