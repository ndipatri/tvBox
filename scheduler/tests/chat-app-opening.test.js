// Tests for how the chat's app gets to a phone and is kept there
// (chat-phone.js), run with Node: node scheduler/tests/chat-app-opening.test.js
'use strict';
const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const { suite, nap, TEXT } = require('./chat-phone.js');
const { readApp } = require('../chat-page.js');

const { test, run } = suite();
const REPO = path.join(__dirname, '..', '..');
const APP = path.join(__dirname, '..', 'chat-app');
const OPENING = 'Opening…';
const AGAIN = 'The chat didn\'t load. Trying again…';
const TOO_OLD = 'This browser is too old for the chat. Update the phone, or try another browser.';
// Waits of 5 seconds and more take a twentieth of that, for the page that opens the app.
const HURRY = '{ const wait = window.setTimeout; window.setTimeout = (f, ms, ...a) => wait(f, ms >= 5000 ? ms / 20 : ms, ...a); }\n';

// Stands between the phone and the box, and does to each file of the app what
// `how(path)` says: nothing, 'drop', { after: ms } or { every: ms } between its pieces.
// { asked: the paths that got here, bytes: what was given of all }.
async function between(browser, chat, how, use) {
  const seen = { asked: [], bytes: 0 };
  const server = http.createServer((req, res) => {
    seen.asked.push(req.url);
    const does = (req.url.startsWith('/chat-app/') && how(req.url)) || {};
    if (does === 'drop') return void req.socket.destroy();
    const on = http.request(chat.box.site + req.url, { method: req.method, headers: { ...req.headers, connection: 'close' } }, async (from) => {
      const parts = [];
      for await (const d of from) parts.push(d);
      const body = Buffer.concat(parts);
      seen.bytes += body.length;
      if (does.after) await nap(does.after);
      res.writeHead(from.statusCode, from.headers);
      if (!does.every) return void res.end(body);
      for (let i = 0; i < 12; i++) { res.write(body.subarray((body.length * i) / 12, (body.length * (i + 1)) / 12)); await nap(does.every); }
      return void res.end();
    });
    on.on('error', () => res.destroy());
    req.pipe(on);
    return undefined;
  });
  await new Promise((r) => { server.listen(0, '127.0.0.1', r); });
  browser.lead(server.address().port);
  try { await use(seen); } finally { server.closeAllConnections(); server.close(); }
}
const ofApp = (seen) => seen.asked.filter((at) => at.startsWith('/chat-app/'));
const opened = (page) => page.until('the app is there', async () => (await page.isApp()) && !(await page.has(OPENING)) && !(await page.has(AGAIN)) && (await page.tab.tree()).length > 0, 20000);

// The app's folder again, as another version.
async function another(use) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'tvbox-app-'));
  try {
    fs.cpSync(APP, folder, { recursive: true });
    const list = JSON.parse(fs.readFileSync(path.join(folder, 'files.json'), 'utf8'));
    fs.writeFileSync(path.join(folder, 'files.json'), JSON.stringify({ ...list, version: 'f'.repeat(16) }));
    await use(folder);
  } finally { fs.rmSync(folder, { recursive: true, force: true }); }
}

test('the app is kept by the phone', (use, browser) => use([], (chat) => between(browser, chat, () => null, async (seen) => {
  const page = await chat.page({ waits: false });
  await opened(page);
  assert.ok(seen.bytes > 1e6 && seen.bytes < 6e6, 'the first time took ' + seen.bytes);
  const first = ofApp(seen);
  assert.ok(first.length > 3);
  assert.deepEqual(first, [...new Set(first)], 'each was asked for once');
  await opened(await chat.page({ of: page, waits: false }));
  assert.deepEqual(ofApp(seen).slice(first.length), []);
})));

test('letters the app can\'t show don\'t trouble the box', (use, browser) => use([{ words: '🎄🎅 naïve 圣诞节' }], (chat) => between(browser, chat, () => null, async (seen) => {
  const page = await chat.asked();
  await page.shows('🎄🎅 naïve 圣诞节');
  await nap(5000);
  assert.deepEqual(ofApp(seen), [...new Set(ofApp(seen))], 'each was asked for once');
  const words = (await page.tab.tree()).find((x) => x.role === 'StaticText' && x.name.startsWith('🎄'));
  const { x, y, height } = await words.at();
  const { data } = await page.tab.ask('Page.captureScreenshot', { format: 'png', clip: { x, y, width: 60, height, scale: 1 } });
  const dots = page.dotsOf(Buffer.from(data, 'base64'));
  assert.ok(dots.some(([r, g, b]) => g > r + 40 && g > b + 40) && dots.some(([r, g, b]) => r > g + 80 && r > b + 80), 'the tree is green and the hat is red');
  assert.deepEqual(page.tab.errors, []);
})));

test('an address of another version isn\'t there', (use) => use([], async (chat) => {
  const { app } = (await chat.call('/api/chat')).json;
  assert.match(app, /^[0-9a-f]{16}$/);
  const good = await chat.call('/chat-app/' + app + '/main.dart.js', undefined, null, { 'Accept-Encoding': 'gzip, deflate' });
  assert.deepEqual([good.status, good.headers['cache-control'], good.headers['content-encoding']], [200, 'public, max-age=31536000, immutable', 'gzip']);
  const plain = await chat.call('/chat-app/' + app + '/main.dart.js');
  assert.deepEqual([plain.status, plain.headers['content-encoding']], [200, undefined]);
  assert.ok(plain.bytes.equals(zlib.gunzipSync(good.bytes)), 'unpacked for one that doesn\'t take it packed');
  for (const at of ['0'.repeat(16) + '/main.dart.js', app + '/other.js', app + '/files.json', app + '/../files.json', app + '/%2e%2e/chat.js', app, '']) {
    const r = await chat.call('/chat-app/' + at);
    assert.deepEqual([at, r.status, r.headers['cache-control']], [at, 404, 'no-store']);
  }
}));

test('a box being set up gives its own version, whole', (use) => use([], (chat) => another(async (folder) => {
  const { version, file } = readApp(folder, () => {});
  const at = '/chat-app/' + version + '/flutter.js';
  const before = file(at, { 'accept-encoding': 'gzip;q=1.0, br' });
  assert.deepEqual([before.status, before.headers['Content-Encoding']], [200, 'gzip']);
  fs.writeFileSync(path.join(folder, 'flutter.js.gz'), zlib.gzipSync('another'));
  assert.ok(file(at, { 'accept-encoding': 'gzip' }).body.equals(before.body), 'not the new file at the old address');
  assert.equal(file(at, { 'accept-encoding': 'gzip;q=0' }).headers['Content-Encoding'], undefined);
})));

test('a script from another address is refused', (use) => use([], async (chat) => {
  const page = await chat.page();
  await page.tab.js('window.refused = []; addEventListener("securitypolicyviolation", (e) => refused.push(e.blockedURI)); { const s = document.createElement("script"); s.src = "http://other.test/a.js"; document.body.append(s); } 1');
  await page.until('it is refused', async () => (await page.tab.js('refused.join()')).startsWith('http://other.test'));
}));

test('an open app takes the new version', (use, browser) => use([], (chat) => another(async (folder) => {
  const page = await chat.page();
  await page.type(TEXT, 'Play Christmas');
  const loads = () => page.tab.asked.filter((r) => /^\/chat[\w-]*$/.test(r.path)).length;
  const before = loads();
  await chat.box.again({ chatApp: folder });
  browser.lead(Number(new URL(chat.box.site).port));
  await page.tab.leaveAndComeBack();
  await page.until('it is loaded again', () => loads() > before);
  await page.until('the chat is there', async () => (await page.on()) === 'talk', 20000);
  assert.equal(await page.holds(TEXT), 'Play Christmas');
  await page.wake();
  await nap(500);
  assert.equal(loads(), before + 1, 'once');
})));

test('the app is waited for', (use, browser) => use([], (chat) => between(browser, chat, () => ({ after: 2000 }), async () => {
  const page = await chat.page({ waits: false });
  const began = Date.now();
  await page.shows(OPENING);
  while (Date.now() - began < 1900) { assert.deepEqual([await page.has(OPENING), await page.has(AGAIN)], [true, false]); await nap(100); }
  await opened(page);
  assert.ok(!(await page.has(AGAIN)));
})));

test('an app that didn\'t come is tried again', (use, browser) => use([], async (chat) => {
  let away = true;
  await between(browser, chat, () => (away ? 'drop' : null), async (seen) => {
    const page = await chat.page({ waits: false, first: HURRY });
    await page.shows(AGAIN);
    const once = ofApp(seen).length;
    await page.until('it asks again', () => ofApp(seen).length > once);
    assert.equal(seen.asked.filter((at) => /^\/chat[\w-]*$/.test(at)).length, 1, 'without loading the page again');
    away = false;
    await opened(page);
  });
}));

test('a box that stops answering is asked again', (use, browser) => use([], async (chat) => {
  let pages = 0;
  const page = await chat.page({ new: true, waits: false, first: HURRY, meet: ({ path: at }) => {
    if (at.startsWith('/chat-app/')) return { status: 404 };
    if (at === '/chat' && ++pages > 1) return new Promise(() => {}); // it never answers
    return undefined;
  } });
  await page.until('it asks again', () => pages > 2, 20000);
}));

test('an app that stops coming is tried again', (use, browser) => use([], async (chat) => {
  let away = true;
  await between(browser, chat, (at) => (away && at.endsWith('.wasm') ? { after: 4000 } : null), async () => {
    const page = await chat.page({ waits: false, first: HURRY });
    await page.shows(AGAIN);
    away = false;
    await opened(page);
  });
}));

test('an app that can\'t start is tried again', (use) => use([], async (chat) => {
  // The first time, what draws can't be made.
  const page = await chat.page({ waits: false, first: HURRY + 'if (!sessionStorage.getItem("seen")) { sessionStorage.setItem("seen", "1"); WebAssembly.instantiateStreaming = WebAssembly.instantiate = () => Promise.reject(new Error("no room")); }\n' });
  await page.shows(AGAIN);
  await opened(page);
}));

test('a page whose version is gone takes the one there is', (use, browser) => use([], (chat) => another(async (folder) => {
  let late = true;
  await between(browser, chat, () => (late ? 'drop' : null), async (seen) => {
    const page = await chat.page({ waits: false, first: HURRY });
    await page.shows(AGAIN);
    await chat.box.again({ chatApp: folder });
    late = false;
    await opened(page);
    assert.equal(seen.asked.filter((at) => /^\/chat[\w-]*$/.test(at)).length, 3, 'the page, a look at the new one, and that');
  });
})));

test('a slow phone isn\'t cut off', (use, browser) => use([], (chat) => between(browser, chat, () => ({ every: 200 }), async (seen) => {
  const page = await chat.page({ waits: false, first: HURRY });
  const began = Date.now();
  await page.shows(OPENING);
  while (!(await page.isApp())) { assert.ok(!(await page.has(AGAIN)), 'nothing is wrong'); await nap(50); }
  await opened(page);
  assert.ok(Date.now() - began > 2000, 'twice as long as it waits for one that stopped');
  assert.deepEqual(ofApp(seen), [...new Set(ofApp(seen))], 'each was asked for once');
})));

test('a browser that is too old is told so', (use) => use([], async (chat) => {
  const page = await chat.page({ waits: false, first: 'delete window.WebAssembly;' });
  await page.shows(TOO_OLD);
  assert.ok(!(await page.has(OPENING)));
  assert.deepEqual(page.tab.asked.filter((r) => r.path.startsWith('/chat-app/')), []);
}));

test('the app that is kept here is what was built, from what is in phone/', async () => {
  const sha = (bytes) => crypto.createHash('sha256').update(bytes).digest('hex');
  const under = (folder) => fs.readdirSync(folder, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? under(path.join(folder, f.name)) : [path.join(folder, f.name)]));
  const list = JSON.parse(fs.readFileSync(path.join(APP, 'files.json'), 'utf8'));
  const there = under(APP).map((p) => path.relative(APP, p)).filter((p) => p !== 'files.json').sort();
  assert.deepEqual(there, Object.keys(list.files).map((name) => name + '.gz').sort(), 'the files named, and no other');
  for (const [name, { sha256 }] of Object.entries(list.files)) assert.equal(sha(zlib.gunzipSync(fs.readFileSync(path.join(APP, name + '.gz')))), sha256, name);
  const all = (pairs) => sha(pairs.map(([name, hash]) => hash + '  ' + name + '\n').join(''));
  assert.equal(list.version, all(Object.entries(list.files).map(([name, f]) => [name, f.sha256])).slice(0, 16), 'the version');
  const phone = path.join(REPO, 'phone');
  const sources = ['lib', 'web', 'fonts'].flatMap((d) => under(path.join(phone, d))).map((p) => path.relative(phone, p))
    .concat('pubspec.yaml', 'pubspec.lock', '.fvmrc', 'build.sh', 'gather.js', 'letters.txt').filter((p) => path.basename(p) !== '.DS_Store').sort();
  assert.equal(list.sources, all(sources.map((name) => [name, sha(fs.readFileSync(path.join(phone, name)))])), 'phone/ was changed after the last build: run phone/build.sh');
});

run();
