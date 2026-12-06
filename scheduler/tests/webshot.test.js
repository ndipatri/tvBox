// Tests for taking a picture of a web page (scheduler/webshot.js), run with Node:
//   node scheduler/tests/webshot.test.js
// Chromium is replaced with a fake.
'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { takePicture } = require('../webshot.js');

let passed = 0;
const tests = [];
function test(name, fn) { tests.push([name, fn]); }

test("the box takes a picture of a page at the TV's size", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'webshot-test-')) + '/web';
  const runs = [];
  // A fake Chromium: saves a picture where it is told to.
  const chromium = async (cmd, args, opts) => {
    runs.push({ cmd, args, opts });
    const shot = args.find((a) => a.startsWith('--screenshot=')).slice('--screenshot='.length);
    fs.writeFileSync(shot, 'png');
  };
  const portrait = await takePicture('https://example.com/weather', 1080, 1920, { dir, run: chromium });
  const landscape = await takePicture('https://example.com/weather', 1920, 1080, { dir, run: chromium });
  assert.notEqual(portrait, landscape, 'a new file each time');
  for (const [file, size, run] of [[portrait, '1080,1920', runs[0]], [landscape, '1920,1080', runs[1]]]) {
    assert.equal(path.dirname(file), dir);
    assert.ok(fs.existsSync(file));
    assert.equal(run.cmd, 'chromium');
    assert.equal(run.args[run.args.length - 1], 'https://example.com/weather');
    for (const a of ['--headless', '--hide-scrollbars', '--window-size=' + size, '--screenshot=' + file]) {
      assert.ok(run.args.includes(a), a + ' in ' + run.args.join(' '));
    }
    const profile = run.args.find((a) => a.startsWith('--user-data-dir='));
    assert.ok(profile, 'a fresh profile');
    assert.ok(!fs.existsSync(profile.slice('--user-data-dir='.length)), 'the profile is removed afterwards');
    assert.equal(run.opts.timeout, 60000, 'stopped after 60 seconds');
  }
  assert.notEqual(runs[0].args.find((a) => a.startsWith('--user-data-dir=')), runs[1].args.find((a) => a.startsWith('--user-data-dir=')));
  // Over 60 seconds, a failure, or no picture saved: it fails.
  await assert.rejects(takePicture('https://example.com', 1080, 1920, { dir, run: async () => { throw new Error('timed out after 60 seconds'); } }), /60 seconds/);
  await assert.rejects(takePicture('https://example.com', 1080, 1920, { dir, run: async () => {} }), /no picture/);
});

(async () => {
  for (const [name, fn] of tests) {
    try { await fn(); passed++; } catch (e) { console.error('FAIL: ' + name + '\n  ' + e.message); process.exitCode = 1; }
  }
  console.log(passed + ' passed' + (process.exitCode ? ', some FAILED' : ''));
})();
