// Pictures made afresh and smaller: of an upload for an agent to see, or of a
// photo for a page. A photo, or one frame of a video, upright, as a JPEG with
// none of the file's notes, such as where it was taken. A separate mpv makes each, since the
// box has it for the TV anyway and it reads all the TV can play.
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const config = require('./config.js');
const { run, SMALL_PREFIX } = require('./webshot.js');

const SIZE = 512; // pixels on the longer side
const TIMEOUT_MS = 10 * 1000;
const MOST_WAITING = 16;
const WAIT_MS = 30 * 1000; // for its turn, after which nobody may be listening

// Whether a file starts as text, which no photo or video does. mpv would take
// it for a playlist and show the files it names, which may not be uploads.
function startsAsText(file) {
  const bytes = Buffer.alloc(11);
  const fd = fs.openSync(file, 'r');
  let start;
  try { start = bytes.subarray(0, fs.readSync(fd, bytes, 0, bytes.length, 0)); } finally { fs.closeSync(fd); }
  const mark = start.toString('hex');
  if (/^(fffe|feff)/.test(mark)) return true; // UTF-16 text
  if (mark.startsWith('efbbbf')) start = start.subarray(3); // UTF-8's mark
  return start.length > 0 && start.subarray(0, 8).every((b) => (b >= 32 && b < 127) || (b >= 9 && b <= 13));
}

const busy = () => Object.assign(new Error('too many small pictures at once'), { busy: true });

// `options`: { size, shrinkOnly (leave a smaller one
// at its own size) } and, for the tests, { command, dir (for each one's own
// folder, gone once it is read), timeout, most, wait }. Gives make(file) -> promise of the
// JPEG's bytes, rejected with `busy` set when too many wait. One is made at a
// time, at low priority: the TV is playing meanwhile.
function createSmallPictures({ size = SIZE, shrinkOnly = false, command = '/usr/bin/mpv', dir = os.tmpdir(), timeout = TIMEOUT_MS, most = MOST_WAITING, wait = WAIT_MS } = {}) {
  const [wide, high] = shrinkOnly ? ["'min(iw," + size + ")'", "'min(ih," + size + ")'"] : [size, size];
  let last = Promise.resolve();
  let waiting = 0;
  async function makeNow(file) {
    if (startsAsText(file)) throw new Error("it isn't a photo or a video");
    const out = fs.mkdtempSync(path.join(dir, SMALL_PREFIX));
    const video = config.videoExtensions.includes(path.extname(file).slice(1).toLowerCase());
    try {
      await run('nice', [command, '--no-config', '--msg-level=all=error', '--no-audio', '--hwdec=no', '--frames=1',
        ...(video ? ['--start=10%'] : []), // the first frame is often black
        // Some videos' pixels aren't square: make them so, then fit.
        '--vf=lavfi=[scale=iw*sar:ih,setsar=1,scale=' + wide + ':' + high + ':force_original_aspect_ratio=decrease]',
        '--vo=image', '--vo-image-format=jpg', '--vo-image-jpeg-quality=80', '--vo-image-outdir=' + out, '--', file], { timeout, stdout: true });
      const [made] = fs.readdirSync(out);
      if (!made) throw new Error('mpv saved nothing');
      return fs.readFileSync(path.join(out, made));
    } catch (e) {
      throw /^nice stopped/.test(e.message) ? new Error("mpv couldn't read it") : e;
    } finally {
      fs.rmSync(out, { recursive: true, force: true });
    }
  }
  return (file) => {
    if (waiting >= most) return Promise.reject(busy());
    waiting++;
    const asked = Date.now();
    const making = last.then(() => {
      if (Date.now() - asked > wait) throw busy();
      return makeNow(file);
    }).finally(() => { waiting--; });
    last = making.catch(() => {});
    return making;
  };
}

module.exports = { createSmallPictures, startsAsText };
