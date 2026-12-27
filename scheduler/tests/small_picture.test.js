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
// folder the picture is to go to and $file the upload. `use({ make, file(name, bytes), dir, log() })`.
async function withScript(script, use, more = {}) {
  const { createSmallPictures } = require('../small_picture.js');
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'tvbox-small-'));
  const dir = path.join(home, 'made');
  fs.mkdirSync(dir);
  const command = path.join(home, 'mpv');
  const log = path.join(home, 'log');
  fs.writeFileSync(command, '#!/bin/bash\nfor a in "$@"; do case "$a" in --vo-image-outdir=*) out="${a#*=}";; esac; file="$a"; done\nlog=' + log + '\n' + script + '\n', { mode: 0o755 });
  try {
    const file = (name, bytes = Buffer.from([0xff, 0xd8, 0xff])) => { fs.writeFileSync(path.join(home, name), bytes); return path.join(home, name); };
    await use({ dir, file, make: createSmallPictures(Object.assign({ dir, command }, more)), log: () => fs.readFileSync(log, 'utf8') });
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

test('an upload removed while its small picture waits is not found', async () => {
  let remove;
  await withBox(async (box) => {
    remove = () => fetch(box.site + '/api/uploads/remove', { method: 'POST', body: '{"name":"00001-beach.jpg"}' });
    const r = await asked(box, '00001-beach.jpg');
    assert.deepEqual([r.status, JSON.parse(r.body).error], [404, 'No upload named 00001-beach.jpg.']);
  }, Object.assign({ smallPicture: async () => { await remove(); throw new Error('no such file'); } }, uploads));
});

test('too many small pictures asked for at once are refused', async () => {
  await withScript('sleep 0.2; echo x > $out/1.jpg', async ({ make, file }) => {
    const all = await Promise.allSettled([1, 2, 3, 4].map(() => make(file('a.jpg'))));
    assert.deepEqual(all.map((r) => r.status), ['fulfilled', 'fulfilled', 'rejected', 'rejected']);
    assert.ok(all[3].reason.busy);
    await make(file('a.jpg')); // room again
  }, { most: 2 });
  // One that has waited too long is dropped without being made.
  await withScript('echo made >> $log; sleep 0.3; echo x > $out/1.jpg', async ({ make, file, log }) => {
    const all = await Promise.allSettled([1, 2, 3].map(() => make(file('a.jpg'))));
    assert.deepEqual(all.map((r) => r.status), ['fulfilled', 'rejected', 'rejected']);
    assert.ok(all[1].reason.busy);
    assert.equal(log(), 'made\n');
  }, { wait: 100 });
  await withBox(async (box) => {
    const r = await asked(box, '00001-beach.jpg');
    assert.deepEqual([r.status, JSON.parse(r.body).error], [503, 'The box is busy with other small pictures. Try again in a minute.']);
  }, Object.assign({ smallPicture: async () => { throw Object.assign(new Error('busy'), { busy: true }); } }, uploads));
});

test('a small picture says why it could not be made', async () => {
  // mpv says why on its standard output.
  await withScript('echo "[ffmpeg/video] mjpeg: No JPEG data found in image"; exit 2', async ({ make, file }) => {
    await assert.rejects(make(file('a.jpg')), /No JPEG data found/);
  });
  await withScript('exit 2', async ({ make, file }) => {
    await assert.rejects(make(file('a.jpg')), /mpv couldn't read it/);
  });
});

test('a list of files named as a photo is not opened', () => withScript('echo x > $out/1.jpg', async ({ make, file }) => {
  for (const list of ['#EXTM3U\n/etc/secret.png\n', '\ufeff#EXTM3U\n/x.png', 'ffconcat version 1.0\n', Buffer.from('\ufeff#EXTM3U\n', 'utf16le')]) {
    await assert.rejects(make(file('list.jpg', list)), /isn't a photo or a video/);
  }
  for (const start of [[0xff, 0xd8, 0xff, 0xe1, 0, 24, 69, 120], [0x89, 80, 78, 71, 13, 10, 26, 10], [0, 0, 0, 0x20, 0x66, 0x74, 0x79, 0x70]]) {
    assert.equal(String(await make(file('a.jpg', Buffer.from(start)))), 'x\n');
  }
}));

test('small pictures are made one at a time and not kept', () => withScript(
  'n=$(basename $file); echo "start $n" >> $log; sleep 0.1; echo "end" >> $log; [ $n = b.mp4 ] && exit 2; echo "$*" > $out/00000001.jpg',
  async ({ make, file, dir, log }) => {
    const [a, b, c] = await Promise.allSettled([make(file('a.JPG')), make(file('b.mp4')), make(file('c.MOV'))]);
    assert.equal(log(), 'start a.JPG\nend\nstart b.mp4\nend\nstart c.MOV\nend\n');
    assert.equal(b.status, 'rejected');
    // Only a video starts partway in.
    assert.ok(!/--start/.test(String(a.value)), String(a.value));
    assert.match(String(c.value), /--start=10% .*-- .*\/c\.MOV\n$/);
    assert.deepEqual(fs.readdirSync(dir), []);
  }));

test('a picture for a page is made smaller, never bigger', () => withScript('printf "%s\n" "$@" > $log; printf x > $out/1.jpg', async ({ make, file, log }) => {
  await make(file('a.jpg'));
  assert.match(log(), /scale='min\(iw,1600\)':'min\(ih,1600\)':force_original_aspect_ratio=decrease\]/);
}, { size: 1600, shrinkOnly: true }));

test('a small picture that takes too long is given up', () => withScript('sleep 30', async ({ make, file, dir }) => {
  const from = Date.now();
  await assert.rejects(make(file('a.jpg')), /took over 0\.3 seconds/);
  assert.ok(Date.now() - from < 5000);
  assert.deepEqual(fs.readdirSync(dir), []);
}, { timeout: 300 }));

(async () => {
  for (const [name, fn] of tests) {
    try { await fn(); passed++; } catch (e) { console.error('FAIL: ' + name + '\n  ' + (e.stack || e.message).split('\n').slice(0, 4).join('\n  ')); process.exitCode = 1; }
  }
  console.log(passed + ' passed' + (process.exitCode ? ', some FAILED' : ''));
})();
