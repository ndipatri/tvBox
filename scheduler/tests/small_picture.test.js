// Tests for the small pictures of uploads (scheduler/small_picture.js), run
// with Node:
//   node scheduler/tests/small_picture.test.js
// A script stands in for mpv; the rehearsal (e2e/) uses the real one.
'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { withBox } = require('./hosted_page.js');

let passed = 0;
const tests = [];
function test(name, fn) { tests.push([name, fn]); }

// Small pictures made by a shell script, given mpv's arguments, with $out the
// folder the picture is to go to and $file the upload. `use({ make, dir, log() })`.
async function withScript(script, use, more = {}) {
  const { createSmallPictures } = require('../small_picture.js');
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'tvbox-small-'));
  const dir = path.join(home, 'made');
  fs.mkdirSync(dir);
  const command = path.join(home, 'mpv');
  const log = path.join(home, 'log');
  fs.writeFileSync(command, '#!/bin/bash\nfor a in "$@"; do case "$a" in --vo-image-outdir=*) out="${a#*=}";; esac; file="$a"; done\nlog=' + log + '\n' + script + '\n', { mode: 0o755 });
  try {
    await use({ dir, make: createSmallPictures(Object.assign({ dir, command }, more)), log: () => fs.readFileSync(log, 'utf8') });
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
}

const uploads = { files: { 'photos/00001-beach.jpg': 'x', 'photos/00002-bad.jpg': 'x', 'filters.json': '{"filters":[]}' } };
const asked = async (box, name) => {
  const r = await fetch(box.site + '/api/uploads/picture?name=' + encodeURIComponent(name));
  return { status: r.status, type: r.headers.get('content-type'), body: Buffer.from(await r.arrayBuffer()).toString() };
};

test('the website gives a small picture of an upload', () => withBox(async (box) => {
  assert.deepEqual(await asked(box, '00001-beach.jpg'), { status: 200, type: 'image/jpeg', body: 'small 00001-beach.jpg' });
  for (const name of ['00009-gone.jpg', '../filters.json', '']) {
    const r = await asked(box, name);
    assert.deepEqual([r.status, JSON.parse(r.body).error], [404, 'No upload named ' + name + '.']);
  }
}, Object.assign({ smallPicture: async (file) => Buffer.from('small ' + path.basename(file)) }, uploads)));

test('an upload that can\'t be shown small says so', async () => {
  const log = [];
  await withBox(async (box) => {
    const r = await asked(box, '00002-bad.jpg');
    assert.deepEqual([r.status, JSON.parse(r.body).error], [500, "The box couldn't make a small picture of 00002-bad.jpg."]);
    assert.ok(log.some((l) => /^WARNING: .*00002-bad\.jpg.*not a picture$/.test(l)), log.join('\n'));
  }, Object.assign({ log: (m) => log.push(m), smallPicture: async () => { throw new Error('not a picture'); } }, uploads));
});

test('small pictures are made one at a time and not kept', () => withScript(
  'echo "start $file" >> $log; sleep 0.1; echo "end" >> $log; [ $file = /b.mp4 ] && exit 2; echo "$*" > $out/00000001.jpg',
  async ({ make, dir, log }) => {
    const [a, b, c] = await Promise.allSettled([make('/a.JPG'), make('/b.mp4'), make('/c.MOV')]);
    assert.equal(log(), 'start /a.JPG\nend\nstart /b.mp4\nend\nstart /c.MOV\nend\n');
    assert.equal(b.status, 'rejected');
    // Only a video starts partway in.
    assert.ok(!/--start/.test(String(a.value)), String(a.value));
    assert.match(String(c.value), /--start=10% .*-- \/c\.MOV\n$/);
    assert.deepEqual(fs.readdirSync(dir), []);
  }));

test('a small picture that takes too long is given up', () => withScript('sleep 30', async ({ make, dir }) => {
  const from = Date.now();
  await assert.rejects(make('/a.jpg'), /took over 0\.3 seconds/);
  assert.ok(Date.now() - from < 5000);
  assert.deepEqual(fs.readdirSync(dir), []);
}, { timeout: 300 }));

(async () => {
  for (const [name, fn] of tests) {
    try { await fn(); passed++; } catch (e) { console.error('FAIL: ' + name + '\n  ' + (e.stack || e.message).split('\n').slice(0, 4).join('\n  ')); process.exitCode = 1; }
  }
  console.log(passed + ' passed' + (process.exitCode ? ', some FAILED' : ''));
})();
