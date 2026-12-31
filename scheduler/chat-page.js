// What a phone gets at http://<box>/chat: a small page that gets the chat's app
// and starts it, the app's files, and what a phone needs to keep it. The app's
// source is phone/. What it asks the box for is in chat.js.
'use strict';
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const FORM = fs.readFileSync(path.join(__dirname, 'form.js'), 'utf8'); // the box's own checks, in the page too

// What a phone needs to keep the chat as an app: its name, which says which
// box it asks, its icons, and that it opens without the browser's own bars.
const nameOf = (hostname) => 'Ask ' + hostname;
const ICONS = [180, 192, 512];
function manifest(hostname) {
  const icon = (n, purpose) => ({ src: '/chat-' + n + '.png', sizes: n + 'x' + n, type: 'image/png', purpose });
  return {
    id: '/chat', start_url: '/chat', scope: '/chat', display: 'standalone',
    name: nameOf(hostname), short_name: nameOf(hostname),
    description: 'Ask this TV box for things in your own words.',
    background_color: '#121212', theme_color: '#121212',
    icons: [icon(192, 'any'), icon(512, 'any'), icon(512, 'maskable')],
  };
}

// ---- The app (its source is phone/, and phone/build.sh makes chat-app/ from it) ----

const KEEP = 'public, max-age=31536000, immutable';

// What is in the app's folder: { version, first (what it asks for before it draws), file(at, headers) }.
function readApp(folder, log) {
  let list = { version: null, first: ['flutter.js'], files: {}, empty: [] };
  try { list = JSON.parse(fs.readFileSync(path.join(folder, 'files.json'), 'utf8')); } catch (e) { log('ERROR: Chat: its app can\'t be read: ' + e.message); }
  const empty = new Set(list.empty);
  // Read once: setup puts another version in the folder while this one still runs.
  const packed = new Map();
  for (const name of Object.keys(list.files)) {
    try { packed.set(name, fs.readFileSync(path.join(folder, name + '.gz'))); } catch (e) { log('ERROR: Chat: a file of its app can\'t be read: ' + e.message); }
  }
  // The answer to an address under /chat-app/, or null for any other. A phone
  // keeps a file for good, as another version has another address.
  function file(at, headers) {
    if (at !== '/chat-app' && !at.startsWith('/chat-app/')) return null;
    const under = '/chat-app/' + list.version + '/';
    const name = list.version && at.startsWith(under) ? at.slice(under.length) : '';
    const good = { 'Cache-Control': KEEP, 'X-Content-Type-Options': 'nosniff' };
    if (packed.has(name)) {
      const { type } = list.files[name];
      const takes = /(^|,)\s*gzip\s*(;\s*q=(1|0?\.\d*[1-9])[\d.]*\s*)?(,|$)/.test(headers['accept-encoding'] || '');
      return { status: 200, type, headers: { ...good, Vary: 'Accept-Encoding', ...(takes ? { 'Content-Encoding': 'gzip' } : {}) }, body: takes ? packed.get(name) : zlib.gunzipSync(packed.get(name)) };
    }
    if (empty.has(name)) return { status: 200, type: 'font/woff2', headers: good, body: '' };
    return { status: 404, type: 'application/json', headers: { 'Cache-Control': 'no-store' }, body: '{"error":"Not found."}' };
  }
  return { version: list.version, first: list.first, file };
}

// Gets the app and starts it. It runs in the page, with what it needs in `app`:
// { version, at (where its files are), first, nonce }.
function openApp(app) {
  globalThis.tvboxApp = app.version; // the app compares it with what the box has
  const words = document.getElementById('opening');
  const say = (text) => { words.textContent = text; };
  const nap = (ms) => new Promise((r) => { setTimeout(r, ms); });
  const AGAIN = 'The chat didn\'t load. Trying again…';
  const STOPPED = 20000; // with nothing coming
  const waitFor = (tries) => nap([5000, 10000, 30000][Math.min(tries, 2)]);
  const FAILED = 'tvbox-chat-failed'; // how often in a row it couldn't start
  const failedSoFar = () => { try { return Number(sessionStorage.getItem(FAILED)) || 0; } catch (e) { return 0; } };
  const failed = (times) => { try { if (times) sessionStorage.setItem(FAILED, String(times)); else sessionStorage.removeItem(FAILED); } catch (e) { /* then it starts at the first wait again */ } };

  try { new WebAssembly.Module(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0])); } catch (e) {
    return say('This browser is too old for the chat. Update the phone, or try another browser.');
  }

  // The page as the box gives it now, or null when it can't be had.
  const pageNow = async () => {
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), STOPPED);
    try { const r = await fetch(location.pathname, { cache: 'no-store', signal: stop.signal }); return r.ok ? await r.text() : null; } catch (e) { return null; } finally { clearTimeout(timer); }
  };

  // Each file, read to its end, so the browser keeps it and Flutter finds it there.
  async function getAll() {
    const missing = new Set(app.first);
    for (let tries = 0; ; tries++) {
      const before = missing.size;
      const stop = new AbortController();
      let timer;
      const coming = () => { clearTimeout(timer); timer = setTimeout(() => stop.abort(), STOPPED); };
      let other = false; // the box has another version
      coming();
      await Promise.all([...missing].map(async (name) => {
        try {
          const r = await fetch(app.at + name, { signal: stop.signal });
          if (r.status === 404) other = true;
          if (!r.ok) return;
          const reader = r.body.getReader();
          while (!(await reader.read()).done) coming();
          missing.delete(name);
        } catch (e) { /* it stays missing */ }
      }));
      clearTimeout(timer);
      if (!missing.size) return;
      say(AGAIN);
      if (missing.size < before) tries = 0;
      if (other) {
        const page = await pageNow();
        if (page && !page.includes(app.at)) return void location.reload();
      }
      await waitFor(tries);
    }
  }

  async function start() {
    await getAll();
    let over = false;
    const wrong = async (e) => {
      if (over) return;
      over = true;
      say(AGAIN);
      const times = failedSoFar();
      failed(times + 1);
      await waitFor(times);
      while (!(await pageNow())) await waitFor(times);
      location.reload();
    };
    addEventListener('error', wrong, true);
    addEventListener('unhandledrejection', wrong);
    addEventListener('flutter-first-frame', () => {
      over = true;
      removeEventListener('error', wrong, true);
      removeEventListener('unhandledrejection', wrong);
      failed(0);
      words.remove();
    }, { once: true });
    const script = document.createElement('script');
    script.src = app.at + 'flutter.js';
    script.onload = () => _flutter.loader.load({
      config: {
        entrypointBaseUrl: app.at, assetBase: app.at, canvasKitBaseUrl: app.at + 'canvaskit/', canvasKitVariant: 'full',
        fontFallbackBaseUrl: app.at + 'letters/', nonce: app.nonce,
      },
    });
    document.body.append(script);
  }
  return start();
}

// The page that opens it. Its scripts and styles are the only ones that run (a
// new nonce each time), none from another address (the second rule, as
// 'strict-dynamic' in the first allows any), and no page can show it in a frame. form.js is the box's
// own, so both always check alike.
function appPage(hostname, app) {
  const name = escaped(nameOf(hostname));
  const nonce = crypto.randomBytes(16).toString('base64');
  const given = { version: app.version, at: '/chat-app/' + app.version + '/', first: app.first, nonce };
  return {
    status: 200,
    type: 'text/html',
    headers: {
      'X-Frame-Options': 'DENY',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'same-origin',
      'Content-Security-Policy': [
        "default-src 'none'", "script-src 'nonce-" + nonce + "' 'strict-dynamic' 'wasm-unsafe-eval'",
        "style-src 'nonce-" + nonce + "' 'sha256-47DEQpj8HBSa+/TImW+5JCeuQeRkm5NMpJWZG3hSuFU='", // that of an empty style, which Flutter adds for selecting
        "connect-src 'self'", "font-src 'self'", "img-src 'self' blob: data:", "media-src blob:", "manifest-src 'self'", "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'",
      ].join('; ') + ", script-src 'self' 'nonce-" + nonce + "' 'wasm-unsafe-eval'",
    },
    body: `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="${name}">
<meta name="apple-mobile-web-app-status-bar-style" content="black">
<meta name="theme-color" content="#121212">
<link rel="manifest" href="/chat.webmanifest">
<link rel="icon" href="/chat-192.png">
<link rel="apple-touch-icon" href="/chat-180.png">
<title>${name}</title>
<style nonce="${nonce}">html { background: #121212; color: #f2f2f2; font: 18px/1.4 system-ui, sans-serif; } #opening { margin: 24px 16px; }</style>
</head>
<body>
<p id="opening" role="status">Opening…</p>
<script nonce="${nonce}">${FORM}(${openApp})(${JSON.stringify(given)});</script>
</body>
</html>
`,
  };
}

// The page and what goes with it, or null when `at` is none of them.
function chatFile(at, hostname, app, headers) {
  if (at === '/chat') return appPage(hostname, app);
  const ofApp = app.file(at, headers);
  if (ofApp) return ofApp;
  return withIt(at, hostname);
}
function withIt(at, hostname) {
  const headers = { 'X-Content-Type-Options': 'nosniff' };
  if (at === '/chat.webmanifest') return { status: 200, type: 'application/manifest+json', headers, body: JSON.stringify(manifest(hostname)) };
  const n = ICONS.find((size) => at === '/chat-' + size + '.png');
  if (!n) return null;
  try {
    return { status: 200, type: 'image/png', headers, body: fs.readFileSync(path.join(__dirname, 'icons', 'chat-' + n + '.png')) };
  } catch (e) { return null; }
}

const escaped = (text) => text.replace(/[&<>"]/g, (c) => '&#' + c.charCodeAt(0) + ';');

module.exports = { chatFile, readApp };
