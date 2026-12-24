// Small pictures of the uploads, for an agent to see them: a photo, or one
// frame of a video, upright, as a JPEG. A separate mpv makes each, since the
// box has it for the TV anyway and it reads all the TV can play.
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const config = require('./config.js');
const { run } = require('./webshot.js');

const SIZE = 512; // pixels on the longer side
const TIMEOUT_MS = 20 * 1000;

// `options`, for the tests: { command, dir (for each one's own folder, gone
// once it is read), timeout }. Gives make(file) -> promise of the JPEG's
// bytes. One is made at a time, at low priority: the TV is playing meanwhile.
function createSmallPictures({ command = '/usr/bin/mpv', dir = os.tmpdir(), timeout = TIMEOUT_MS } = {}) {
  let last = Promise.resolve();
  async function makeNow(file) {
    const out = fs.mkdtempSync(path.join(dir, 'tvbox-small-'));
    const video = config.videoExtensions.includes(path.extname(file).slice(1).toLowerCase());
    try {
      await run('nice', [command, '--no-config', '--really-quiet', '--no-audio', '--hwdec=no', '--frames=1',
        ...(video ? ['--start=10%'] : []), // the first frame is often black
        '--vf=lavfi=[scale=' + SIZE + ':' + SIZE + ':force_original_aspect_ratio=decrease]',
        '--vo=image', '--vo-image-format=jpg', '--vo-image-jpeg-quality=80', '--vo-image-outdir=' + out, '--', file], { timeout });
      const [made] = fs.readdirSync(out);
      if (!made) throw new Error('mpv saved nothing');
      return fs.readFileSync(path.join(out, made));
    } finally {
      fs.rmSync(out, { recursive: true, force: true });
    }
  }
  return (file) => {
    const making = last.then(() => makeNow(file));
    last = making.catch(() => {});
    return making;
  };
}

module.exports = { createSmallPictures };
