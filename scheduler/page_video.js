// Videos for the pages the box hosts: what a video is, and a copy of it that
// a page can play on a small box and that anyone on the Wi-Fi may have. It is
// upright, no bigger than the TV, and has no sound and none of the file's
// notes, such as where it was filmed. ffmpeg makes it, one at a time, only
// with time the TV doesn't want.
'use strict';
const fs = require('fs');
const path = require('path');
const { run } = require('./webshot.js');
const { startsAsText } = require('./small_picture.js');

const MOST_SECONDS = 120;
const CUT_SECONDS = MOST_SECONDS + 5; // what a file says of its own length may be wrong
const MOST_BYTES = 60 * 1000 * 1000;
const SHORT_SIDE = 1080;
const LONG_SIDE = 1920;
const MOST_FRAMES = 30; // a second
const LOOK_MS = 20 * 1000;
const MAKE_MS = 10 * 60 * 1000;
const REMEMBERED = 10; // how videos that were asked for went
const HDR = ['smpte2084', 'arib-std-b67'];
const FORMATS = 'mov,mp4,m4a,3gp,3g2,mj2'; // one format, by all its names: .mp4, .m4v and .mov

const TOO_SLOW = 'That video took the box too long. Try a shorter one.';
const BUSY = 'The box is making another video. Try again in a minute.';

// Why a video can't be had, in words for the person, and the status for it.
class NoVideo extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const notOne = () => new NoVideo(400, "That isn't a video the box can read.");

// 130 -> 2:10
function timeText(seconds) {
  const whole = Math.round(seconds);
  return Math.floor(whole / 60) + ':' + String(whole % 60).padStart(2, '0');
}

// The processors a video may be made on: the last two of those the box has,
// or half of them when it has fewer than four. Null where that can't be read.
function coresIn(status) {
  const m = /^Cpus_allowed_list:\s*(\S+)/m.exec(status);
  if (!m) return null;
  const all = m[1].split(',').flatMap((part) => {
    const [from, to = from] = part.split('-').map(Number);
    return Array.from({ length: to - from + 1 }, (_, i) => from + i);
  });
  return all.slice(-Math.min(2, Math.max(1, Math.floor(all.length / 2)))).join(',');
}

// A command that leaves the TV its time: on those processors only, and there
// only when nothing else wants them, for the card too. `nice` alone still
// takes a share.
function gently(command, args) {
  if (process.platform !== 'linux') return [command, args]; // the tests on a Mac
  const cores = coresIn(fs.readFileSync('/proc/self/status', 'utf8'));
  const idle = ['chrt', '--idle', '0', 'ionice', '-c', '3', command, ...args];
  return cores ? ['taskset', ['-c', cores, ...idle]] : [idle[0], idle.slice(1)];
}

// What is done to each picture. Smaller first: the rest is then less work.
function filters({ frames, hdr, primaries, space }) {
  const part = `min(1,min(${SHORT_SIDE}/min(iw*sar,ih),${LONG_SIDE}/max(iw*sar,ih)))`;
  const side = (length) => `'max(2,trunc(${length}*${part}/2)*2)'`;
  return [
    ...(frames > MOST_FRAMES ? ['fps=' + MOST_FRAMES] : []),
    `scale=w=${side('iw*sar')}:h=${side('ih')}:out_range=tv`,
    'setsar=1',
    ...(hdr ? [
      ...(primaries && space ? [] : ['setparams=color_primaries=bt2020:colorspace=bt2020nc']),
      'zscale=t=linear:npl=100', 'format=gbrpf32le', 'zscale=p=bt709', 'tonemap=hable:desat=0', 'zscale=t=bt709:m=bt709:r=tv',
    ] : []),
    'format=yuv420p',
  ].join(',');
}

function makeArgs(file, seen, out) {
  return ['-nostdin', '-v', 'error', '-nostats', '-progress', 'pipe:1', '-y',
    '-threads', '2', '-filter_threads', '2', '-protocol_whitelist', 'file', '-format_whitelist', FORMATS, '-i', file,
    '-map', '0:' + seen.stream, '-an', '-sn', '-dn', '-map_metadata', '-1', '-map_chapters', '-1',
    '-vf', filters(seen), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '21', '-maxrate', '3.8M', '-bufsize', '7.6M',
    '-threads', '2', '-t', String(CUT_SECONDS), '-fs', String(MOST_BYTES), '-movflags', '+faststart', out];
}

// `options`: { pages (pages.js's), keepFreeBytes, log, now() -> Date,
//   and for the tests: ffmpeg, ffprobe (the commands), timeout, signal }
function createPageVideos(options) {
  const { pages, keepFreeBytes, ffmpeg = 'ffmpeg', ffprobe = 'ffprobe', timeout = MAKE_MS, signal } = options;
  const log = options.log || (() => {});
  const now = options.now || (() => new Date());
  const asked = new Map(); // page/file -> { video, state, part, error, done }, newest last
  let held = false; // one is being made, or is about to be

  // The one place for making a video: a function that lets go of it, or null.
  function hold() {
    if (held) return null;
    held = true;
    let mine = true;
    return () => { if (mine) held = false; mine = false; };
  }

  // What a file is, { seconds, stream, frames, hdr, … }; throws NoVideo.
  async function look(file) {
    let said = '';
    try {
      if (startsAsText(file)) throw notOne(); // ffmpeg would take it for a list of other files
      const [command, args] = gently(ffprobe, ['-v', 'error', '-protocol_whitelist', 'file', '-format_whitelist', FORMATS,
        '-print_format', 'json', '-show_entries',
        'format=duration:stream=index,codec_type,duration,avg_frame_rate,color_transfer,color_primaries,color_space:stream_disposition=attached_pic', file]);
      await run(command, args, { timeout: LOOK_MS, stdout: (text) => { said += text; } });
    } catch (e) { throw notOne(); }
    let seen;
    try { seen = JSON.parse(said); } catch (e) { throw notOne(); }
    const video = (seen.streams || []).find((s) => s.codec_type === 'video' && !(s.disposition && s.disposition.attached_pic));
    const seconds = video ? Number(video.duration || (seen.format && seen.format.duration)) : NaN;
    if (!(seconds > 0)) throw notOne();
    if (seconds >= MOST_SECONDS + 1) throw tooLong(seconds);
    const [over, under] = String(video.avg_frame_rate).split('/').map(Number);
    return {
      seconds, stream: video.index, frames: over / under || 0, hdr: HDR.includes(video.color_transfer),
      primaries: video.color_primaries, space: video.color_space,
    };
  }
  const tooLong = (seconds) => new NoVideo(400, 'That video is ' + timeText(seconds) + ' long. Use one of 2 minutes at most.');

  // Refuses when the copy might not fit. Deletes nothing.
  function checkRoom() {
    if (!pages.hasRoom(MOST_BYTES, keepFreeBytes)) throw noRoom();
  }
  const noRoom = () => new NoVideo(507, "There isn't enough room on the box for that video.");

  // Makes the copy of `file`, as `look` saw it, in the folder `dir`; gives its
  // path. Only for who holds the place. `onPart` is told how far it is, 0 to 1.
  async function make(file, seen, dir, { name, onPart = () => {} }) {
    if (!pages.makeRoom(MOST_BYTES, keepFreeBytes)) throw noRoom();
    const out = path.join(dir, 'made.mp4');
    const from = now().getTime();
    let reached = 0;
    let line = '';
    const hear = (text) => {
      const lines = (line + text).split('\n');
      line = lines.pop();
      for (const l of lines) {
        const m = /^out_time_us=(\d+)/.exec(l);
        if (!m) continue;
        reached = Number(m[1]) / 1e6;
        onPart(Math.min(1, reached / seen.seconds));
      }
    };
    try {
      const [command, args] = gently(ffmpeg, makeArgs(file, seen, out));
      await run(command, args, { timeout, signal, stdout: hear });
      if (reached >= CUT_SECONDS - 1 || fs.statSync(out).size >= MOST_BYTES) throw new NoVideo(400, 'That video is too long or too big for a page. Try a shorter one.');
    } catch (e) {
      fs.rmSync(out, { force: true });
      if (e instanceof NoVideo) throw e;
      log("WARNING: Pages: couldn't make a video for " + name + ': ' + e.message);
      throw /^it took over/.test(e.message) ? new NoVideo(504, TOO_SLOW) : new NoVideo(500, "The box couldn't read that video.");
    }
    log('Pages: made a video of ' + timeText(seen.seconds) + ' for ' + name + ' in ' + timeText((now().getTime() - from) / 1000) + '.');
    return out;
  }

  // Begins to put the video at `from` on a page as `file`; `video` is what it
  // was asked for by. Answers whether it has begun, or throws NoVideo;
  // state() then says how it goes. Asked for again the same, it is the same one.
  async function begin({ name, file, video, from }) {
    const before = asked.get(name + '/' + file);
    if (before && before.state === 'making' && before.video === video) return;
    const cant = pages.add(name, file);
    if (cant) throw new NoVideo(cant.status, JSON.parse(cant.body).error);
    const letGo = hold();
    if (!letGo) throw new NoVideo(503, BUSY);
    let dir = null;
    const finish = () => { letGo(); if (dir) pages.clearWork(dir); };
    const job = { video, state: 'making', part: 0 };
    asked.delete(name + '/' + file);
    asked.set(name + '/' + file, job);
    while (asked.size > REMEMBERED) asked.delete(asked.keys().next().value);
    let seen;
    try {
      checkRoom();
      seen = await look(from);
      dir = pages.workFolder();
    } catch (e) {
      finish();
      asked.delete(name + '/' + file);
      throw e;
    }
    make(from, seen, dir, { name, onPart: (part) => { job.part = part; } }).then((made) => {
      const put = pages.addFile(name, file, made);
      if (put.status !== 200) throw new NoVideo(put.status, JSON.parse(put.body).error);
      job.state = 'done';
    }).catch((e) => {
      if (!(e instanceof NoVideo)) log("ERROR: Pages: couldn't put a video on " + name + ': ' + e.message);
      Object.assign(job, { state: 'failed', error: e instanceof NoVideo ? e.message : "The box couldn't save that video." });
    }).finally(finish);
  }

  // How a video asked for went: { state: 'making', part }, { state: 'done' },
  // { state: 'failed', error }, or null when it wasn't asked for lately, or
  // has left the page since.
  // `video` is what it was asked for by, if that matters.
  function state(name, file, video) {
    const job = asked.get(name + '/' + file);
    if (!job || (video !== undefined && job.video !== video) || (job.state === 'done' && !pages.hasFile(name, file))) return null;
    return job.state === 'making' ? { state: 'making', part: job.part }
      : job.state === 'failed' ? { state: 'failed', error: job.error } : { state: 'done' };
  }

  return { hold, look, checkRoom, make, begin, state };
}

module.exports = { createPageVideos, NoVideo, BUSY, gently, coresIn, makeArgs };
