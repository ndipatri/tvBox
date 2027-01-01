// Tests for the videos of the pages the box hosts (scheduler/page_video.js
// and its routes), run with Node:
//   node scheduler/tests/page_video.test.js
// Those of what is made need Linux with ffmpeg, as in the rehearsal's image;
// for the others a script stands in for it. What making one leaves the TV is
// in tv_time.test.js.
'use strict';
const assert = require('assert');
const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const config = require('../config.js');
const { createPageVideos, coresIn, makeArgs } = require('../page_video.js');
const { withBox } = require('./hosted_page.js');

let passed = 0;
let left = 0;
const tests = [];
function test(name, fn) { tests.push([name, fn]); }
const has = (command) => spawnSync('sh', ['-c', 'command -v ' + command]).status === 0;
const real = process.platform === 'linux' && has('ffmpeg') && has('taskset');
// A test that needs the real ffmpeg.
const filmed = (fn) => (real ? fn : () => { left++; });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'page-video-'));
function ffmpeg(...args) {
  const out = path.join(dir, args.pop());
  if (!fs.existsSync(out)) {
    const r = spawnSync('ffmpeg', ['-v', 'error', '-nostdin', ...args, out]);
    assert.equal(r.status, 0, r.signal ? 'ffmpeg was stopped (' + r.signal + '): too little memory?' : String(r.stderr));
  }
  return out;
}
const test2 = (size, seconds, rate = 30) => ['-f', 'lavfi', '-i', 'testsrc2=s=' + size + ':r=' + rate + ':d=' + seconds];
const X264 = ['-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p'];
const withSound = (seconds = 2) => ffmpeg(...test2('640x360', seconds), '-f', 'lavfi', '-i', 'sine=d=' + seconds, ...X264, '-c:a', 'aac', 'sound-' + seconds + '.mp4');
const PLACE = '+40.1234-075.5678/';
// As a phone saves one filmed on its side: wide pictures, and a note to turn them.
function fromPhone() {
  const wide = ffmpeg(...test2('3840x2160', 1, 60), '-f', 'lavfi', '-i', 'sine=d=1', ...X264, '-c:a', 'aac', 'wide.mov');
  return ffmpeg('-display_rotation', '90', '-i', wide, '-c', 'copy', '-metadata', 'location=' + PLACE, '-metadata', 'com.apple.quicktime.make=Maker-7',
    '-metadata:s:v', 'handler_name=Lens-7', '-metadata', 'creation_time=2026-12-20T10:11:12Z', '-movflags', 'use_metadata_tags', 'phone.mov');
}
function probe(file) {
  const r = spawnSync('ffprobe', ['-v', 'error', '-of', 'json', '-show_format', '-show_streams', file], { encoding: 'utf8' });
  const { streams, format } = JSON.parse(r.stdout);
  return { streams, format, video: streams.find((s) => s.codec_type === 'video'), seconds: Number(format.duration) };
}

// ---------- A box with the page harbor ----------

const post = async (box, at, body) => {
  const r = await fetch(box.site + at, { method: 'POST', body: JSON.stringify(body) });
  return { status: r.status, body: await r.json() };
};
const ask = (box, video, file = 'photos/cafe-1.mp4', name = 'harbor') => post(box, '/api/pages/video', { name, file, video });
const how = async (box, file = 'photos/cafe-1.mp4') => (await fetch(box.site + '/api/pages/video?' + new URLSearchParams({ name: 'harbor', file }))).json();
async function ended(box, file) {
  for (const end = Date.now() + 60000; Date.now() < end; await sleep(50)) {
    const state = await how(box, file);
    if (state.state !== 'making') return state;
  }
  throw new Error('it never ended');
}
// What is under the video folder, for what was left behind.
const everything = (box) => fs.readdirSync(box.root, { recursive: true }).map(String)
  .filter((p) => fs.statSync(path.join(box.root, p)).isFile()).sort();
// Runs use(box) with the files given ({ path in the video folder: a file's path or its text }).
function withHarbor(files, use, extra = {}) {
  return withBox(async (box) => {
    for (const [to, from] of Object.entries(files)) {
      fs.mkdirSync(path.dirname(path.join(box.root, to)), { recursive: true });
      if (path.isAbsolute(from)) fs.copyFileSync(from, path.join(box.root, to));
      else fs.writeFileSync(path.join(box.root, to), from);
    }
    await box.page('harbor', { 'index.html': 'a sign', 'beans.json': '{}' });
    await use(box);
  }, extra);
}
// A script in ffmpeg's place, with $out the file it is to make, and one in
// ffprobe's that says every video is of 2 seconds.
function scripts(script) {
  const at = fs.mkdtempSync(path.join(dir, 'bin-'));
  const write = (name, text) => { fs.writeFileSync(path.join(at, name), '#!/bin/bash\n' + text + '\n', { mode: 0o755 }); return path.join(at, name); };
  return {
    at,
    ffmpeg: write('ffmpeg', 'for a in "$@"; do out="$a"; done\necho x >> ' + at + '/runs\n' + script),
    ffprobe: write('ffprobe', `echo '{"streams":[{"index":0,"codec_type":"video","duration":"2.0","avg_frame_rate":"30/1"}]}'`),
    runs: () => { try { return fs.readFileSync(path.join(at, 'runs'), 'utf8').length / 2; } catch (e) { return 0; } },
  };
}
const SANTA = { 'christmas/santa.mp4': '\0\0\0 not read by the scripts' };
// Goes on once the file `go` is there.
const WAITS = 'echo out_time_us=500000; while [ ! -e "$(dirname "$0")/go" ]; do sleep 0.05; done; echo made > "$out"';

// ---------- What is made ----------

test('a video on the box is put on a page', filmed(() => withHarbor({ 'christmas/santa.mp4': withSound() }, async (box) => {
  const before = fs.readFileSync(path.join(box.root, 'christmas/santa.mp4'));
  assert.equal(probe(path.join(box.root, 'christmas/santa.mp4')).streams.length, 2, 'it has sound');
  assert.equal((await ask(box, 'christmas/santa.mp4')).status, 202);
  assert.deepEqual(await ended(box), { state: 'done' });
  const made = probe(path.join(box.root, 'pages/harbor/photos/cafe-1.mp4'));
  assert.deepEqual(made.streams.map((s) => [s.codec_name, s.width, s.height]), [['h264', 640, 360]], 'no sound');
  assert.ok(Math.abs(made.seconds - 2) < 0.1, String(made.seconds));
  assert.ok(fs.readFileSync(path.join(box.root, 'christmas/santa.mp4')).equals(before));
})));

test("a phone's video is put on a page without its notes", filmed(() => {
  const phone = fromPhone();
  const { video, format } = probe(phone);
  assert.deepEqual([video.width, video.height, Math.abs(video.side_data_list[0].rotation)], [3840, 2160, 90]);
  assert.match(JSON.stringify(format), /40\.1234/);
  return withHarbor({}, async (box) => {
    const before = everything(box);
    const playlists = await (await fetch(box.site + '/api/filters')).text();
    assert.equal((await ask(box, 'chat-1.mov')).status, 202);
    assert.deepEqual(await ended(box), { state: 'done' });
    const file = path.join(box.root, 'pages/harbor/photos/cafe-1.mp4');
    const made = probe(file);
    assert.deepEqual([made.video.width, made.video.height, made.video.avg_frame_rate, made.video.side_data_list], [1080, 1920, '30/1', undefined]);
    const bytes = fs.readFileSync(file, 'latin1');
    for (const note of ['40.12', '75.56', 'Maker-7', 'Lens-7', '2026-12-20']) assert.ok(!bytes.includes(note), note);
    assert.equal(made.format.tags.creation_time, undefined);
    assert.deepEqual(everything(box).filter((p) => !before.includes(p)), ['pages/harbor/photos/cafe-1.mp4']);
    assert.equal(await (await fetch(box.site + '/api/filters')).text(), playlists);
  }, { chatFile: (name) => (name === 'chat-1.mov' ? { file: phone, kind: 'video', called: 'IMG_1.MOV' } : null) });
}));

test('a video is made no bigger than the TV, in its own shape', filmed(async () => {
  for (const [size, rate, sar, want] of [['3840x2160', 30, 1, [1920, 1080, '30/1']], ['720x1280', 24, 1, [720, 1280, '24/1']],
    ['2000x2000', 30, 1, [1080, 1080, '30/1']], ['400x402', 50, 1, [400, 402, '30/1']], ['720x480', 30, '32/27', [852, 480, '30/1']]]) {
    const from = ffmpeg(...test2(size, 0.5, rate), '-vf', 'setsar=' + sar, ...X264, 'shape-' + size + '.mp4');
    const work = fs.mkdtempSync(path.join(dir, 'work-'));
    const videos = createPageVideos({ pages: { makeRoom: () => true }, keepFreeBytes: 0 });
    const { video } = probe(await videos.make(from, await videos.look(from), work, { name: 'harbor' }));
    assert.deepEqual([video.width, video.height, video.avg_frame_rate], want, size);
    assert.ok([undefined, '1:1'].includes(video.sample_aspect_ratio), size);
  }
}));

const HDR = ['-vf', 'format=yuv420p10le,setparams=color_primaries=bt2020:color_trc=arib-std-b67:colorspace=bt2020nc:range=tv',
  '-c:v', 'libx265', '-preset', 'ultrafast', '-x265-params', 'log-level=none', '-tag:v', 'hvc1'];
test("a phone's HDR video gets ordinary colours, and that takes little", filmed(async () => {
  const from = ffmpeg(...test2('3840x2160', 1), ...HDR, 'hdr.mov');
  const work = fs.mkdtempSync(path.join(dir, 'work-'));
  const videos = createPageVideos({ pages: { makeRoom: () => true }, keepFreeBytes: 0 });
  const seen = await videos.look(from);
  assert.equal(seen.hdr, true);
  const { video } = probe(await videos.make(from, seen, work, { name: 'harbor' }));
  assert.deepEqual([video.width, video.height, video.pix_fmt, video.color_transfer, video.color_primaries, video.color_space], [1920, 1080, 'yuv420p', 'bt709', 'bt709', 'bt709']);
  // The processor's time of it, against only reading it.
  const time = (args) => {
    const r = spawnSync('bash', ['-c', 'TIMEFORMAT="%U %S"; time ffmpeg "$@"', 'x', ...args], { encoding: 'utf8' });
    return r.stderr.trim().split('\n').pop().split(' ').reduce((n, t) => n + Number(t), 0);
  };
  const reading = time(['-nostdin', '-v', 'error', '-threads', '2', '-i', from, '-f', 'null', '-']);
  const making = time(makeArgs(from, seen, path.join(work, 'again.mp4')));
  if (process.env.TIMES) console.log('HDR: reading ' + reading + ', making ' + making + ', ' + (making / reading).toFixed(1) + ' times');
  // 3.0 times in ten runs, and 6.6 to 6.9 with the colours changed first.
  assert.ok(making < reading * 4.8, making + ' s, and only reading it ' + reading);
}));

// ---------- What is refused ----------

test('a video that is too long is refused', filmed(() => {
  const long = ffmpeg('-f', 'lavfi', '-i', 'color=s=64x64:r=5:d=130', ...X264, 'long.mp4');
  const just = ffmpeg('-f', 'lavfi', '-i', 'color=s=64x64:r=5:d=120.4', ...X264, 'just.mp4');
  return withHarbor({ 'christmas/long.mp4': long, 'christmas/just.mp4': just }, async (box) => {
    const before = everything(box);
    assert.deepEqual(await ask(box, 'christmas/long.mp4'), { status: 400, body: { error: 'That video is 2:10 long. Use one of 2 minutes at most.' } });
    assert.deepEqual(everything(box), before);
    assert.equal((await ask(box, 'christmas/just.mp4')).status, 202, 'two minutes and a bit is two minutes');
    assert.deepEqual(await ended(box), { state: 'done' });
  });
}));

test('only a video is put on a page as one', filmed(() => {
  const secret = ffmpeg(...test2('64x64', 1), ...X264, 'secret.mp4');
  return withHarbor({
    'photos/00001-beach.jpg': 'x', 'christmas/list.mp4': "ffconcat version 1.0\nfile '" + secret + "'\n",
    'christmas/hls.mp4': '#EXTM3U\n#EXTINF:1,\nfile://' + secret + '\n', 'christmas/junk.mp4': '\0\0\0 junk',
    'christmas/sound.mp4': ffmpeg('-f', 'lavfi', '-i', 'sine=d=1', '-c:a', 'aac', 'only-sound.mp4'),
  }, async (box) => {
    const before = everything(box);
    const not = "That isn't a video the box can read.";
    for (const [video, status, error] of [
      ['photos/00001-beach.jpg', 400, 'That is a photo. Use a video here, and put_picture for a photo.'], ['christmas/list.mp4', 400, not], ['christmas/hls.mp4', 400, not], ['christmas/junk.mp4', 400, not], ['christmas/sound.mp4', 400, not],
      ['gone.mp4', 404, 'No video called gone.mp4 on the box.'], ['../../secret.mp4', 404, 'No video called ../../secret.mp4 on the box.'],
      ['chat-9.mp4', 404, 'No video called chat-9.mp4. One from the chat goes when its conversation does.'],
    ]) assert.deepEqual(await ask(box, video), { status, body: { error } }, video);
    assert.deepEqual(everything(box), before);
  });
}));

test('a page, and a name for its video, that there cannot be are refused', async () => {
  const made = scripts('echo made > "$out"');
  await withHarbor(SANTA, async (box) => {
    const before = everything(box);
    for (const [file, name] of [['photos/a.mov'], ['.mp4'], ['photos/'], ['../a.mp4'], ['photos/../../b.mp4'], ['/a.mp4'], ['a.mp4', 'gone'], ['a.mp4', '..']]) {
      const { status, body } = await ask(box, 'christmas/santa.mp4', file, name);
      assert.ok([400, 403, 404].includes(status) && body.error, file + ' on ' + (name || 'harbor') + ': ' + status);
    }
    assert.equal((await post(box, '/api/pages/video', { name: 'harbor' })).status, 400);
    assert.deepEqual([made.runs(), everything(box)], [0, before]);
    assert.equal((await ask(box, 'christmas/santa.mp4')).status, 202, 'and then one that can');
    assert.equal((await ended(box)).state, 'done');
  }, { pageVideo: made });
});

test('a video never replaces a file', async () => {
  const made = scripts('echo made > "$out"');
  await withHarbor(SANTA, async (box) => {
    await box.put('harbor', 'photos/cafe-1.mp4', 'the first');
    const { status, body } = await ask(box, 'christmas/santa.mp4');
    assert.equal(status, 409);
    assert.match(body.error, /cafe-1\.mp4/);
    assert.deepEqual([made.runs(), String(box.file('harbor/photos/cafe-1.mp4'))], [0, 'the first']);
  }, { pageVideo: made });
});

test('a file that turns up while the video is made is not replaced', async () => {
  const made = scripts(WAITS);
  await withHarbor(SANTA, async (box) => {
    assert.equal((await ask(box, 'christmas/santa.mp4')).status, 202);
    await box.put('harbor', 'photos/cafe-1.mp4', 'the first');
    fs.writeFileSync(path.join(made.at, 'go'), '');
    const { state, error } = await ended(box);
    assert.equal(state, 'failed');
    assert.match(error, /cafe-1\.mp4/);
    assert.equal(String(box.file('harbor/photos/cafe-1.mp4')), 'the first');
  }, { pageVideo: made });
});

test('a video there is no room for is refused', async () => {
  const made = scripts('echo made > "$out"');
  const full = JSON.parse(JSON.stringify(config));
  full.box.pagesPort = 0;
  const { bavail, bsize } = fs.statfsSync(os.tmpdir());
  full.pages.keepFreeBytes = 0;
  await withHarbor(SANTA, async (box) => {
    const before = everything(box);
    await box.again({ config: Object.assign({}, full, { pages: Object.assign({}, full.pages, { keepFreeBytes: bavail * bsize * 2 }) }) });
    const { status, body } = await ask(box, 'christmas/santa.mp4');
    assert.deepEqual([status, body.error], [507, "There isn't enough room on the box for that video."]);
    assert.deepEqual([made.runs(), everything(box)], [0, before]);
  }, { pageVideo: made, config: full });
});

// ---------- While one is made ----------

test('a video is made while the box goes on', async () => {
  const made = scripts(WAITS);
  await withHarbor(SANTA, async (box) => {
    assert.deepEqual(await ask(box, 'christmas/santa.mp4'), { status: 202, body: { message: 'Making photos/cafe-1.mp4 for harbor.' } });
    for (const end = Date.now() + 5000; Date.now() < end && !(await how(box)).part;) await sleep(20);
    const from = Date.now();
    assert.deepEqual(await how(box), { state: 'making', part: 0.25 });
    assert.equal((await fetch(box.site + '/api/status')).status, 200);
    assert.ok(Date.now() - from < 1000);
    assert.equal(box.file('harbor/photos/cafe-1.mp4'), null, 'not there until it is whole');
    fs.writeFileSync(path.join(made.at, 'go'), '');
    assert.deepEqual(await ended(box), { state: 'done' });
    assert.equal(String(box.file('harbor/photos/cafe-1.mp4')), 'made\n');
    assert.ok((await box.files('harbor')).includes('photos/cafe-1.mp4'), 'the name of the file on the page');
    assert.equal((await fetch(box.site + '/api/pages/video?name=harbor&file=other.mp4')).status, 404);
    assert.equal((await ask(box, 'christmas/santa.mp4', 'top.mp4')).status, 202);
    assert.deepEqual(await ended(box, 'top.mp4'), { state: 'done' });
    assert.deepEqual((await (await fetch(box.site + '/api/everything')).json()).items.map((i) => i.name), ['christmas/santa.mp4'], "a page's video isn't one to play by itself");
  }, { pageVideo: made });
});

test('a second video waits its turn', async () => {
  const made = scripts(WAITS);
  await withHarbor(Object.assign({ 'christmas/other.mp4': '\0\0\0 x' }, SANTA), async (box) => {
    // At the same moment, before either has been looked at.
    const both = await Promise.all([ask(box, 'christmas/santa.mp4'), ask(box, 'christmas/other.mp4', 'photos/cafe-2.mp4')]);
    assert.deepEqual(both[1], { status: 503, body: { error: 'The box is making another video. Try again in a minute.' } });
    assert.equal(both[0].status, 202);
    assert.equal((await ask(box, 'christmas/other.mp4')).status, 503, 'another for the same file');
    assert.equal((await ask(box, 'christmas/santa.mp4')).status, 202, 'the same again is the same one');
    fs.writeFileSync(path.join(made.at, 'go'), '');
    assert.deepEqual(await ended(box), { state: 'done' });
    assert.equal(made.runs(), 1);
    assert.equal((await ask(box, 'christmas/other.mp4', 'photos/cafe-2.mp4')).status, 202, 'and then the other');
    assert.deepEqual(await ended(box, 'photos/cafe-2.mp4'), { state: 'done' });
  }, { pageVideo: made });
});

test('a video that left the page is made again when asked for', async () => {
  const made = scripts('echo made > "$out"');
  await withHarbor(SANTA, async (box) => {
    assert.equal((await ask(box, 'christmas/santa.mp4')).status, 202);
    assert.deepEqual(await ended(box), { state: 'done' });
    fs.rmSync(path.join(box.root, 'pages', 'harbor', 'photos', 'cafe-1.mp4'));
    assert.ok((await how(box)).error, 'it is no longer said to be done');
    assert.equal((await ask(box, 'christmas/santa.mp4')).status, 202);
    assert.deepEqual(await ended(box), { state: 'done' });
    assert.ok(everything(box).includes('pages/harbor/photos/cafe-1.mp4'));
  }, { pageVideo: made });
});

test('a video that takes the box too long is stopped, and nothing of it is left', async () => {
  const made = scripts('echo half > "$out"; echo $$ > "$(dirname "$0")/pid"; exec sleep 60');
  await withHarbor(SANTA, async (box) => {
    const before = everything(box);
    assert.equal((await ask(box, 'christmas/santa.mp4')).status, 202);
    assert.deepEqual(await ended(box), { state: 'failed', error: 'That video took the box too long. Try a shorter one.' });
    assert.deepEqual(everything(box), before);
    await sleep(200);
    assert.throws(() => process.kill(Number(fs.readFileSync(path.join(made.at, 'pid'), 'utf8')), 0), { code: 'ESRCH' });
  }, { pageVideo: Object.assign({ timeout: 500 }, made) });
});

test("a video ffmpeg can't make says so, and another can be made", async () => {
  const made = scripts('if [ ! -e "$(dirname "$0")/go" ]; then echo half > "$out"; echo "moov atom not found" >&2; exit 1; fi; echo made > "$out"');
  const log = [];
  await withHarbor(SANTA, async (box) => {
    const before = everything(box);
    assert.equal((await ask(box, 'christmas/santa.mp4')).status, 202);
    assert.deepEqual(await ended(box), { state: 'failed', error: "The box couldn't read that video." });
    assert.deepEqual(everything(box), before);
    assert.ok(log.some((l) => /^WARNING: Pages: couldn't make a video for harbor: .*moov atom/.test(l)), log.join('\n'));
    fs.writeFileSync(path.join(made.at, 'go'), '');
    assert.equal((await ask(box, 'christmas/santa.mp4')).status, 202);
    assert.deepEqual(await ended(box), { state: 'done' });
    assert.ok(log.some((l) => /^Pages: made a video of 0:02 for harbor in \d+:\d\d\.$/.test(l)), log.join('\n'));
  }, { pageVideo: made, log: (l) => log.push(l) });
});

test('a video being made when the box stops is cleared away', async () => {
  const made = scripts('echo half > "$out"; ' + WAITS);
  await withHarbor(SANTA, async (box) => {
    const before = everything(box);
    assert.equal((await ask(box, 'christmas/santa.mp4')).status, 202);
    for (const end = Date.now() + 5000; Date.now() < end && everything(box).length === before.length;) await sleep(20);
    assert.ok(everything(box).length > before.length, 'half of it is there');
    const other = scripts('echo made > "$out"');
    await box.again({ pageVideo: other });
    assert.deepEqual(everything(box), before);
    assert.equal((await ask(box, 'christmas/santa.mp4')).status, 202);
    assert.deepEqual(await ended(box), { state: 'done' });
    fs.writeFileSync(path.join(made.at, 'go'), '');
  }, { pageVideo: made });
});

test("a new video doesn't disturb the page on the TV", async () => {
  const made = scripts('echo made > "$out"');
  const changed = [];
  await withHarbor(SANTA, async (box) => {
    await box.put('harbor', 'beans.json', '{"a":1}');
    assert.deepEqual([...new Set(changed)], ['harbor'], 'a file it has is told of');
    changed.length = 0;
    assert.equal((await ask(box, 'christmas/santa.mp4')).status, 202);
    assert.deepEqual(await ended(box), { state: 'done' });
    await sleep(300);
    assert.deepEqual(changed, []);
  }, { pageVideo: made, pageChanged: (name) => changed.push(name) });
});

test('only the box itself can ask for a video', async () => {
  const made = scripts('echo made > "$out"');
  await withHarbor(SANTA, async (box) => {
    for (const origin of ['http://elsewhere.test', new URL(box.pagesAt).origin]) {
      const r = await fetch(box.site + '/api/pages/video', { method: 'POST', headers: { Origin: origin }, body: JSON.stringify({ name: 'harbor', file: 'a.mp4', video: 'christmas/santa.mp4' }) });
      assert.equal(r.status, 403, origin);
    }
    assert.equal(made.runs(), 0);
  }, { pageVideo: made });
});

test('the processors for a video are the last two, or half of fewer than four', () => {
  const of = (list) => coresIn('Name:\tnode\nCpus_allowed:\tf\nCpus_allowed_list:\t' + list + '\nMems_allowed:\t1\n');
  assert.deepEqual(['0-3', '0,2,4-5', '0-1', '3', '0-2'].map(of), ['2,3', '4,5', '1', '3', '2']);
  assert.equal(coresIn('nothing of the kind'), null);
});

(async () => {
  for (const [name, f] of tests) {
    const from = Date.now();
    try { await f(); passed++; if (process.env.TIMES) console.log((Date.now() - from) / 1000 + ' s  ' + name); } catch (e) { console.error('FAIL: ' + name + '\n  ' + e.stack); process.exitCode = 1; }
  }
  console.log((passed - left) + ' passed' + (left ? ', ' + left + ' not tried here (no Linux, or no ffmpeg)' : '') + (process.exitCode ? ', some FAILED' : ''));
  fs.rmSync(dir, { recursive: true, force: true });
  process.exit();
})();
