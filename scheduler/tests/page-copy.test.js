// Tests for copying a hosted page to a folder and back
// (scheduler/page-copy.js), run with Node:
//   node scheduler/tests/page-copy.test.js
// They run the command itself against a real pages server on this computer.
'use strict';
const assert = require('assert');
const { execFile } = require('child_process');
const fs = require('fs');
const path = require('path');
const { withBox } = require('./hosted_page.js');

const COMMAND = path.join(__dirname, '..', 'page-copy.js');

let passed = 0;
const tests = [];
function test(name, fn) { tests.push([name, fn]); }

// Runs page-copy.js in `cwd`; `key` is TVBOX_PAGE_KEY (left out: not set).
function run(cwd, args, key) {
  const env = Object.assign({}, process.env);
  delete env.TVBOX_PAGE_KEY;
  if (key !== undefined) env.TVBOX_PAGE_KEY = key;
  return new Promise((done) => {
    execFile(process.execPath, [COMMAND, ...args], { cwd, env }, (e, stdout, stderr) =>
      done({ code: e ? e.code : 0, said: (stdout + stderr).trim() }));
  });
}
// A folder holding these files ({ path: text or bytes }).
function folder(dir, files) {
  for (const [file, body] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), body);
  }
}
const filesUnder = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
  e.isDirectory() ? filesUnder(path.join(dir, e.name)) : [e.name]);
const BYTES = Buffer.from([0xff, 0xd8, 0, 1, 2, 0xff, 0xd9]); // not text
const PAGE = { 'index.html': 'the sign', 'beans.json': '{"regular":{"notes":"berry · citrus"}}', 'photos/regular-2026-12-07.jpg': BYTES };

test('copying a page takes every file', async () => {
  await withBox(async (box) => {
    const { address } = await box.page('mochi-cafe', PAGE);
    assert.deepEqual(await run(box.home, ['save', address, 'backup']), { code: 0, said: 'Copied 3 files from mochi-cafe to backup.' });
    const at = path.join(box.home, 'backup');
    assert.deepEqual(fs.readdirSync(at).sort(), ['beans.json', 'index.html', 'photos']);
    for (const [file, body] of Object.entries(PAGE)) assert.ok(fs.readFileSync(path.join(at, file)).equals(Buffer.from(body)), file);
    assert.deepEqual(fs.readdirSync(box.home).filter((f) => f.includes('part')), [], 'nothing half-made left');
  });
});

test("copying a page that isn't there says so", async () => {
  await withBox(async (box) => {
    assert.deepEqual(await run(box.home, ['save', box.pagesAt + 'harbor/', 'backup']), { code: 1, said: "There's no page harbor on that box." });
    assert.equal(fs.existsSync(path.join(box.home, 'backup')), false);
  });
});

test('copying into a folder that exists is refused', async () => {
  await withBox(async (box) => {
    const { address } = await box.page('mochi-cafe', PAGE);
    folder(path.join(box.home, 'backup'), { 'old.txt': 'an older backup' });
    assert.deepEqual(await run(box.home, ['save', address, 'backup']), { code: 1, said: 'backup already exists: give a new folder.' });
    assert.deepEqual(fs.readdirSync(path.join(box.home, 'backup')), ['old.txt']);
  });
});

test("a copy that can't reach the box says so", async () => {
  let address;
  await withBox(async (box) => { address = box.pagesAt + 'mochi-cafe/'; });
  const home = fs.mkdtempSync(path.join(require('os').tmpdir(), 'tvbox-copy-'));
  try {
    assert.deepEqual(await run(home, ['save', address, 'backup']), { code: 1, said: "Couldn't reach " + address + '.' });
    assert.deepEqual(fs.readdirSync(home), []);
  } finally { fs.rmSync(home, { recursive: true, force: true }); }
});

// A stand-in box: `answer(request, response)` for each request.
async function withStandIn(answer, use) {
  const server = require('http').createServer(answer);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const home = fs.mkdtempSync(path.join(require('os').tmpdir(), 'tvbox-copy-'));
  try { await use(home, 'http://127.0.0.1:' + server.address().port + '/mochi-cafe/'); } finally {
    server.close();
    fs.rmSync(home, { recursive: true, force: true });
  }
}
const listing = (paths) => JSON.stringify(paths.map((p) => ({ path: p, bytes: 1 })));

test('a copy that stops partway leaves nothing', async () => {
  for (const [stop, said] of [
    [(r) => { r.statusCode = 500; r.end('{}'); }, () => "Couldn't copy b.txt: the box answered 500."],
    [(r) => { r.writeHead(200, { 'Content-Length': 100 }); r.write('half'); setTimeout(() => r.destroy(), 50); }, (address) => "Couldn't reach " + address + '.'],
  ]) {
    let there = null; // the folder, seen while the copy is still going
    let at;
    await withStandIn((q, r) => {
      if (q.url.endsWith('/b.txt')) there = fs.existsSync(path.join(at, 'backup'));
      if (q.url.endsWith('/.files')) r.end(listing(['a.txt', 'b.txt']));
      else if (q.url.endsWith('/a.txt')) r.end('a');
      else stop(r);
    }, async (home, address) => {
      at = home;
      assert.deepEqual(await run(home, ['save', address, 'backup']), { code: 1, said: said(address) });
      assert.equal(there, false, 'no folder until every file has arrived');
      assert.deepEqual(fs.readdirSync(home), []);
    });
  }
});

test('a file listed outside the page is never written', async () => {
  for (const bad of ['../out.txt', '/out.txt', 'a//b', 'a\\b']) {
    await withStandIn((q, r) => r.end(q.url.endsWith('/.files') ? listing(['a.txt', bad]) : 'x'), async (home, address) => {
      fs.mkdirSync(path.join(home, 'in'));
      assert.equal((await run(path.join(home, 'in'), ['save', address, 'backup'])).code, 1, bad);
      assert.deepEqual(filesUnder(home), [], bad);
    });
  }
});

test('putting a folder on a page saves every file', async () => {
  await withBox(async (box) => {
    const { address, key } = await box.page('mochi-cafe', { 'beans.json': 'the owner’s' });
    const files = { 'index.html': 'the sign', 'cafe.json': '{"top":"MOCHI"}', 'photos/mochi-ride.gif': BYTES };
    folder(path.join(box.home, 'sign'), files);
    assert.deepEqual(await run(box.home, ['put', 'sign', address], key), { code: 0, said: 'Put 3 files on mochi-cafe.' });
    for (const [file, body] of Object.entries(files)) assert.ok(Buffer.from(body).equals(box.file('mochi-cafe/' + file)), file);
    assert.equal(String(box.file('mochi-cafe/beans.json')), 'the owner’s', 'a file not in the folder is left');
  });
});

test('files starting with a dot are left out', async () => {
  await withBox(async (box) => {
    const { address, key } = await box.page('mochi-cafe');
    folder(path.join(box.home, 'sign'), { 'index.html': 'the sign', '.DS_Store': 'x', '.git/config': 'x', 'photos/.DS_Store': 'x' });
    assert.equal((await run(box.home, ['put', 'sign', address], key)).code, 0);
    assert.deepEqual(await box.files('mochi-cafe'), ['index.html']);
  });
});

test('putting with a wrong key changes nothing', async () => {
  await withBox(async (box) => {
    const { address } = await box.page('mochi-cafe', { 'index.html': 'old' });
    folder(path.join(box.home, 'sign'), { 'index.html': 'new', 'more.txt': 'x' });
    assert.deepEqual(await run(box.home, ['put', 'sign', address], 'not-the-key'), { code: 1, said: "That key can't change the page mochi-cafe." });
    assert.equal(String(box.file('mochi-cafe/index.html')), 'old');
    assert.deepEqual(await box.files('mochi-cafe'), ['index.html']);
  });
});

test('a file the box refuses stops the put and is named', async () => {
  await withBox(async (box) => {
    const { address, key } = await box.page('mochi-cafe');
    folder(path.join(box.home, 'sign'), { 'a.txt': 'a', 'b c.txt': 'b', 'index.html': 'last' });
    assert.deepEqual(await run(box.home, ['put', 'sign', address], key),
      { code: 1, said: "Couldn't put b c.txt: Bad file name. The 1 file before it went on the page." });
    assert.deepEqual(await box.files('mochi-cafe'), ['a.txt']);
    assert.deepEqual(await run(box.home, ['put', 'sign', box.pagesAt + 'harbor/'], key), { code: 1, said: "There's no page harbor on that box." });
  });
});

test('putting with no key is refused before sending anything', async () => {
  let asked = 0;
  const server = require('http').createServer((q, r) => { asked++; r.end(); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const home = fs.mkdtempSync(path.join(require('os').tmpdir(), 'tvbox-copy-'));
  try {
    folder(path.join(home, 'sign'), { 'index.html': 'new' });
    const address = 'http://127.0.0.1:' + server.address().port + '/mochi-cafe/';
    assert.deepEqual(await run(home, ['put', 'sign', address]), { code: 2, said: "Put the page's key in TVBOX_PAGE_KEY first." });
    assert.equal(asked, 0);
  } finally {
    server.close();
    fs.rmSync(home, { recursive: true, force: true });
  }
});

(async () => {
  for (const [name, fn] of tests) {
    try { await fn(); passed++; } catch (e) { console.error('FAIL: ' + name + '\n  ' + (e.stack || e.message).split('\n').slice(0, 4).join('\n  ')); process.exitCode = 1; }
  }
  console.log(passed + ' passed' + (process.exitCode ? ', some FAILED' : ''));
})();
