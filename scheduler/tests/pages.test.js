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
const { withBox } = require('./hosted_page.js');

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
  b.send = async (method, url, { body, length, host = 'tvbox.local:8090', origin, more } = {}) => {
    const headers = Object.assign({ host }, more);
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

// ---- What a page is about ----

// The `about` a page is listed with, for each of these files called index.html.
function aboutOf(...files) {
  const b = pagesBox();
  files.forEach((text, i) => b.page('page-' + i, text === null ? {} : { 'index.html': text }));
  return Array.from(b.pages.list(), (p) => ('about' in p ? p.about : 'none'));
}

test("a page's description is listed with it", () => {
  assert.deepEqual(aboutOf('<!DOCTYPE html>\n<head>\n<meta name="description" content="Today\'s soups &amp; prices.">'), ["Today's soups & prices."]);
});

test('a description is found however it is written', () => {
  const found = aboutOf(
    '<meta content="Soups > salads" name="description">',
    '<META NAME=description CONTENT=\'Soups > salads\' />',
    '<meta\n  name = "Description"\n  content = "Soups\n  > salads">',
    '<!-- <meta name="description" content="old"> --><meta name="viewport" content="wide"><meta name="description" content="Soups &gt; salads">');
  assert.deepEqual(found, Array(4).fill('Soups > salads'));
  assert.deepEqual(aboutOf(
    '<!-- <meta name="description" content="old"> -->',
    '<!-- never closed <meta name="description" content="old">',
    '<meta name="keywords" content="name=description">',
    '<meta data-name="description" content="old">'), Array(4).fill('none'));
  // Only a tag the browser would see counts, and only a comment it would.
  const real = '<meta name="description" content="Real">';
  const before = ['<script>const a = "<!--";</script>', '<title>a <!-- b</title>', '<meta name="viewport" content="<!--">', '<!-->', '<!-- a --!>',
    '<script>const s = \'<meta name="description" content="fake">\';</script>', '<template><meta name="description" content="fake"></template>',
    '<style>/* <meta name="description" content="fake"> */</style>', '<script>"</title>"; \'<meta name="description" content="fake">\';</script>'];
  assert.deepEqual(aboutOf(...before.map((b) => b + real)), before.map(() => 'Real'));
  assert.deepEqual(aboutOf('<script>never closed ' + real), ['none']);
  assert.deepEqual(aboutOf('<meta name="description" content="Caf&eacute; &mdash; it&rsquo;s &Eacute;t&eacute; &frobnicate;">'), ['Café — it’s Été &frobnicate;']);
  assert.deepEqual(aboutOf('<meta name="description" content="Joe&#8217;s &#x27;caf&#xE9;&#39;&nbsp;&#99999999;">'), ["Joe’s 'café' &#99999999;"]);
});

test('a long description is cut', () => {
  const [about] = aboutOf('<meta name="description" content="Soups\r\n\tof\u0000\u202e the\u2028day ' + '🍲'.repeat(300) + '">');
  assert.equal(about, 'Soups of the day ' + '🍲'.repeat(142) + '…');
  assert.equal(Array.from(about).length, 160);
  assert.deepEqual(aboutOf('<meta name="description" content="A 👨‍👩‍👧 sign, co\u00adoperative&#10;&#8238;too">'), ['A 👨‍👩‍👧 sign, cooperative too']);
  // Beyond the first 16 KB, it isn't looked for.
  const far = (n) => ' '.repeat(n) + '<meta name="description" content="Soups">';
  assert.deepEqual(aboutOf(far(16000), far(17000)), ['Soups', 'none']);
});

test("the log says when the pages can't be listed", () => {
  const b = pagesBox();
  fs.rmSync(b.root, { recursive: true, force: true });
  assert.deepEqual(b.pages.list(), []);
  assert.ok(!b.logs.some((l) => /couldn't list/.test(l)), 'none made yet is no failure');
  fs.mkdirSync(path.dirname(b.root), { recursive: true });
  fs.writeFileSync(b.root, 'a file, not a folder');
  assert.deepEqual(b.pages.list(), []);
  assert.match(b.logs.join('\n'), /WARNING: Pages: couldn't list the pages/);
});

test('a page that says nothing has no description', () => {
  assert.deepEqual(aboutOf(null, '', '<h1>Soups</h1>', '<meta name="description">', '<meta name="description" content=" \n ">'), Array(5).fill('none'));
});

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

test("part of a page's video is served", () => withBox(async (box) => {
  const video = Buffer.from(Array.from({ length: 1000 }, (_, i) => i % 251));
  const { address } = await box.page('harbor', { 'photos/a.mp4': video, 'b.webm': 'x', 'none.json': '' });
  const ask = async (headers, method = 'GET', file = 'photos/a.mp4') => {
    const r = await fetch(address + file, { method, headers });
    return { status: r.status, type: r.headers.get('content-type'), range: r.headers.get('content-range'), length: r.headers.get('content-length'), body: Buffer.from(await r.arrayBuffer()) };
  };
  const part = await ask({ Range: 'bytes=200-299' });
  assert.deepEqual([part.status, part.type, part.range, part.length], [206, 'video/mp4', 'bytes 200-299/1000', '100']);
  assert.ok(part.body.equals(video.subarray(200, 300)));
  const past = await ask({ Range: 'bytes=2000-' });
  assert.deepEqual([past.status, past.range, past.body.length], [416, 'bytes */1000', 0]);
  assert.ok((await ask({ Range: 'bytes=990-' })).body.equals(video.subarray(990)));
  assert.ok((await ask({ Range: 'bytes=-10' })).body.equals(video.subarray(990)));
  // What it can't answer in part is answered whole.
  for (const headers of [{}, { Range: 'bytes=0-1,5-6' }, { Range: 'lines=1-2' }, { Range: 'bytes=0-1', 'If-Range': '"x"' }]) {
    const all = await ask(headers);
    assert.deepEqual([all.status, all.body.equals(video)], [200, true], JSON.stringify(headers));
  }
  const head = await ask({ Range: 'bytes=200-299' }, 'HEAD');
  assert.deepEqual([head.status, head.length, head.body.length], [206, '100', 0]);
  assert.equal((await ask({}, 'GET', 'b.webm')).type, 'video/webm');
  assert.deepEqual([(await ask({}, 'GET', 'none.json')).status, (await ask({ Range: 'bytes=0-' }, 'GET', 'none.json')).status], [200, 416]);
}));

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

// ---- Saving a whole file ----

const tagOf = async (b, url) => (await b.send('GET', url)).headers.ETag;
const put = (b, url, text, more) => b.send('PUT', url, { body: Buffer.from(text), more });

test('a save is refused when the file changed since it was read', async () => {
  const b = pagesBox();
  b.page('menu', { 'index.html': 'soup' });
  const tag = await tagOf(b, '/menu/');
  assert.match(tag, /^"[^"]+"$/);
  assert.equal(tag, (await b.send('HEAD', '/menu/index.html')).headers.ETag);
  assert.equal((await put(b, '/menu/index.html', 'stew', { 'if-match': tag })).status, 200);
  for (const method of ['PUT', 'DELETE']) {
    const r = await b.send(method, '/menu/index.html', { body: Buffer.from('fish'), more: { 'if-match': tag } });
    assert.deepEqual([r.status, json(r).error], [412, 'index.html changed since you read it. Nothing was done: read it again.']);
  }
  assert.equal(b.file('menu/index.html'), 'stew');
  assert.equal((await put(b, '/menu/gone.html', 'x', { 'if-match': tag })).status, 412);
  // The same words saved again are still somebody's save.
  const now = await tagOf(b, '/menu/');
  assert.notEqual(now, tag);
  assert.equal((await put(b, '/menu/index.html', 'stew', { 'if-match': now })).status, 200);
  assert.equal((await put(b, '/menu/index.html', 'pie', { 'if-match': now })).status, 412);
  assert.equal((await put(b, '/menu/index.html', 'pie', { 'if-match': '"other", ' + (await tagOf(b, '/menu/')) })).status, 200);
});

test('a new file is not saved over one somebody just made', async () => {
  const b = pagesBox();
  b.page('menu');
  assert.equal((await put(b, '/menu/a.html', 'mine', { 'if-none-match': '*' })).status, 200);
  assert.equal((await put(b, '/menu/a.html', 'yours', { 'if-none-match': '*' })).status, 412);
  assert.equal(b.file('menu/a.html'), 'mine');
});

test('a change while a save is arriving is not lost', async () => {
  const b = pagesBox();
  b.page('menu', { 'index.html': 'soup' });
  const tag = await tagOf(b, '/menu/');
  const slow = new Readable({ read() {} });
  const saving = b.send('PUT', '/menu/index.html', { body: slow, length: 4, more: { 'if-match': tag } });
  slow.push('fi');
  assert.equal((await put(b, '/menu/index.html', 'stew')).status, 200);
  slow.push('sh'); slow.push(null);
  assert.equal((await saving).status, 412);
  assert.equal(b.file('menu/index.html'), 'stew');
  assert.deepEqual(fs.readdirSync(path.join(b.root, 'menu')), ['index.html']);
});

// ---- Changing a value ----

const BEANS = { regular: { name: 'Hologram', grind: 11.5 }, decaf: { name: 'Colombian', grind: 6.5 }, tags: ['a'], open: true };
// The page sign with beans.json and any other files.
function beansBox(beans = BEANS, more = {}) {
  const b = pagesBox();
  b.page('sign', Object.assign({ 'beans.json': JSON.stringify(beans) }, more));
  b.now = () => b.file('sign/beans.json');
  b.change = (...changes) => b.ask('change', 'sign', 'beans.json', changes);
  return b;
}
const GRIND = { at: ['decaf', 'grind'], was: 6.5, now: 7 };

test("a value in a page's data is changed", async () => {
  const b = beansBox();
  const r = b.change(GRIND);
  assert.deepEqual([r.status, json(r)], [200, { message: 'Changed decaf.grind to 7 in beans.json.' }]);
  assert.equal(b.now(), JSON.stringify(Object.assign({}, BEANS, { decaf: { name: 'Colombian', grind: 7 } }), null, 2) + '\n');
  assert.equal(JSON.parse(b.kept('sign', b.versions('sign')[0], 'beans.json')).decaf.grind, 6.5);
  assert.deepEqual(fs.readdirSync(path.join(b.root, 'sign')), ['beans.json']);
  assert.deepEqual(b.changed, ['sign']);
  // In a list, and true or false; more than one is said together.
  const two = b.change({ at: ['tags', '0'], was: 'a', now: 'b' }, { at: ['open'], was: true, now: false });
  assert.equal(json(two).message, 'Changed tags.0 to "b" and open to false in beans.json.');
  assert.deepEqual([JSON.parse(b.now()).tags, JSON.parse(b.now()).open], [['b'], false]);
});

test('a value someone else changed is left alone', async () => {
  const b = beansBox(Object.assign({}, BEANS, { decaf: { name: 'Colombian', grind: 8, notes: 'berry' } }));
  const before = b.now();
  const r = b.change({ at: ['decaf', 'notes'], was: 'berry', now: 'plum' }, GRIND);
  assert.equal(r.status, 409);
  assert.equal(json(r).error, 'decaf.grind in beans.json is 8 now, not 6.5. Nothing was changed: read the file again.');
  assert.equal(b.now(), before);
  assert.deepEqual([b.versions('sign'), b.changed], [[], []]);
  // Nothing there yet can also be written null.
  const empty = beansBox({ decaf: { grind: null } });
  assert.equal(empty.change({ at: ['decaf', 'grind'], was: null, now: 7 }).status, 200);
  // Text isn't the number it looks like.
  assert.equal(b.change({ at: ['decaf', 'grind'], was: '8', now: 7 }).status, 409);
});

test("a change can't land on another thing that took its place", async () => {
  const b = beansBox(Object.assign({}, BEANS, { decaf: { name: 'Sumatra', grind: 6.5 } }));
  const before = b.now();
  const r = b.change(GRIND, { at: ['decaf', 'name'], was: 'Colombian' });
  assert.equal(r.status, 409);
  assert.match(json(r).error, /^decaf\.name in beans\.json is "Sumatra" now, not "Colombian"\./);
  assert.equal(b.now(), before);
  // One that is only checked isn't said to have changed.
  assert.equal(json(b.change(GRIND, { at: ['decaf', 'name'], was: 'Sumatra' })).message, 'Changed decaf.grind to 7 in beans.json.');
});

test("a value that wasn't there is added", async () => {
  const b = beansBox();
  const notes = { at: ['decaf', 'notes'], now: 'berry' };
  assert.equal(b.change(notes).status, 200);
  assert.equal(JSON.parse(b.now()).decaf.notes, 'berry');
  const again = b.change(notes);
  assert.equal(again.status, 409);
  assert.match(json(again).error, /^decaf\.notes in beans\.json is "berry" now, not left out\./);
  assert.match(json(b.change({ at: ['decaf', 'roaster'], was: 'X', now: 'Y' })).error, /^decaf\.roaster in beans\.json isn't there now\./);
});

test('a change that makes no sense is refused', async () => {
  const b = beansBox(BEANS, { 'index.html': '<p>hello', 'list.json': '[1]', 'word.json': '"hello"', 'big.json': JSON.stringify({ a: 'x'.repeat(MB) }) });
  const before = b.now();
  const cases = [
    [404, 'gone', 'beans.json', [GRIND]], [404, 'sign', 'gone.json', [GRIND]], [404, '../sign', 'beans.json', [GRIND]],
    [400, 'sign', '../sign/beans.json', [GRIND]], [400, 'sign', 7, [GRIND]], [400, undefined, 'beans.json', [GRIND]],
    [400, 'sign', 'index.html', [GRIND]], [400, 'sign', 'word.json', [GRIND]], [413, 'sign', 'big.json', [{ at: ['b'], now: 1 }]],
    [409, 'sign', 'beans.json', [{ at: ['mocha', 'grind'], now: 1 }]], [409, 'sign', 'beans.json', [{ at: ['decaf', 'name', 'x'], now: 1 }]],
    [409, 'sign', 'list.json', [{ at: ['length'], was: 1, now: 0 }]], [409, 'sign', 'list.json', [{ at: ['5'], now: 0 }]],
    [409, 'sign', 'beans.json', [{ at: ['toString', 'name'], now: 'x' }]],
    [400, 'sign', 'beans.json', [{ at: ['__proto__'], now: 1 }]], [400, 'sign', 'beans.json', [{ at: ['decaf', '__proto__'], now: 1 }]],
    [400, 'sign', 'beans.json', [{ at: ['decaf', 'grind'], was: 6.5, now: [7] }]], [400, 'sign', 'beans.json', [{ at: ['decaf', 'grind'], was: { a: 1 }, now: 7 }]],
    [400, 'sign', 'beans.json', [{ at: ['decaf', 'grind'], was: 6.5 }]], [400, 'sign', 'beans.json', []], [400, 'sign', 'beans.json', 'x'],
    [400, 'sign', 'beans.json', [null]], [400, 'sign', 'beans.json', [GRIND, GRIND]], [400, 'sign', 'beans.json', [{ at: ['decaf', 'grind'], was: 6.5, now: null }]], [400, 'sign', 'beans.json', [{ at: [], now: 1 }]], [400, 'sign', 'beans.json', [{ at: 'decaf', now: 1 }]],
  ];
  for (const [status, name, file, changes] of cases) {
    const r = b.ask('change', name, file, changes);
    assert.equal(r.status, status, JSON.stringify([name, file, changes]) + ' ' + r.body);
    assert.ok(json(r).error);
  }
  assert.equal(b.now(), before);
  assert.equal(b.file('sign/list.json'), '[1]');
  assert.equal({}.name, undefined);
});

test('nothing else in the file is changed', () => {
  // Numbers JSON.parse can't keep, and a file that would grow past the limit.
  const deep = '{"g":1,"a":' + '['.repeat(9000) + ']'.repeat(9000) + '}';
  const files = { 'id.json': '{"g":1,"id":12345678901234567890}', 'inf.json': '{"g":1,"n":1e999}', 'tiny.json': '{"g":1,"n":1e-999}',
    'grows.json': '{"g":1,"a":[' + '1,'.repeat(400000) + '1]}', 'deep.json': deep,
    'fine.json': '{"g":1,"a":0.30000000000000004,"b":-1.50,"c":1e3,"d":"12345678901234567890 \\" 1e999","e":null,"z":0.0}' };
  const b = beansBox(BEANS, files);
  const change = (file) => b.ask('change', 'sign', file, [{ at: ['g'], was: 1, now: 2 }]);
  for (const [file, status] of [['id.json', 400], ['inf.json', 400], ['tiny.json', 400], ['grows.json', 413], ['deep.json', 413]]) {
    const r = change(file);
    assert.equal(r.status, status, file + ' ' + r.body);
    assert.equal(b.file('sign/' + file), files[file]);
  }
  // Saved in an older way of writing letters: é alone is one byte that UTF-8 hasn't.
  const old = Buffer.from('{"g":1,"n":"caf\xe9"}', 'latin1');
  fs.writeFileSync(path.join(b.root, 'sign/old.json'), old);
  assert.equal(change('old.json').status, 400);
  assert.deepEqual(fs.readFileSync(path.join(b.root, 'sign/old.json')), old);
  assert.equal(change('fine.json').status, 200);
  assert.deepEqual(JSON.parse(b.file('sign/fine.json')), Object.assign(JSON.parse(files['fine.json']), { g: 2 }));
});

test("a change the card can't take leaves the file", async () => {
  const b = beansBox();
  const before = b.now();
  b.rename = (from, to) => { if (to.endsWith('beans.json')) throw new Error('no'); fs.renameSync(from, to); };
  assert.equal(b.change(GRIND).status, 500);
  assert.equal(b.now(), before);
  assert.deepEqual(fs.readdirSync(path.join(b.root, 'sign')), ['beans.json']);
  b.rename = fs.renameSync;
  b.free = GB;
  assert.equal(b.change(GRIND).status, 507);
  assert.equal(b.now(), before);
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
  b.page('zoo');
  versionsOf(b, 'zoo', { '2026-12-20-09-30-00': { 'a.jpg': 'x'.repeat(5 * MB) } });
  versionsOf(b, 'cafe', { '2026-12-21-09-30-00': { 'b.jpg': 'x'.repeat(5 * MB) } });
  // What the card has free grows as versions go.
  const held = () => b.all().filter((p) => p.includes('.versions/')).length * 5 * MB;
  b.free = () => 2 * GB + 11 * MB - held();
  const r = await b.send('PUT', '/cafe/beans.jpg', { body: Buffer.alloc(4 * MB) });
  assert.equal(r.status, 200, JSON.stringify(r));
  assert.deepEqual(b.versions('zoo'), []);
  assert.deepEqual(b.versions('cafe'), ['2026-12-21-09-30-00']);
  assert.ok(b.logs.includes('Pages: removed earlier versions to make room, from zoo'), b.logs.join('\n'));
});

test('a removed page is the last to make way', async () => {
  const b = pagesBox();
  b.clock = at(12, 20, 9, 0);
  b.page('bakery', { 'a.jpg': 'x'.repeat(5 * MB) });
  b.ask('remove', 'bakery');
  const dir = path.join(b.root, '.versions/bakery');
  const removedAt = fs.statSync(dir).mtimeMs;
  // A version that shares all it has with its page frees nothing, so it stays.
  b.page('same', { 'b.jpg': 'x'.repeat(5 * MB) });
  versionsOf(b, 'same', { '2026-12-01-09-00-00': {} });
  fs.mkdirSync(path.join(b.root, '.versions/same/2026-12-01-09-00-00'), { recursive: true });
  fs.linkSync(path.join(b.root, 'same/b.jpg'), path.join(b.root, '.versions/same/2026-12-01-09-00-00/b.jpg'));
  b.page('cafe');
  versionsOf(b, 'cafe', { '2026-12-21-09-30-00': { 'b.jpg': 'x'.repeat(5 * MB) } });
  const held = () => b.all().filter((p) => /versions\/(bakery|cafe)/.test(p)).length * 5 * MB;
  b.free = () => 2 * GB + 11 * MB - held();
  assert.equal((await b.send('PUT', '/cafe/beans.jpg', { body: Buffer.alloc(4 * MB) })).status, 200);
  assert.deepEqual(b.versions('cafe'), []);
  assert.deepEqual(b.versions('same'), ['2026-12-01-09-00-00']);
  assert.deepEqual(b.ask('removed').map((p) => p.name), ['bakery']);
  // Only it is left to give: it goes, and what else it has keeps its time.
  versionsOf(b, 'bakery', { '2026-12-01-09-00-00': { 'c.txt': 'x' } });
  fs.utimesSync(dir, removedAt / 1000, removedAt / 1000);
  b.free = () => 2 * GB + (b.versions('bakery').includes('2026-12-01-09-00-00') ? 0 : MB);
  assert.equal(b.ask('makeRoom', 1, 2 * GB), true);
  assert.deepEqual(b.versions('bakery'), ['2026-12-20-09-00-00']);
  assert.equal(fs.statSync(dir).mtimeMs, removedAt, 'its 30 days go on');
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
  assert.equal(b.ask('restore', 'x/../cafe', FIRST).status, 404);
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
  // Nor one whose files can't be listed, which could be taken for empty.
  fs.rmSync(path.join(b.root, '.versions'));
  const real = fs.readdirSync;
  fs.readdirSync = (dir, ...rest) => { if (dir === path.join(b.root, 'cafe')) throw new Error('EMFILE'); return real(dir, ...rest); };
  try { assert.deepEqual([b.ask('remove', 'cafe').status, b.file('cafe/index.html')], [500, 'x']); } finally { fs.readdirSync = real; }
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
  assert.equal(fs.statSync(path.join(b.root, '.versions/cafe')).mtimeMs, b.clock.getTime(), "by the box's clock");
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

// `n` versions a day apart from December 10, each with a.txt.
const daily = (n) => Object.fromEntries(Array.from({ length: n }, (_, i) => ['2026-12-1' + i + '-09-00-00', { 'a.txt': String(i) }]));
const halfMade = (b) => fs.readdirSync(path.join(b.root, '.versions')).filter((n) => n.startsWith('.new-'));

test('changes exactly five minutes apart still make one version', async () => {
  const b = pagesBox();
  b.page('cafe', { 'a.txt': '1' });
  await b.save('/cafe/a.txt', '2', at(12, 22, 11, 1));
  await b.save('/cafe/a.txt', '3', at(12, 22, 11, 6));
  assert.equal(b.versions('cafe').length, 1);
  await b.save('/cafe/a.txt', '4', at(12, 22, 11, 11, 1));
  assert.equal(b.versions('cafe').length, 2);
});

test('a removal and a putting back count as changes', async () => {
  const b = pagesBox();
  b.page('cafe', { 'a.txt': '1', 'b.txt': '2' });
  await b.send('DELETE', '/cafe/a.txt');
  later(b, 60 * 1000);
  await b.save('/cafe/b.txt', '3');
  assert.equal(b.versions('cafe').length, 1);
  later(b, 3600 * 1000);
  b.ask('restore', 'cafe', FIRST);
  later(b, 60 * 1000);
  await b.save('/cafe/b.txt', '4');
  assert.equal(b.versions('cafe').length, 2, 'the first, and the page before it was put back');
});

test('a removed page is offered for exactly 30 days', () => {
  const b = pagesBox();
  b.page('cafe', { 'a.txt': '1' });
  b.ask('remove', 'cafe');
  assert.deepEqual(b.changed, ['cafe'], 'the box hears of the removal');
  later(b, 30 * 24 * 3600 * 1000);
  assert.equal(b.ask('removed').length, 1);
  later(b, 60 * 1000);
  assert.equal(b.ask('removed').length, 0);
});

test('putting back and removing keep to ten versions', () => {
  for (const change of [(b) => b.ask('restore', 'cafe', '2026-12-19-09-00-00'), (b) => b.ask('remove', 'cafe')]) {
    const b = pagesBox();
    b.page('cafe', { 'a.txt': 'now' });
    versionsOf(b, 'cafe', daily(10));
    assert.equal(change(b).status, 200);
    assert.equal(b.versions('cafe').length, 10);
  }
});

test('a version that fails leaves nothing half made', async () => {
  const b = pagesBox();
  b.page('cafe', { 'a.txt': '1' });
  b.rename = (from, to) => { if (to.includes('.versions')) throw new Error('EIO'); fs.renameSync(from, to); };
  await b.save('/cafe/a.txt', '2');
  assert.deepEqual(halfMade(b), []);
  b.rename = fs.renameSync;
  later(b, 3600 * 1000);
  const real = fs.linkSync;
  fs.linkSync = () => { throw new Error('EMLINK'); };
  try { await b.save('/cafe/a.txt', '3'); } finally { fs.linkSync = real; }
  assert.deepEqual(halfMade(b), []);
  assert.equal(b.file('cafe/a.txt'), '3');
});

test('a save that keeps failing makes only one version', async () => {
  const b = pagesBox();
  b.page('cafe', { 'a.txt': '1' });
  b.rename = (from, to) => { if (to.endsWith('a.txt')) throw new Error('EIO'); fs.renameSync(from, to); };
  for (let i = 0; i < 3; i++) assert.equal((await b.send('PUT', '/cafe/a.txt', { body: Buffer.from('2') })).status, 500);
  assert.equal(b.versions('cafe').length, 1);
});

test('a version is put back over an empty page', () => {
  const b = pagesBox();
  b.page('cafe');
  fs.mkdirSync(path.join(b.root, 'cafe/photos'));
  versionsOf(b, 'cafe', daily(1));
  b.rename = () => { throw new Error('EIO'); };
  assert.equal(b.ask('restore', 'cafe', '2026-12-10-09-00-00').status, 500);
  assert.deepEqual(b.pages.list().map((p) => p.name), ['cafe'], 'still there when that fails');
  b.rename = fs.renameSync;
  assert.equal(b.ask('restore', 'cafe', '2026-12-10-09-00-00').status, 200);
  assert.equal(b.file('cafe/a.txt'), '0');
});

test("a version takes no room for what didn't change", async () => {
  const b = pagesBox();
  b.page('cafe', { 'a.txt': '1', 'big.jpg': 'JPEG' });
  await b.save('/cafe/a.txt', '2');
  assert.equal(fs.statSync(path.join(b.root, 'cafe/big.jpg')).nlink, 2);
});

test('a save counts those still arriving', async () => {
  const b = pagesBox(2 * GB + 5 * MB);
  b.page('cafe');
  const stream = new Readable({ read() {} });
  const first = b.send('PUT', '/cafe/a.jpg', { body: stream, length: 4 * MB });
  const second = await b.send('PUT', '/cafe/b.jpg', { body: Buffer.from('x'), length: 4 * MB });
  stream.destroy(new Error('gone'));
  await first;
  assert.equal(second.status, 507);
});

test('how long and deep names can be', () => {
  const b = pagesBox();
  b.page('cafe');
  const taken = (p) => !!b.pages.route('PUT', '/cafe/' + p, { host: 'tvbox', 'content-length': '1' }).receive;
  assert.deepEqual(['1/2/3/4/5/f', '1/2/3/4/5/6/f', 'a'.repeat(200), 'a'.repeat(201)].map(taken), [true, false, true, false]);
  assert.deepEqual(['a'.repeat(40), 'a'.repeat(41), '-a'].map((n) => b.pages.make(n).status), [201, 400, 400]);
});

test("a leftover that can't be cleared never stops the box starting", () => {
  const b = pagesBox();
  b.page('cafe', { '.part-x': '' });
  fs.mkdirSync(path.join(b.root, '.versions/.new-x'), { recursive: true });
  const real = fs.rmSync;
  fs.rmSync = () => { throw new Error('EACCES'); };
  try { b.pages.clearLeftovers(); } finally { fs.rmSync = real; }
  assert.equal(b.logs.filter((l) => l.startsWith("WARNING: Pages: couldn't clear")).length, 2);
});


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

// ---- Reading a page through the website ----

test('the website lists a page\'s files and reads one', () => withBox(async (box) => {
  const soup = '\ufeff{ "soup": "Leek é",\r\n  "price": 6.50 }\n';
  await box.page('menu', { 'index.html': 'hello', 'data/soup.json': soup });
  const read = async (query) => {
    const r = await fetch(box.site + '/api/pages/read?' + query);
    return [r.status, await r.json()];
  };
  assert.deepEqual(await read('name=menu'), [200, { files: [
    { path: 'data/soup.json', bytes: Buffer.byteLength(soup) }, { path: 'index.html', bytes: 5 }] }]);
  assert.deepEqual(await read('name=menu&file=data%2Fsoup.json'), [200, { path: 'data/soup.json', text: soup }]);
}));

test('a file that can\'t be read as text is refused', () => withBox(async (box) => {
  await box.page('menu', {
    'photo.jpg': Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0]), 'nul.txt': 'a\0b',
    'fits.txt': 'x'.repeat(48 * 1024), 'big.txt': 'x'.repeat(48 * 1024 + 1),
  });
  fs.writeFileSync(path.join(box.root, 'filters.json'), '{"filters":[]}');
  const read = async (name, file) => {
    const r = await fetch(box.site + '/api/pages/read?' + new URLSearchParams(file === undefined ? { name } : { name, file }));
    return [r.status, (await r.json()).error];
  };
  assert.deepEqual(await read('menu', 'fits.txt'), [200, undefined]);
  assert.deepEqual(await read('menu', 'big.txt'), [413, 'big.txt is too big to read this way: 49 KB, and at most 48 KB.']);
  for (const file of ['photo.jpg', 'nul.txt']) assert.deepEqual(await read('menu', file), [400, file + " isn't text."]);
  assert.deepEqual(await read('menu', 'gone.json'), [404, "There's no gone.json on menu."]);
  for (const file of ['../filters.json', '../../filters.json', '.files', '', '/etc/passwd']) {
    assert.deepEqual(await read('menu', file), [400, 'Bad file name.'], file);
  }
  for (const name of ['gone', '', '..', '.versions']) assert.deepEqual(await read(name), [404, 'There\'s no page called ' + name + '.'], name);
}));

// ---- Designs, pictures on a page, and a picture of one ----

const DESIGN = path.join(__dirname, '..', '..', 'pages', 'espresso-station');
const designFiles = (dir = DESIGN, rel = '') => fs.readdirSync(dir, { withFileTypes: true })
  .flatMap((e) => (e.isDirectory() ? designFiles(path.join(dir, e.name), rel + e.name + '/') : [rel + e.name]));
async function post(box, at, body) {
  const r = await fetch(box.site + at, { method: 'POST', body: JSON.stringify(body) });
  return { status: r.status, json: await r.json() };
}
const filtersOf = async (box) => (await (await fetch(box.site + '/api/filters')).json()).filters;
const pagesOf = async (box) => (await (await fetch(box.site + '/api/pages')).json()).map((p) => p.name);

test('a page starts from a design', () => withBox(async (box) => {
  const { status, json } = await post(box, '/api/pages', { name: 'harbor', design: 'espresso-station' });
  assert.deepEqual([status, json.name, json.filter], [201, 'harbor', 'Harbor']);
  const files = designFiles();
  assert.equal(files.length, 8);
  assert.deepEqual((await box.files('harbor')).sort(), [...files, 'beans.json', 'cafe.json'].sort());
  for (const f of files) assert.ok(box.file('harbor/' + f).equals(fs.readFileSync(path.join(DESIGN, f))), f);
  const bean = { name: '', roaster: '', notes: '', grind: '', photo: '' };
  assert.deepEqual(JSON.parse(box.file('harbor/beans.json')), { regular: bean, decaf: bean });
  assert.deepEqual(JSON.parse(box.file('harbor/cafe.json')), { top: '', bottom: '', line: '', picture: '', position: '' });
  const [filter] = await filtersOf(box);
  assert.deepEqual([filter.name, filter.off, filter.websites[0].hideAddressCode], ['Harbor', true, true]);
  // A copy: the design's own files are never the page's.
  assert.notEqual(fs.statSync(path.join(box.root, 'pages', 'harbor', 'index.html')).ino, fs.statSync(path.join(DESIGN, 'index.html')).ino);
}));

test('a design the box doesn\'t have is refused', () => withBox(async (box) => {
  assert.deepEqual(await post(box, '/api/pages', { name: 'harbor', design: 'menu-board' }), { status: 400, json: { error: 'The box has no design called menu-board.' } });
  for (const design of ['__proto__', '../espresso-station', 5, null]) assert.equal((await post(box, '/api/pages', { name: 'harbor', design })).status, 400, String(design));
  assert.deepEqual([await pagesOf(box), await filtersOf(box)], [[], []]);
}));

test('a page that can\'t be filled isn\'t left half made', () => withBox(async (box) => {
  const r = await post(box, '/api/pages', { name: 'harbor', design: 'espresso-station' });
  assert.equal(r.status, 507);
  assert.match(r.json.error, /^Not enough room on the box for harbor: /);
  assert.deepEqual([await pagesOf(box), await filtersOf(box)], [[], []]);
  assert.ok(!fs.existsSync(path.join(box.root, 'pages', 'harbor')));
}, { freeBytes: () => 1000 }));

test('a page whose files stop partway leaves nothing', () => {
  const from = path.join(os.tmpdir(), 'tvbox-no-such-file');
  const b = pagesBox();
  const here = path.join(b.home, 'one.html');
  fs.writeFileSync(here, 'one');
  const { statSync } = fs;
  fs.statSync = (f, ...more) => (f === from ? { size: 3 } : statSync(f, ...more)); // it goes after it is measured
  let r;
  try { r = b.pages.make('harbor', [{ path: 'one.html', from: here }, { path: 'two.html', from }]); } finally { fs.statSync = statSync; }
  assert.equal(r.status, 500);
  const left = fs.readdirSync(b.root, { recursive: true }).map(String).filter((f) => /harbor|new-|one/.test(f));
  assert.deepEqual([left, b.changed], [[], []]);
});

test('the box hears of a page made whole', () => {
  const b = pagesBox();
  const here = path.join(b.home, 'one.html');
  fs.writeFileSync(here, 'one');
  assert.equal(b.pages.make('harbor', [{ path: 'index.html', from: here }]).status, 201);
  assert.deepEqual(b.changed, ['harbor']);
});

const BAG = { 'photos/00001-bag.jpg': 'the bag', 'photos/00002-walk.mp4': 'a video' };
const afresh = async (file) => Buffer.from('made afresh from ' + fs.readFileSync(file, 'utf8'));

test('an uploaded photo is put on a page', () => withBox(async (box) => {
  await box.page('harbor', { 'index.html': 'the sign' });
  const r = await post(box, '/api/pages/picture', { name: 'harbor', file: 'photos/decaf-1.jpg', picture: 'photos/00001-bag.jpg' });
  assert.deepEqual(r, { status: 200, json: { message: 'Put photos/decaf-1.jpg on harbor.' } });
  assert.equal(box.file('harbor/photos/decaf-1.jpg').toString(), 'made afresh from the bag');
  assert.equal(fs.readFileSync(path.join(box.root, 'photos', '00001-bag.jpg'), 'utf8'), 'the bag');
}, { files: BAG, pagePicture: afresh }));

test('a picture never replaces a file', () => withBox(async (box) => {
  await box.page('harbor', { 'photos/decaf-1.jpg': 'the old one' });
  const r = await post(box, '/api/pages/picture', { name: 'harbor', file: 'photos/decaf-1.jpg', picture: 'photos/00001-bag.jpg' });
  assert.deepEqual(r, { status: 409, json: { error: "There's already a photos/decaf-1.jpg on harbor. Give the picture a new name." } });
  assert.equal(box.file('harbor/photos/decaf-1.jpg').toString(), 'the old one');
  // Two at the same moment: one gets the name.
  const both = await Promise.all([1, 2].map(() => post(box, '/api/pages/picture', { name: 'harbor', file: 'photos/new.jpg', picture: 'photos/00001-bag.jpg' })));
  assert.deepEqual(both.map((b) => b.status).sort(), [200, 409]);
}, { files: BAG, pagePicture: afresh }));

test('only a picture is put on a page', () => withBox(async (box) => {
  await box.page('harbor', { 'index.html': 'the sign' });
  const good = { name: 'harbor', file: 'photos/a.jpg', picture: 'photos/00001-bag.jpg' };
  for (const [odd, status] of [
    [{ picture: 'photos/00002-walk.mp4' }, 400], [{ picture: 'photos/00009-gone.jpg' }, 404], [{ picture: 'chat-0123456789abcdef' }, 404], [{ picture: '../filters.json' }, 404],
    [{ picture: 5 }, 400], [{ file: 'photos/a.png' }, 400], [{ file: 'index.html' }, 400], [{ file: '../other/a.jpg' }, 400], [{ file: '/a.jpg' }, 400], [{ file: 5 }, 400],
    [{ name: 'gone' }, 404], [{ name: '..' }, 404],
  ]) {
    const r = await post(box, '/api/pages/picture', Object.assign({}, good, odd));
    assert.equal(r.status, status, JSON.stringify(odd) + ' ' + JSON.stringify(r.json));
    assert.ok(r.json.error.length > 5);
  }
  assert.deepEqual(await box.files('harbor'), ['index.html']);
}, { files: BAG, pagePicture: afresh }));

// A camera for pages that saves a file, as Chromium does.
function camera(box, more = {}) {
  const asked = [];
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tvbox-look-'));
  return {
    asked, left: () => fs.readdirSync(dir),
    pageShot: async (url, width, height) => {
      asked.push([url, width, height]);
      const file = path.join(dir, 'page-' + asked.length + '.png');
      fs.writeFileSync(file, 'as Chromium saw it');
      return Object.assign({ file }, typeof more === 'function' ? await more() : more);
    },
  };
}
const look = async (box, name) => {
  const r = await fetch(box.site + '/api/pages/look?name=' + encodeURIComponent(name));
  const body = Buffer.from(await r.arrayBuffer()).toString();
  return { status: r.status, type: r.headers.get('content-type'), body, error: r.status === 200 ? null : JSON.parse(body).error };
};

test('a page is pictured without the TV', () => {
  const cam = camera();
  return withBox(async (box) => {
    await box.page('harbor', { 'index.html': 'the sign' });
    const before = JSON.stringify(await (await fetch(box.site + '/api/status')).json());
    const r = await look(box, 'harbor');
    assert.deepEqual([r.status, r.type, r.body], [200, 'image/jpeg', 'made afresh from as Chromium saw it']);
    const [[url, width, height]] = cam.asked;
    assert.match(url, /^http:\/\/10\.0\.0\.25(:\d+)?\/harbor\/$/);
    assert.deepEqual([width, height], [1080, 1920]);
    assert.deepEqual(cam.left(), []);
    assert.equal(JSON.stringify(await (await fetch(box.site + '/api/status')).json()), before);
    assert.ok(!fs.existsSync(path.join(box.root, 'override.json')));
  }, { files: { status: 'Christmas\n', 'screen.json': '{"orientation":"portrait"}' }, pageShot: cam.pageShot, pagePicture: afresh });
});

test('a page is pictured the way the TV faces', () => {
  const cam = camera();
  return withBox(async (box) => {
    await box.page('harbor', { 'index.html': 'the sign' });
    await look(box, 'harbor');
    assert.deepEqual(cam.asked[0].slice(1), [1920, 1080]);
  }, { files: { 'screen.json': '{"orientation":"landscape"}' }, pageShot: cam.pageShot, pagePicture: afresh });
});

test('only the box\'s own pages are pictured', () => {
  const cam = camera();
  return withBox(async (box) => {
    for (const name of ['https://example.com/', 'gone', '..', '']) {
      const r = await look(box, name);
      assert.deepEqual([r.status, r.error], [404, "There's no page called " + name + '.']);
    }
    assert.deepEqual(cam.asked, []);
  }, { pageShot: cam.pageShot, pagePicture: afresh });
});

test('a page with nothing on it isn\'t pictured', async () => {
  for (const [more, says] of [[{ refused: 'it answered 404 Not Found' }, /answered 404/], [{ incomplete: '/store.js: ERR_TIMED_OUT' }, /store\.js/], [() => { throw new Error('Chromium stopped'); }, /couldn't/]]) {
    const cam = camera(null, more);
    await withBox(async (box) => {
      await box.page('menu');
      const r = await look(box, 'menu');
      assert.equal(r.status, 502);
      assert.match(r.error, says);
      if (typeof more !== 'function') assert.deepEqual(cam.left(), []);
      assert.equal((await look(box, 'menu')).status, 502, 'and the next is taken');
    }, { pageShot: cam.pageShot, pagePicture: afresh });
  }
});

test('a second picture of a page waits its turn', () => {
  let go;
  const waiting = new Promise((r) => { go = r; });
  const cam = camera(null, () => waiting.then(() => ({})));
  return withBox(async (box) => {
    await box.page('harbor', { 'index.html': 'the sign' });
    const first = look(box, 'harbor');
    for (let i = 0; i < 200 && !cam.asked.length; i++) await new Promise((r) => setTimeout(r, 5));
    const second = await look(box, 'harbor');
    assert.deepEqual([second.status, second.error], [503, 'The box is busy with another picture of a page. Try again in a minute.']);
    go();
    assert.equal((await first).status, 200);
    assert.equal((await look(box, 'harbor')).status, 200);
  }, { pageShot: cam.pageShot, pagePicture: afresh });
});

(async () => {
  for (const [name, fn] of tests) {
    try { await fn(); passed++; } catch (e) { console.error('FAIL: ' + name + '\n  ' + (e.stack || e.message).split('\n').slice(0, 3).join('\n  ')); process.exitCode = 1; }
  }
  console.log(passed + ' passed' + (process.exitCode ? ', some FAILED' : ''));
})();
