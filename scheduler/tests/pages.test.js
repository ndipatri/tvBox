// Tests for the pages the box hosts (scheduler/pages.js), run with Node:
//   node scheduler/tests/pages.test.js
// Each test has its own pages folder in a temporary directory; the pages
// server's requests go straight to route() and receive(), with raw URLs.
'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Readable } = require('stream');
const config = require('../config.js');
const { createPages } = require('../pages.js');

const MB = 1024 * 1024;
const GB = 1024 * MB;

let passed = 0;
const tests = [];
function test(name, fn) { tests.push([name, fn]); }

// Pages in a fresh folder, on a box named tvbox at 10.0.0.25, with `free`
// bytes on the card.
function pagesBox(free = 20 * GB) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'tvbox-pages-'));
  const root = path.join(home, 'video-scheduler', 'pages');
  const logs = [];
  const changed = [];
  const b = { home, root, logs, changed, free };
  b.pages = createPages({
    root,
    config,
    hostname: 'tvbox',
    readAddress: () => '10.0.0.25',
    freeBytes: () => b.free,
    log: (m) => logs.push(m),
    changed: (name) => changed.push(name),
  });
  // A page with these files ({ path: text }), and its key.
  b.page = (name, files = {}) => {
    const made = b.pages.make(name);
    assert.equal(made.status, 201, JSON.stringify(made));
    for (const [p, text] of Object.entries(files)) {
      fs.mkdirSync(path.dirname(path.join(root, name, p)), { recursive: true });
      fs.writeFileSync(path.join(root, name, p), text);
    }
    return JSON.parse(made.body).key;
  };
  // A request to the pages server; `body` a Buffer or a stream. Tells
  // whether the body was read.
  b.send = async (method, url, { key, body, length, origin } = {}) => {
    const headers = {};
    if (key !== undefined) headers['x-page-key'] = key;
    if (origin) headers.origin = origin;
    let stream = null;
    const answer = { bodyRead: false };
    if (body !== undefined) {
      const data = body;
      stream = data instanceof Readable ? data : new Readable({
        read() { answer.bodyRead = true; this.push(data); this.push(null); },
      });
      headers['content-length'] = String(length === undefined ? data.length : length);
    }
    const r = b.pages.route(method, url, headers);
    if (r.receive) {
      const done = await b.pages.receive(Object.assign({ stream }, r.receive));
      return Object.assign(answer, done);
    }
    if (r.response.file) return Object.assign(answer, r.response, { body: fs.readFileSync(r.response.file) });
    return Object.assign(answer, r.response);
  };
  b.file = (p) => { try { return fs.readFileSync(path.join(root, p), 'utf8'); } catch (e) { return null; } };
  // Every file under the video folder, relative to it.
  b.all = () => {
    const out = [];
    const walk = (dir, rel) => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        if (e.isDirectory()) walk(path.join(dir, e.name), rel + e.name + '/');
        else out.push(rel + e.name);
      }
    };
    walk(path.join(home, 'video-scheduler'), '');
    return out.sort();
  };
  return b;
}
const json = (r) => JSON.parse(r.body.toString());

// ---- Serving ----

test("a page's files are served", async () => {
  const b = pagesBox();
  b.page('cafe', { 'index.html': '<h1>Cafe</h1>', 'photos/beans.jpg': 'JPEG' });
  const page = await b.send('GET', '/cafe/');
  assert.equal(page.status, 200);
  assert.equal(page.type, 'text/html');
  assert.equal(page.body.toString(), '<h1>Cafe</h1>');
  assert.equal(page.headers['Cache-Control'], 'no-store');
  const pic = await b.send('GET', '/cafe/photos/beans.jpg');
  assert.equal(pic.status, 200);
  assert.equal(pic.type, 'image/jpeg');
  assert.equal(pic.body.toString(), 'JPEG');
  assert.equal(pic.headers['Cache-Control'], 'no-store');
  assert.equal(pic.headers['X-Content-Type-Options'], 'nosniff');
});

test("a page's address without its last slash is sent to it", async () => {
  const b = pagesBox();
  b.page('cafe', { 'index.html': 'x' });
  const r = await b.send('GET', '/cafe');
  assert.equal(r.status, 301);
  assert.equal(r.headers.Location, '/cafe/');
});

test('no other site may write to a page', async () => {
  const b = pagesBox();
  b.page('cafe');
  const r = await b.send('OPTIONS', '/cafe/cafe.json', { origin: 'http://example.com' });
  assert.equal(r.status, 405);
  assert.ok(!Object.keys(r.headers || {}).some((h) => /^access-control-/i.test(h)), JSON.stringify(r.headers));
});

test("a file a page doesn't have is not found", async () => {
  const b = pagesBox();
  b.page('cafe', { 'index.html': 'x' });
  for (const url of ['/cafe/menu.html', '/bakery/']) {
    const r = await b.send('GET', url);
    assert.equal(r.status, 404, url);
    assert.deepEqual(json(r), { error: 'Not found.' });
  }
});

test("the pages server doesn't answer for the box", async () => {
  const b = pagesBox();
  b.page('cafe', { 'index.html': 'x' });
  const r = await b.send('GET', '/api/status');
  assert.equal(r.status, 404);
  assert.deepEqual(json(r), { error: 'Not found.' });
});

// ---- Saving and removing ----

test('a key holder saves a file to a page', async () => {
  const b = pagesBox();
  const key = b.page('cafe');
  const data = Buffer.alloc(1000, 7);
  const r = await b.send('PUT', '/cafe/photos/beans.jpg', { key, body: data });
  assert.equal(r.status, 200, JSON.stringify(r));
  assert.ok(fs.readFileSync(path.join(b.root, 'cafe/photos/beans.jpg')).equals(data));
  assert.deepEqual(b.changed, ['cafe'], 'the box hears the page changed');
});

test("a save without the page's key is refused", async () => {
  const b = pagesBox();
  b.page('cafe', { 'cafe.json': '{"title":"Mochi"}' });
  for (const key of ['not-the-key', undefined]) {
    const r = await b.send('PUT', '/cafe/cafe.json', { key, body: Buffer.from('{"title":"Hacked"}') });
    assert.equal(r.status, 403);
    assert.deepEqual(json(r), { error: "That key can't change the page cafe." });
    assert.equal(r.bodyRead, false);
  }
  assert.equal(b.file('cafe/cafe.json'), '{"title":"Mochi"}');
  assert.deepEqual(b.changed, []);
});

test('a save that stops partway leaves the old file', async () => {
  const b = pagesBox();
  const key = b.page('cafe', { 'cafe.json': '{"title":"Mochi"}' });
  let sent = false;
  const stream = new Readable({
    read() {
      if (sent) { this.destroy(new Error('aborted')); return; }
      sent = true;
      this.push(Buffer.alloc(200, 1));
    },
  });
  const r = await b.send('PUT', '/cafe/cafe.json', { key, body: stream, length: 500 });
  assert.notEqual(r.status, 200);
  assert.equal(b.file('cafe/cafe.json'), '{"title":"Mochi"}');
  assert.deepEqual(fs.readdirSync(path.join(b.root, 'cafe')), ['cafe.json'], 'no part file left');
  assert.deepEqual(b.changed, []);
});

test('a path out of the page is refused', async () => {
  const b = pagesBox();
  const key = b.page('cafe');
  const before = b.all();
  for (const url of ['/cafe/../filters.json', '/cafe/%2E%2E/filters.json', '/cafe/.hidden', '/cafe/a//b.txt', '/cafe/a%5Cb.txt']) {
    const r = await b.send('PUT', url, { key, body: Buffer.from('x') });
    assert.equal(r.status, 400, url);
    assert.deepEqual(json(r), { error: 'Bad file name.' }, url);
    assert.equal(r.bodyRead, false, url);
  }
  assert.deepEqual(b.all(), before);
});

test('a key holder removes a file from a page', async () => {
  const b = pagesBox();
  const key = b.page('cafe', { 'photos/beans.jpg': 'JPEG' });
  const r = await b.send('DELETE', '/cafe/photos/beans.jpg', { key });
  assert.equal(r.status, 200);
  assert.ok(!fs.existsSync(path.join(b.root, 'cafe/photos')), 'the emptied folder goes too');
  assert.ok(fs.existsSync(path.join(b.root, 'cafe')), "but not the page's own folder");
  assert.deepEqual(b.changed, ['cafe']);
  const again = await b.send('PUT', '/cafe/index.html', { key, body: Buffer.from('x') });
  assert.equal(again.status, 200, 'the key still works');
});

test("a removal without the page's key is refused", async () => {
  const b = pagesBox();
  b.page('cafe', { 'photos/beans.jpg': 'JPEG' });
  const r = await b.send('DELETE', '/cafe/photos/beans.jpg', { key: 'wrong' });
  assert.equal(r.status, 403);
  assert.deepEqual(json(r), { error: "That key can't change the page cafe." });
  assert.equal(b.file('cafe/photos/beans.jpg'), 'JPEG');
});

test("a page's files are listed", async () => {
  const b = pagesBox();
  b.page('cafe', { 'photos/beans.jpg': 'x'.repeat(1000), 'index.html': 'y'.repeat(300) });
  const r = await b.send('GET', '/cafe/.files');
  assert.equal(r.status, 200);
  assert.deepEqual(json(r), [{ path: 'index.html', bytes: 300 }, { path: 'photos/beans.jpg', bytes: 1000 }]);
});

// ---- Room ----

test('a file over 20 MB is refused', async () => {
  const b = pagesBox(20 * GB);
  const key = b.page('cafe');
  const r = await b.send('PUT', '/cafe/big.jpg', { key, body: Buffer.from('x'), length: 20 * MB + 1 });
  assert.equal(r.status, 413);
  assert.deepEqual(json(r), { error: 'Too big: one file on a page can be at most 20 MB.' });
  assert.equal(r.bodyRead, false);
  assert.deepEqual(fs.readdirSync(path.join(b.root, 'cafe')), []);
  assert.ok(b.pages.route('PUT', '/cafe/big.jpg', { 'x-page-key': key, 'content-length': String(20 * MB) }).receive, '20 MB is fine');
});

test('a save that would leave under 2 GB free is refused', async () => {
  const b = pagesBox(2 * GB + MB);
  const key = b.page('cafe');
  const r = await b.send('PUT', '/cafe/beans.jpg', { key, body: Buffer.from('x'), length: 5 * MB });
  assert.equal(r.status, 507);
  assert.deepEqual(json(r), { error: 'Not enough room on the box for beans.jpg: 2 GB must stay free.' });
  assert.equal(r.bodyRead, false);
  assert.deepEqual(fs.readdirSync(path.join(b.root, 'cafe')), []);
});

// ---- Keys ----

test('a save under way when the key is replaced is refused', async () => {
  const b = pagesBox();
  const key = b.page('cafe', { 'cafe.json': '{"title":"Mochi"}' });
  const stream = new Readable({ read() {} });
  const save = b.send('PUT', '/cafe/cafe.json', { key, body: stream, length: 10 });
  stream.push(Buffer.from('12345'));
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(b.pages.newKey('cafe', key).status, 200);
  stream.push(Buffer.from('67890'));
  stream.push(null);
  assert.equal((await save).status, 403);
  assert.equal(b.file('cafe/cafe.json'), '{"title":"Mochi"}');
  assert.deepEqual(fs.readdirSync(path.join(b.root, 'cafe')), ['cafe.json']);
});

test('a lost key is replaced on the box', async () => {
  const b = pagesBox();
  const old = b.page('cafe');
  const out = require('child_process').execFileSync(process.execPath, [path.join(__dirname, '..', 'pages.js'), 'new-key', 'cafe'],
    { env: Object.assign({}, process.env, { HOME: b.home }) }).toString();
  const m = /^New key for cafe: (\S{32,})\n$/.exec(out);
  assert.ok(m, out);
  assert.equal((await b.send('PUT', '/cafe/a.txt', { key: old, body: Buffer.from('x') })).status, 403);
  assert.equal((await b.send('PUT', '/cafe/a.txt', { key: m[1], body: Buffer.from('x') })).status, 200);
});

test("a key file that can't be read is never written over", async () => {
  const b = pagesBox();
  b.page('cafe');
  fs.writeFileSync(path.join(b.root, '.keys.json'), '{"cafe": "abc');
  assert.throws(() => b.pages.make('bakery'));
  assert.equal(b.file('.keys.json'), '{"cafe": "abc');
  assert.ok(!fs.existsSync(path.join(b.root, 'bakery')), 'and no page without a key');
});

// ---- Around the edges ----

test('part files left from before are cleared, and only those', async () => {
  const b = pagesBox();
  b.page('cafe', { 'index.html': 'x', 'photos/.part-abc-beans.jpg': 'half', 'photos/beans.jpg': 'JPEG' });
  b.pages.clearLeftovers();
  assert.deepEqual(b.all(), ['pages/.keys.json', 'pages/cafe/index.html', 'pages/cafe/photos/beans.jpg']);
});

test('a save the box fails to write is logged, not blamed on the sender', async () => {
  const b = pagesBox();
  const key = b.page('cafe');
  const real = fs.renameSync;
  fs.renameSync = () => { throw Object.assign(new Error('EIO: i/o error'), { code: 'EIO' }); };
  let r;
  try { r = await b.send('PUT', '/cafe/a.txt', { key, body: Buffer.from('x') }); } finally { fs.renameSync = real; }
  assert.equal(r.status, 500);
  assert.ok(b.logs.some((l) => l.includes("couldn't save a.txt: EIO")), b.logs.join('\n'));
});

test('removing the last file of a folder while a save goes into it', async () => {
  const b = pagesBox();
  const key = b.page('cafe', { 'photos/old.jpg': 'OLD' });
  const stream = new Readable({ read() {} });
  const save = b.send('PUT', '/cafe/photos/new.jpg', { key, body: stream, length: 3 });
  // At once, before the save's part file is open.
  assert.equal((await b.send('DELETE', '/cafe/photos/old.jpg', { key })).status, 200);
  stream.push(Buffer.from('NEW'));
  stream.push(null);
  assert.equal((await save).status, 200);
  assert.equal(b.file('cafe/photos/new.jpg'), 'NEW');
});

test("a file can't be saved under another file", async () => {
  const b = pagesBox();
  const key = b.page('cafe', { 'a.txt': 'x' });
  const r = await b.send('PUT', '/cafe/a.txt/b.txt', { key, body: Buffer.from('x') });
  assert.equal(r.status, 400);
  assert.equal(b.file('cafe/a.txt'), 'x');
});

(async () => {
  for (const [name, fn] of tests) {
    try { await fn(); passed++; } catch (e) { console.error('FAIL: ' + name + '\n  ' + (e.stack || e.message).split('\n').slice(0, 3).join('\n  ')); process.exitCode = 1; }
  }
  console.log(passed + ' passed' + (process.exitCode ? ', some FAILED' : ''));
})();
