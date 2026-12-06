// Takes a picture of a web page for a website filter, with headless Chromium
// (setup installs it) at the TV's size. Nothing on the page can be touched:
// the TV shows the picture, loaded again on the filter's refresh.
'use strict';
const { execFile } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const TIMEOUT_MS = 60 * 1000;

function run(cmd, args, opts) {
  return new Promise((resolve, reject) => {
    execFile(cmd, args, opts, (error, stdout, stderr) => {
      if (!error) return resolve();
      if (error.killed) return reject(new Error('it took over ' + opts.timeout / 1000 + ' seconds'));
      const lines = String(stderr || '').trim().split('\n').filter((l) => !/^\[\d+:\d+:/.test(l) || /ERROR|FATAL/.test(l));
      reject(new Error(lines.slice(-1)[0] || error.message));
    });
  });
}

let count = 0;

// Resolves with the picture's path (a new file in `dir` each time), or
// rejects saying why the page couldn't be loaded.
async function takePicture(url, width, height, { dir, run: runner = run }) {
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, 'page-' + Date.now() + '-' + (++count) + '.png');
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'tvbox-chromium-'));
  try {
    await runner('chromium', [
      '--headless',
      '--disable-gpu',
      '--hide-scrollbars',
      '--mute-audio',
      '--no-first-run',
      '--user-data-dir=' + profile,
      '--window-size=' + width + ',' + height,
      '--virtual-time-budget=8000', // let the page's scripts draw it first
      '--screenshot=' + file,
      url,
    ], { timeout: TIMEOUT_MS, killSignal: 'SIGKILL' });
  } finally {
    fs.rmSync(profile, { recursive: true, force: true });
  }
  let size = 0;
  try { size = fs.statSync(file).size; } catch (e) { /* none */ }
  if (!size) {
    fs.rmSync(file, { force: true });
    throw new Error('Chromium saved no picture');
  }
  return file;
}

module.exports = { takePicture };
