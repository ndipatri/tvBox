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
// bytes on the card (a number, or a function that tells), at `b.clock`. Set
// b.rename to stand in for the card's renames.
function pagesBox(free = 20 * GB) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'tvbox-pages-'));
  const root = path.join(home, 'video-scheduler', 'pages');
  const logs = [];
  const changed = [];
  const b = { home, root, logs, changed, free, clock: at(12, 22, 11, 1, 17), rename: fs.renameSync };
  b.pages = createPages({
    root,
    config,
    hostname: 'tvbox',
    readAddress: () => '10.0.0.25',
    freeBytes: () => (typeof b.free === 'function' ? b.free() : b.free),
    now: () => b.clock,
    rename: (from, to) => b.rename(from, to),
    log: (m) => logs.push(m),
    changed: (name) => changed.push(name),
  });
  // A page with these files ({ path: text }), put there before the box started.
  b.page = (name, files = {}) => {
    const made = b.pages.make(name);
    assert.equal(made.status, 201, JSON.stringify(made));
    for (const [p, text] of Object.entries(files)) {
      fs.mkdirSync(path.dirname(path.join(root, name, p)), { recursive: true });
      fs.writeFileSync(path.join(root, name, p), text);
    }
  };
  // A request to the pages server; `body` a Buffer or a stream. Tells
  // whether the body was read.
  b.send = async (method, url, { body, length, host = 'tvbox.local:8090', origin } = {}) => {
    const headers = { host };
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
  // One of the pages' functions, which must be there.
  b.ask = (name, ...args) => {
    assert.equal(typeof b.pages[name], 'function', 'pages.js has ' + name);
    return b.pages[name](...args);
  };
  // Saves `text` to a file of a page at `clock`; it must be taken.
  b.save = async (url, text, clock = b.clock) => {
    b.clock = clock;
    const done = await b.send('PUT', url, { body: Buffer.from(text) });
    assert.equal(done.status, 200, JSON.stringify(done));
  };
  // A page's versions, newest first, and a file of one of them.
  b.versions = (page) => JSON.parse(b.ask('versions', page).body).map((v) => v.version);
  b.kept = (page, version, file) => b.file('.versions/' + page + '/' + version + '/' + file);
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
// A time in 2026 (2027 in January), by the box's clock.
function at(month, day, hour, minute, second = 0) { return new Date(month === 1 ? 2027 : 2026, month - 1, day, hour, minute, second); }
const later = (b, ms) => { b.clock = new Date(b.clock.getTime() + ms); };
// A page's versions made by hand, as { version: { path: text } }.
function versionsOf(b, page, all) {
  for (const [version, files] of Object.entries(all)) {
    for (const [p, text] of Object.entries(files)) {
      const to = path.join(b.root, '.versions', page, version, p);
      fs.mkdirSync(path.dirname(to), { recursive: true });
      fs.writeFileSync(to, text);
    }
  }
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

test('a file is saved to a page', async () => {
  const b = pagesBox();
  b.page('cafe');
  const data = Buffer.alloc(1000, 7);
  const r = await b.send('PUT', '/cafe/photos/beans.jpg', { body: data });
  assert.equal(r.status, 200, JSON.stringify(r));
  assert.ok(fs.readFileSync(path.join(b.root, 'cafe/photos/beans.jpg')).equals(data));
  assert.deepEqual(b.changed, ['cafe'], 'the box hears the page changed');
});

test('a save that stops partway leaves the old file', async () => {
  const b = pagesBox();
  b.page('cafe', { 'cafe.json': '{"title":"Mochi"}' });
  let sent = false;
  const stream = new Readable({
    read() {
      if (sent) { this.destroy(new Error('aborted')); return; }
      sent = true;
      this.push(Buffer.alloc(200, 1));
    },
  });
  const r = await b.send('PUT', '/cafe/cafe.json', { body: stream, length: 500 });
  assert.notEqual(r.status, 200);
  assert.equal(b.file('cafe/cafe.json'), '{"title":"Mochi"}');
  assert.deepEqual(fs.readdirSync(path.join(b.root, 'cafe')), ['cafe.json'], 'no part file left');
  assert.deepEqual(b.changed, []);
});

test('a path out of the page is refused', async () => {
  const b = pagesBox();
  b.page('cafe');
  const before = b.all();
  for (const url of ['/cafe/../filters.json', '/cafe/%2E%2E/filters.json', '/cafe/.hidden', '/cafe/a//b.txt', '/cafe/a%5Cb.txt']) {
    const r = await b.send('PUT', url, { body: Buffer.from('x') });
    assert.equal(r.status, 400, url);
    assert.deepEqual(json(r), { error: 'Bad file name.' }, url);
    assert.equal(r.bodyRead, false, url);
  }
  assert.deepEqual(b.all(), before);
});

test('a file is removed from a page', async () => {
  const b = pagesBox();
  b.page('cafe', { 'photos/beans.jpg': 'JPEG' });
  const r = await b.send('DELETE', '/cafe/photos/beans.jpg');
  assert.equal(r.status, 200);
  assert.ok(!fs.existsSync(path.join(b.root, 'cafe/photos')), 'the emptied folder goes too');
  assert.ok(fs.existsSync(path.join(b.root, 'cafe')), "but not the page's own folder");
  assert.deepEqual(b.changed, ['cafe']);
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
  b.page('cafe');
  const r = await b.send('PUT', '/cafe/big.jpg', { body: Buffer.from('x'), length: 20 * MB + 1 });
  assert.equal(r.status, 413);
  assert.deepEqual(json(r), { error: 'Too big: one file on a page can be at most 20 MB.' });
  assert.equal(r.bodyRead, false);
  assert.deepEqual(fs.readdirSync(path.join(b.root, 'cafe')), []);
  assert.ok(b.pages.route('PUT', '/cafe/big.jpg', { host: 'tvbox.local:8090', 'content-length': String(20 * MB) }).receive, '20 MB is fine');
});

test('a save that would leave under 2 GB free is refused', async () => {
  const b = pagesBox(2 * GB + MB);
  b.page('cafe');
  const r = await b.send('PUT', '/cafe/beans.jpg', { body: Buffer.from('x'), length: 5 * MB });
  assert.equal(r.status, 507);
  assert.deepEqual(json(r), { error: 'Not enough room on the box for beans.jpg: 2 GB must stay free.' });
  assert.equal(r.bodyRead, false);
  assert.deepEqual(fs.readdirSync(path.join(b.root, 'cafe')), []);
});

test('an old version makes way for a new file', async () => {
  const b = pagesBox();
  b.page('cafe');
  versionsOf(b, 'bakery', { '2026-12-20-09-30-00': { 'a.jpg': 'x'.repeat(5 * MB) } });
  versionsOf(b, 'cafe', { '2026-12-21-09-30-00': { 'b.jpg': 'x'.repeat(5 * MB) } });
  // What the card has free grows as versions go.
  const held = () => b.all().filter((p) => p.includes('.versions/')).length * 5 * MB;
  b.free = () => 2 * GB + 11 * MB - held();
  const r = await b.send('PUT', '/cafe/beans.jpg', { body: Buffer.alloc(4 * MB) });
  assert.equal(r.status, 200, JSON.stringify(r));
  assert.deepEqual(b.versions('bakery'), []);
  assert.deepEqual(b.versions('cafe'), ['2026-12-21-09-30-00']);
  assert.ok(b.logs.includes('Pages: removed the oldest earlier versions to make room.'), b.logs.join('\n'));
});

test("no version is lost to a file that won't fit anyway", async () => {
  const b = pagesBox(2 * GB + MB);
  b.page('cafe', { 'same.jpg': 'x'.repeat(12 * MB) });
  versionsOf(b, 'cafe', { '2026-12-21-09-30-00': { 'b.jpg': 'x'.repeat(5 * MB) } });
  // A file the page still uses would free nothing.
  fs.linkSync(path.join(b.root, 'cafe/same.jpg'), path.join(b.root, '.versions/cafe/2026-12-21-09-30-00/same.jpg'));
  const r = await b.send('PUT', '/cafe/beans.jpg', { body: Buffer.from('x'), length: 15 * MB });
  assert.equal(r.status, 507);
  assert.deepEqual(json(r), { error: 'Not enough room on the box for beans.jpg: 2 GB must stay free.' });
  assert.deepEqual(b.versions('cafe'), ['2026-12-21-09-30-00']);
  assert.equal(b.kept('cafe', '2026-12-21-09-30-00', 'b.jpg').length, 5 * MB);
});

// ---- Who may change a page ----

const OWN_ADDRESS = { error: 'Open the box by its own address to change it.' };

test("a site made to look like the box can't change a page", async () => {
  const b = pagesBox();
  b.page('cafe', { 'cafe.json': '{"title":"Mochi"}' });
  const evil = 'evil.example.com:8090';
  const r = await b.send('PUT', '/cafe/cafe.json', { host: evil, origin: 'http://' + evil, body: Buffer.from('{}') });
  assert.equal(r.status, 403);
  assert.deepEqual(json(r), OWN_ADDRESS);
  assert.equal(r.bodyRead, false);
  assert.equal(b.file('cafe/cafe.json'), '{"title":"Mochi"}');
});

test("another site can't change a page", async () => {
  const b = pagesBox();
  b.page('cafe', { 'cafe.json': '{}' });
  for (const origin of ['http://example.com', 'null']) {
    const r = await b.send('DELETE', '/cafe/cafe.json', { host: '10.0.0.25:8090', origin });
    assert.equal(r.status, 403, origin);
    assert.deepEqual(json(r), OWN_ADDRESS, origin);
  }
  assert.equal(b.file('cafe/cafe.json'), '{}');
});

test("a page and an agent change a page by the box's address", async () => {
  const b = pagesBox();
  b.page('cafe');
  for (const from of [{ host: '10.0.0.25:8090', origin: 'http://10.0.0.25:8090' }, { host: 'tvbox.local:8090' }]) {
    const r = await b.send('PUT', '/cafe/cafe.json', Object.assign({ body: Buffer.from('{}') }, from));
    assert.equal(r.status, 200, JSON.stringify(from));
  }
});

test("which addresses are the box's own", () => {
  const { fromOwnAddress } = require('../pages.js');
  assert.equal(typeof fromOwnAddress, 'function', 'pages.js has fromOwnAddress');
  for (const host of ['10.0.0.25', '10.0.0.25:8090', '[fe80::1]:8090', '[::1]', 'localhost:8080', 'tvbox', 'TVBOX.Local', 'tvbox.local.', 'tvbox.lan',
    'tvbox.localdomain', 'tvbox.home', 'tvbox.home.arpa', 'tvbox.internal']) {
    assert.equal(fromOwnAddress({ host }), true, host);
    assert.equal(fromOwnAddress({ host, origin: 'http://' + host }), true, 'http://' + host);
  }
  for (const host of [undefined, '', 'example.com', 'tvbox.local.example.com', '10.0.0.25.example.com', 'tvboxlocal.com', 'a b', 'x@tvbox.local', '.local', 'tvbox.local/x', 'tvbox.local:x']) assert.equal(fromOwnAddress({ host }), false, String(host));
  assert.equal(fromOwnAddress({ host: 'tvbox.local', origin: 'http://tvbox.local:80' }), true, 'the default port');
  for (const origin of ['http://tvbox.local:8090', 'https://tvbox.local', 'http://10.0.0.25', 'null', '', 'nonsense', 'file://']) {
    assert.equal(fromOwnAddress({ host: 'tvbox.local', origin }), false, 'from ' + origin);
  }
});

test("a page can't be framed by another site", async () => {
  const b = pagesBox();
  b.page('cafe', { 'index.html': 'x' });
  assert.equal((await b.send('GET', '/cafe/')).headers['X-Frame-Options'], 'SAMEORIGIN');
});

// ---- Earlier versions ----

test('a page is kept before it changes', async () => {
  const b = pagesBox();
  b.page('cafe', { 'cafe.json': '{"title":"Mochi"}' });
  await b.save('/cafe/cafe.json', '{"title":"Harbor"}', at(12, 22, 11, 1, 17));
  assert.deepEqual(b.versions('cafe'), ['2026-12-22-11-01-17']);
  assert.equal(b.kept('cafe', '2026-12-22-11-01-17', 'cafe.json'), '{"title":"Mochi"}');
  assert.equal(b.file('cafe/cafe.json'), '{"title":"Harbor"}');
});

test('changes close together make one version', async () => {
  const b = pagesBox();
  b.page('cafe', { 'beans.json': 'old', 'photos/old.jpg': 'OLD' });
  await b.save('/cafe/photos/new.jpg', 'NEW', at(12, 22, 11, 1));
  await b.save('/cafe/beans.json', 'new', at(12, 22, 11, 4));
  b.clock = at(12, 22, 11, 8);
  assert.equal((await b.send('DELETE', '/cafe/photos/old.jpg')).status, 200);
  assert.deepEqual(b.versions('cafe'), ['2026-12-22-11-01-00']);
  assert.deepEqual(b.all().filter((p) => p.includes('.versions')).map((p) => p.split('11-01-00/')[1]), ['beans.json', 'photos/old.jpg']);
  assert.equal(b.kept('cafe', '2026-12-22-11-01-00', 'beans.json'), 'old');
});

test('a change after five quiet minutes makes another version', async () => {
  const b = pagesBox();
  b.page('cafe', { 'cafe.json': 'one' });
  await b.save('/cafe/cafe.json', 'two', at(12, 22, 11, 1));
  await b.save('/cafe/cafe.json', 'three', at(12, 22, 11, 7));
  assert.deepEqual(b.versions('cafe'), ['2026-12-22-11-07-00', '2026-12-22-11-01-00']);
  assert.equal(b.kept('cafe', '2026-12-22-11-07-00', 'cafe.json'), 'two');
  // A removal is a change too.
  b.clock = at(12, 22, 11, 20);
  await b.send('DELETE', '/cafe/cafe.json');
  assert.equal(b.kept('cafe', '2026-12-22-11-20-00', 'cafe.json'), 'three');
});

test('only the ten newest versions are kept', async () => {
  const b = pagesBox();
  b.page('cafe', { 'cafe.json': 'now' });
  const ten = Array.from({ length: 10 }, (_, i) => '2026-12-' + (10 + i) + '-09-00-00');
  versionsOf(b, 'cafe', Object.fromEntries(ten.map((v) => [v, { 'cafe.json': v }])));
  await b.save('/cafe/cafe.json', 'new');
  assert.deepEqual(b.versions('cafe'), ['2026-12-22-11-01-17', ...ten.slice(1).reverse()]);
});

test('a version made after the clock goes back is still the newest', async () => {
  const b = pagesBox();
  b.page('cafe', { 'cafe.json': 'now' });
  // Nine older ones too: the one just made must not be the one dropped.
  versionsOf(b, 'cafe', Object.fromEntries(['2026-11-01-01-50-00', ...Array.from({ length: 9 }, (_, i) => '2026-10-1' + i + '-09-00-00')].map((v) => [v, { 'cafe.json': 'old' }])));
  await b.save('/cafe/cafe.json', 'new', new Date(2026, 10, 1, 1, 10));
  assert.equal(b.versions('cafe')[0], '2026-11-01-01-50-00-2');
  assert.equal(b.kept('cafe', '2026-11-01-01-50-00-2', 'cafe.json'), 'now');
  // The clock back again: not taken for a change moments later. -10 comes after -9.
  versionsOf(b, 'cafe', { '2026-11-01-01-50-00-9': { a: 'x' } });
  await b.save('/cafe/cafe.json', 'newer', new Date(2026, 10, 1, 1, 0));
  await b.save('/cafe/cafe.json', 'newest', new Date(2026, 10, 1, 1, 30));
  assert.deepEqual(b.versions('cafe').slice(0, 3), ['2026-11-01-01-50-00-11', '2026-11-01-01-50-00-10', '2026-11-01-01-50-00-9']);
});

test("a page's versions can't be opened as a page", async () => {
  const b = pagesBox();
  b.page('cafe', { 'cafe.json': 'one' });
  await b.save('/cafe/cafe.json', 'two');
  assert.equal(b.versions('cafe').length, 1);
  for (const url of ['/.versions/cafe/', '/cafe/.versions/', '/.versions/cafe/2026-12-22-11-01-17/cafe.json']) {
    const r = await b.send('GET', url);
    assert.equal(r.status, 404, url);
    assert.deepEqual(json(r), { error: 'Not found.' });
  }
  assert.deepEqual(json(await b.send('GET', '/cafe/.files')), [{ path: 'cafe.json', bytes: 3 }]);
  assert.deepEqual(b.pages.list().map((p) => p.name), ['cafe']);
});

test("a page that can't be kept is still changed", async () => {
  const b = pagesBox();
  b.page('cafe', { 'cafe.json': 'one' });
  fs.writeFileSync(path.join(b.root, '.versions'), 'a file in the way');
  await b.save('/cafe/cafe.json', 'two');
  assert.equal(b.file('cafe/cafe.json'), 'two');
  assert.ok(b.logs.some((l) => l.startsWith("WARNING: Pages: couldn't keep the earlier cafe: ")), b.logs.join('\n'));
});

test("a page's versions are listed newest first", async () => {
  const b = pagesBox();
  b.page('cafe');
  b.page('bakery');
  versionsOf(b, 'cafe', { '2026-12-20-09-30-00': { 'a.txt': 'x'.repeat(300) }, '2026-12-22-11-01-17': { 'a.txt': 'x'.repeat(300), 'photos/b.jpg': 'x'.repeat(1000) } });
  assert.deepEqual(json(b.ask('versions', 'cafe')), [{ version: '2026-12-22-11-01-17', bytes: 1300 }, { version: '2026-12-20-09-30-00', bytes: 300 }]);
  assert.deepEqual(json(b.ask('versions', 'bakery')), []);
  assert.deepEqual(json(b.ask('versions', '../pages')), []);
  assert.equal(b.ask('versions', undefined).status, 400);
});

// The page cafe as in the spec: its version has the title Mochi, and it now
// has the title Harbor and a new photo.
async function harbor() {
  const b = pagesBox();
  b.page('cafe', { 'cafe.json': '{"title":"Mochi"}' });
  await b.save('/cafe/photos/bag.jpg', 'JPEG');
  await b.save('/cafe/cafe.json', '{"title":"Harbor"}');
  b.changed.length = 0;
  later(b, 60 * 1000);
  return b;
}
const FIRST = '2026-12-22-11-01-17';

test('an earlier version is put back', async () => {
  const b = await harbor();
  const r = b.ask('restore', 'cafe', FIRST);
  assert.equal(r.status, 200, r.body);
  assert.deepEqual(json(r), { message: 'Put cafe back to ' + FIRST + '.' });
  assert.deepEqual(json(await b.send('GET', '/cafe/.files')), [{ path: 'cafe.json', bytes: 17 }]);
  assert.equal(b.file('cafe/cafe.json'), '{"title":"Mochi"}');
  assert.deepEqual(b.changed, ['cafe'], 'the box hears the page changed');
  assert.ok(b.versions('cafe').includes(FIRST));
  assert.ok(b.logs.includes('Pages: put cafe back to ' + FIRST), b.logs.join('\n'));
});

test('the version put back is never the one dropped', async () => {
  const b = pagesBox();
  b.page('cafe', { 'a.txt': 'now' });
  versionsOf(b, 'cafe', Object.fromEntries(Array.from({ length: 10 }, (_, i) => ['2026-12-1' + i + '-09-00-00', { 'a.txt': String(i) }])));
  assert.equal(b.ask('restore', 'cafe', '2026-12-10-09-00-00').status, 200);
  assert.equal(b.file('cafe/a.txt'), '0');
  assert.equal(b.versions('cafe').length, 11);
  assert.equal(b.versions('cafe').pop(), '2026-12-10-09-00-00');
});

test('putting a version back can be undone', async () => {
  const b = await harbor();
  b.ask('restore', 'cafe', FIRST);
  const newest = b.versions('cafe')[0];
  assert.notEqual(newest, FIRST);
  assert.equal(b.ask('restore', 'cafe', newest).status, 200);
  assert.equal(b.file('cafe/cafe.json'), '{"title":"Harbor"}');
  assert.equal(b.file('cafe/photos/bag.jpg'), 'JPEG');
});

test('changing a page put back leaves its version as it was', async () => {
  const b = await harbor();
  b.ask('restore', 'cafe', FIRST);
  await b.save('/cafe/cafe.json', '{"title":"Harbor"}');
  assert.equal(b.kept('cafe', FIRST, 'cafe.json'), '{"title":"Mochi"}');
});

test("a version that isn't there is refused", async () => {
  const b = await harbor();
  b.page('bakery', { 'index.html': 'x' });
  const before = b.all();
  for (const version of ['2020-01-01-00-00-00', '../bakery']) {
    const r = b.ask('restore', 'cafe', version);
    assert.equal(r.status, 404, version);
    assert.deepEqual(json(r), { error: 'Not found.' });
  }
  assert.equal(b.ask('restore', '../video-scheduler', FIRST).status, 404);
  assert.deepEqual(b.all(), before);
});

const NOT_KEPT = { error: "The box couldn't keep cafe as it is, so nothing was changed." };

test("a page that can't be kept isn't removed", async () => {
  const b = pagesBox();
  b.page('cafe', { 'index.html': 'x' });
  fs.writeFileSync(path.join(b.root, '.versions'), 'a file in the way');
  const r = b.ask('remove', 'cafe');
  assert.equal(r.status, 500);
  assert.deepEqual(json(r), NOT_KEPT);
  assert.equal(b.file('cafe/index.html'), 'x');
  assert.ok(b.logs.some((l) => l.startsWith("ERROR: Pages: couldn't keep cafe: ")), b.logs.join('\n'));
});

test("a page is left as it was when a version can't take its place", async () => {
  const b = await harbor();
  const before = b.all();
  const page = path.join(b.root, 'cafe');
  let failed = 0;
  b.rename = (from, to) => {
    if (to === page && path.basename(from).startsWith('.new-')) { failed++; throw new Error('EIO: i/o error'); }
    fs.renameSync(from, to);
  };
  const r = b.ask('restore', 'cafe', FIRST);
  assert.equal(failed, 1);
  assert.equal(r.status, 500);
  assert.deepEqual(json(r), NOT_KEPT);
  assert.deepEqual(b.all(), before);
  assert.equal(b.file('cafe/cafe.json'), '{"title":"Harbor"}');
});

test('a save under way when its page is put back or removed is refused', async () => {
  for (const [how, status] of [[(b) => b.ask('restore', 'cafe', FIRST), 500], [(b) => b.ask('remove', 'cafe'), 404]]) {
    const b = await harbor();
    const stream = new Readable({ read() {} });
    const save = b.send('PUT', '/cafe/menu.txt', { body: stream, length: 10 });
    stream.push(Buffer.from('12345'));
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(how(b).status, 200);
    stream.push(Buffer.from('67890'));
    stream.push(null);
    assert.equal((await save).status, status);
    assert.equal(b.file('cafe/menu.txt'), null);
    b.pages.clearLeftovers();
    assert.deepEqual(b.all().filter((p) => p.includes('.part-') || p.includes('menu')), []);
  }
});

// ---- Removed pages ----

test('a removed page is brought back', async () => {
  const b = pagesBox();
  const data = Buffer.from([0xff, 0xd8, 0, 1]);
  b.page('cafe', { 'index.html': 'x', 'photos/beans.jpg': data });
  assert.equal(b.ask('remove', 'cafe').status, 200);
  assert.deepEqual(b.pages.list(), []);
  const removed = b.ask('removed');
  assert.deepEqual(removed, [{ name: 'cafe', version: FIRST }]);
  assert.equal(b.ask('restore', 'cafe', removed[0].version).status, 200);
  assert.deepEqual(json(await b.send('GET', '/cafe/.files')).map((f) => f.path), ['index.html', 'photos/beans.jpg']);
  assert.ok(fs.readFileSync(path.join(b.root, 'cafe/photos/beans.jpg')).equals(data));
  assert.deepEqual(b.pages.list().map((p) => p.name), ['cafe']);
  assert.deepEqual(b.ask('removed'), []);
});

test('a removed page is gone after 30 days', async () => {
  const b = pagesBox();
  b.page('cafe', { 'index.html': 'x' });
  b.page('bakery', { 'index.html': 'x' });
  versionsOf(b, 'bakery', { '2026-12-22-12-00-00': { 'index.html': 'old' } });
  // The page's own versions are older than its removal, which is what counts.
  versionsOf(b, 'cafe', { '2026-11-01-09-00-00': { 'index.html': 'old' } });
  b.clock = at(12, 22, 12, 0);
  b.ask('remove', 'cafe');
  b.clock = at(1, 20, 12, 0);
  b.ask('forget');
  assert.deepEqual(b.ask('removed'), [{ name: 'cafe', version: '2026-12-22-12-00-00' }]);
  b.clock = at(1, 22, 12, 0);
  assert.deepEqual(b.ask('removed'), [], 'not offered even before the check');
  b.ask('forget');
  assert.deepEqual(b.versions('cafe'), []);
  assert.deepEqual(b.versions('bakery'), ['2026-12-22-12-00-00']);
});

test('a page emptied, then removed, can be brought back for 30 days from then', async () => {
  const b = pagesBox();
  b.page('cafe', { 'index.html': 'x' });
  b.clock = at(11, 1, 9, 0);
  await b.send('DELETE', '/cafe/index.html');
  b.clock = at(12, 22, 12, 0);
  assert.equal(b.ask('remove', 'cafe').status, 200);
  b.clock = at(1, 20, 12, 0);
  b.ask('forget');
  assert.deepEqual(b.ask('removed'), [{ name: 'cafe', version: '2026-11-01-09-00-00' }]);
});

test('a page made again under a removed name starts empty', async () => {
  const b = pagesBox();
  b.page('cafe', { 'index.html': 'x' });
  b.ask('remove', 'cafe');
  assert.equal(b.pages.make('cafe').status, 201);
  assert.deepEqual(json(await b.send('GET', '/cafe/.files')), []);
  assert.deepEqual(b.ask('removed'), []);
  assert.deepEqual(b.versions('cafe'), [FIRST]);
});

// ---- Around the edges ----

test('part files left from before are cleared, and only those', async () => {
  const b = pagesBox();
  b.page('cafe', { 'index.html': 'x', 'photos/.part-abc-beans.jpg': 'half', 'photos/beans.jpg': 'JPEG' });
  fs.mkdirSync(path.join(b.root, '.versions/.new-abc/photos'), { recursive: true });
  fs.writeFileSync(path.join(b.root, '.versions/.new-abc/photos/a.jpg'), 'x');
  fs.writeFileSync(path.join(b.root, '.keys.json.0a1b'), '{}');
  versionsOf(b, 'cafe', { '2026-12-20-09-30-00': { 'index.html': 'old', '.part-abc-x': 'half' } });
  b.pages.clearLeftovers();
  assert.deepEqual(b.all(), ['pages/.versions/cafe/2026-12-20-09-30-00/index.html', 'pages/cafe/index.html', 'pages/cafe/photos/beans.jpg']);
  assert.ok(!fs.existsSync(path.join(b.root, '.versions/.new-abc')));
});

test('a save the box fails to write is logged, not blamed on the sender', async () => {
  const b = pagesBox();
  b.page('cafe');
  b.rename = () => { throw Object.assign(new Error('EIO: i/o error'), { code: 'EIO' }); };
  const r = await b.send('PUT', '/cafe/a.txt', { body: Buffer.from('x') });
  assert.equal(r.status, 500);
  assert.ok(b.logs.some((l) => l.includes("couldn't save a.txt: EIO")), b.logs.join('\n'));
});

test('removing the last file of a folder while a save goes into it', async () => {
  const b = pagesBox();
  b.page('cafe', { 'photos/old.jpg': 'OLD' });
  const stream = new Readable({ read() {} });
  const save = b.send('PUT', '/cafe/photos/new.jpg', { body: stream, length: 3 });
  // At once, before the save's part file is open.
  assert.equal((await b.send('DELETE', '/cafe/photos/old.jpg')).status, 200);
  stream.push(Buffer.from('NEW'));
  stream.push(null);
  assert.equal((await save).status, 200);
  assert.equal(b.file('cafe/photos/new.jpg'), 'NEW');
});

test("a file can't be saved under another file", async () => {
  const b = pagesBox();
  b.page('cafe', { 'a.txt': 'x' });
  const r = await b.send('PUT', '/cafe/a.txt/b.txt', { body: Buffer.from('x') });
  assert.equal(r.status, 400);
  assert.equal(b.file('cafe/a.txt'), 'x');
});

(async () => {
  for (const [name, fn] of tests) {
    try { await fn(); passed++; } catch (e) { console.error('FAIL: ' + name + '\n  ' + (e.stack || e.message).split('\n').slice(0, 3).join('\n  ')); process.exitCode = 1; }
  }
  console.log(passed + ' passed' + (process.exitCode ? ', some FAILED' : ''));
})();
