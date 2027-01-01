// A video made for a page mustn't hold up the TV (scheduler/page_video.js).
// Run with Node, by itself, as it measures who gets the computer's time:
//   node scheduler/tests/tv_time.test.js
// On Linux with ffmpeg only. It keeps to four processors, as the box has, and
// fails when an ordinary ffmpeg does no harm there: then it has shown nothing.
'use strict';
const assert = require('assert');
const { spawn, spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createPageVideos } = require('../page_video.js');

const SECONDS = 3;
const CORES = 4;
const FEW = 10; // of 360 pictures
const STAND_IN = path.join(__dirname, 'tv_stand_in.js');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const has = (command) => spawnSync('sh', ['-c', 'command -v ' + command]).status === 0;
if (process.platform !== 'linux' || !has('ffmpeg') || !has('taskset')) {
  console.log('0 passed (not tried here: no Linux, or no ffmpeg)');
  process.exit();
}
const allowed = () => /^Cpus_allowed_list:\s*(\S+)/m.exec(fs.readFileSync('/proc/self/status', 'utf8'))[1]
  .split(',').flatMap((part) => { const [a, b = a] = part.split('-').map(Number); return Array.from({ length: b - a + 1 }, (_, i) => a + i); });
const cores = allowed().slice(0, CORES);
if (allowed().length > CORES) {
  process.exit(spawnSync('taskset', ['-c', cores.join(','), process.execPath, __filename], { stdio: 'inherit' }).status);
}

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tv-time-'));
const phone = path.join(dir, 'phone.mp4');
// A minute of 4K, which neither gets done with here.
const second = path.join(dir, 'second.mp4');
const film = (...args) => { const r = spawnSync('ffmpeg', ['-v', 'error', ...args]); assert.equal(r.status, 0, String(r.stderr)); };
film('-f', 'lavfi', '-i', 'testsrc2=s=3840x2160:r=30:d=3', '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', second);
film('-stream_loop', '19', '-i', second, '-c', 'copy', phone);

const statOf = (pid) => { try { return /\((.*)\) (.*)/s.exec(fs.readFileSync('/proc/' + pid + '/stat', 'utf8')); } catch (e) { return null; } };
// The processor's time a program has had.
function timeOf(pid) {
  const f = statOf(pid)[2].split(' ');
  return Number(f[11]) + Number(f[12]);
}
// The one ffmpeg at work: one just stopped can still be listed for a moment.
function theFfmpeg() {
  const all = fs.readdirSync('/proc').filter((n) => /^\d+$/.test(n)).filter((n) => { const st = statOf(n); return st && st[1] === 'ffmpeg' && !/^[ZX]/.test(st[2]); });
  assert.equal(all.length, 1, 'one ffmpeg is at work');
  return Number(all[0]);
}

// What goes on beside the TV: each starts it, and gives a function that stops it.
const nothing = async () => () => {};
async function theBoxs() {
  const work = fs.mkdtempSync(path.join(dir, 'work-'));
  const stop = new AbortController();
  const videos = createPageVideos({ pages: { makeRoom: () => true }, keepFreeBytes: 0, signal: stop.signal });
  const done = videos.make(phone, await videos.look(phone), work, { name: 'harbor' }).catch((e) => e);
  return async () => { stop.abort(); assert.match((await done).message, /couldn't read/, 'it was still at work'); };
}
// As anyone would start it.
async function ordinary() {
  const child = spawn('ffmpeg', ['-v', 'error', '-nostdin', '-y', '-i', phone, '-vf', 'scale=1920:1080', '-c:v', 'libx264', '-preset', 'veryfast', path.join(dir, 'plain.mp4')], { stdio: 'ignore' });
  const gone = new Promise((r) => child.on('exit', r));
  return async () => { assert.equal(child.exitCode, null, 'it was still at work'); child.kill('SIGKILL'); await gone; };
}

// How many pictures the TV missed.
async function missed(beside) {
  const stop = await beside();
  await sleep(700); // it is at work
  const tv = spawn(process.execPath, [STAND_IN, 'draw', String(SECONDS)], { stdio: ['ignore', 'pipe', 'inherit'] });
  let said = '';
  tv.stdout.on('data', (d) => { said += d; });
  await new Promise((r) => tv.on('close', r));
  await stop();
  return JSON.parse(said).missed;
}
// How much of the computer's time it takes from a TV that wants all of it, in percent.
async function taken(beside) {
  const stop = await beside();
  await sleep(700);
  const ffmpeg = theFfmpeg();
  assert.ok(timeOf(ffmpeg) > 20, 'it is at work');
  const busy = cores.map((core) => spawn('taskset', ['-c', String(core), process.execPath, STAND_IN, 'busy'], { stdio: 'ignore' }));
  try {
    await sleep(700);
    const times = () => [timeOf(ffmpeg), busy.reduce((n, b) => n + timeOf(b.pid), 0)];
    const before = times();
    await sleep(2000);
    const [its, theirs] = times().map((t, i) => t - before[i]);
    return Math.round(1000 * its / (its + theirs)) / 10;
  } finally {
    for (const b of busy) b.kill('SIGKILL');
    await stop();
  }
}

const tests = [];
function test(name, fn) { tests.push([name, fn]); }

test('a video being made leaves the TV its time', async () => {
  const [alone, harmed, boxs] = [await missed(nothing), await missed(ordinary), await missed(theBoxs)];
  const shown = 'pictures missed: ' + JSON.stringify({ alone, 'beside an ordinary ffmpeg': harmed, "beside the box's own": boxs });
  if (process.env.TIMES) console.log(shown);
  assert.ok(harmed > alone + 2 * FEW, 'an ordinary ffmpeg did no harm here, so this shows nothing: ' + shown);
  assert.ok(boxs <= alone + FEW, shown);
});

test('a video being made takes nothing from a TV that wants it all', async () => {
  const [harmed, boxs] = [await taken(ordinary), await taken(theBoxs)];
  const shown = 'of the time, in percent: ' + JSON.stringify({ 'an ordinary ffmpeg': harmed, "the box's own": boxs });
  if (process.env.TIMES) console.log(shown);
  assert.ok(harmed > 20, 'an ordinary ffmpeg did no harm here, so this shows nothing: ' + shown);
  assert.ok(boxs < 3, shown);
});

test('a video is made only on half of the processors, when nothing else wants them', async () => {
  const stop = await theBoxs();
  await sleep(700);
  const ffmpeg = theFfmpeg();
  const threads = fs.readdirSync('/proc/' + ffmpeg + '/task').map((n) => ffmpeg + '/task/' + n);
  const kinds = threads.map((t) => [
    statOf(t)[2].split(' ')[38], // 5 is SCHED_IDLE
    /^Cpus_allowed_list:\s*(\S+)/m.exec(fs.readFileSync('/proc/' + t + '/status', 'utf8'))[1],
  ].join(' on '));
  const disk = String(spawnSync('ionice', ['-p', String(ffmpeg)]).stdout).trim();
  await stop();
  assert.ok(threads.length > 2, threads.length + ' threads');
  assert.deepEqual([...new Set(kinds)], ['5 on ' + cores[2] + (cores[3] === cores[2] + 1 ? '-' : ',') + cores[3]]);
  assert.equal(disk, 'idle');
});

(async () => {
  let passed = 0;
  for (let round = 0; round < (Number(process.env.TIMES) || 1); round++) {
    for (const [name, fn] of tests) {
      try { await fn(); passed++; } catch (e) { console.error('FAIL: ' + name + '\n  ' + e.message); process.exitCode = 1; }
    }
  }
  console.log(passed + ' passed' + (process.exitCode ? ', some FAILED' : ''));
  fs.rmSync(dir, { recursive: true, force: true });
  process.exit();
})();
