// Takes a picture of a web page for a website filter, with headless Chromium
// (setup installs it) at the TV's size. Nothing on the page can be touched:
// the TV shows the picture, loaded again on the filter's refresh.
'use strict';
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const TIMEOUT_MS = 60 * 1000; // a page that takes longer counts as not loading
const DRAW_MS = 8000; // how long the page's scripts get to draw it, in the page's own time

// Runs a command in a process group of its own, so that on a timeout it and
// every process it started (Chromium's renderers) are killed together.
// Resolves when it exits 0; rejects saying why not.
function run(cmd, args, { timeout }) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { detached: true, stdio: ['ignore', 'ignore', 'pipe'] });
    let stderr = '';
    let timedOut = false;
    child.stderr.on('data', (d) => { stderr = (stderr + d).slice(-4000); });
    const timer = setTimeout(() => {
      timedOut = true;
      try { process.kill(-child.pid, 'SIGKILL'); } catch (e) { /* gone already */ }
    }, timeout);
    child.on('error', (e) => { clearTimeout(timer); reject(e); });
    child.on('close', (code, signal) => {
      clearTimeout(timer);
      if (timedOut) return reject(new Error('it took over ' + timeout / 1000 + ' seconds'));
      if (code === 0) return resolve();
      // Chromium's own log lines start "[pid:tid:…]"; of those, only errors say why.
      const lines = stderr.trim().split('\n').filter((l) => l && (!/^\[\d+:\d+:/.test(l) || /ERROR|FATAL/.test(l)));
      reject(new Error(lines.slice(-1)[0] || cmd + ' stopped (' + (signal || 'exit code ' + code) + ')'));
    });
  });
}

let picturesTaken = 0; // with the time, makes each picture's file name new

// Resolves with the picture's path (a new file in `dir` each time), or
// rejects saying why the page couldn't be loaded. `runChromium` is for the
// tests' fake.
async function takePicture(url, width, height, { dir, runChromium = run }) {
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, 'page-' + Date.now() + '-' + (++picturesTaken) + '.png');
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'tvbox-chromium-'));
  try {
    await runChromium('chromium', [
      '--headless',
      '--disable-gpu',
      '--hide-scrollbars',
      '--mute-audio',
      '--no-first-run',
      '--user-data-dir=' + profile,
      '--window-size=' + width + ',' + height,
      '--virtual-time-budget=' + DRAW_MS,
      '--screenshot=' + file,
      url,
    ], { timeout: TIMEOUT_MS });
    let size = 0;
    try { size = fs.statSync(file).size; } catch (e) { /* none */ }
    if (!size) throw new Error('Chromium saved no picture');
    return file;
  } catch (e) {
    fs.rmSync(file, { force: true }); // half a picture, from a run stopped partway
    throw e;
  } finally {
    fs.rmSync(profile, { recursive: true, force: true });
  }
}

module.exports = { takePicture, run };
