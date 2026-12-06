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

// Runs a command in a process group of its own, so that on a timeout, or
// when `signal` aborts, it and every process it started (Chromium's
// renderers) are killed together. Resolves when it exits 0; rejects saying
// why not. It settles as soon as it is killed, not waiting for helpers that
// might hold its output open.
function run(cmd, args, { timeout, signal }) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const settle = (fn, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (signal) signal.removeEventListener('abort', onAbort);
      fn(value);
    };
    const child = spawn(cmd, args, { detached: true, stdio: ['ignore', 'ignore', 'pipe'] });
    const kill = (why) => {
      try { process.kill(-child.pid, 'SIGKILL'); } catch (e) { /* gone already */ }
      child.stderr.destroy();
      settle(reject, new Error(why));
    };
    let stderr = '';
    child.stderr.on('data', (d) => { stderr = (stderr + d).slice(-4000); });
    const timer = setTimeout(() => kill('it took over ' + timeout / 1000 + ' seconds'), timeout);
    const onAbort = () => kill('it was stopped');
    if (signal) {
      if (signal.aborted) return onAbort();
      signal.addEventListener('abort', onAbort);
    }
    child.on('error', (e) => settle(reject, e));
    // Done: any helper it left behind goes too.
    child.on('exit', () => { try { process.kill(-child.pid, 'SIGKILL'); } catch (e) { /* none left */ } });
    child.on('close', (code, signal2) => {
      if (code === 0) return settle(resolve);
      // Chromium's own log lines start "[pid:tid:…]"; of those, only errors say why.
      const lines = stderr.trim().split('\n').filter((l) => l && (!/^\[\d+:\d+:/.test(l) || /ERROR|FATAL/.test(l)));
      settle(reject, new Error(lines.slice(-1)[0] || cmd + ' stopped (' + (signal2 || 'exit code ' + code) + ')'));
    });
  });
}

const PROFILE_PREFIX = 'tvbox-chromium-';

// Profiles left in the temp folder by a run the box was restarted during.
function clearLeftovers(tmp = os.tmpdir()) {
  let names = [];
  try { names = fs.readdirSync(tmp); } catch (e) { return; }
  for (const n of names) {
    if (n.startsWith(PROFILE_PREFIX)) fs.rmSync(path.join(tmp, n), { recursive: true, force: true });
  }
}

let picturesTaken = 0; // with the time, makes each picture's file name new

// Resolves with the picture's path (a new file in `dir` each time), or
// rejects saying why the page couldn't be loaded. `signal` stops it (the
// filter stopped showing the page); `runChromium` is for the tests' fake.
async function takePicture(url, width, height, { dir, signal, runChromium = run }) {
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, 'page-' + Date.now() + '-' + (++picturesTaken) + '.png');
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), PROFILE_PREFIX));
  try {
    await runChromium('chromium', [
      '--headless',
      '--disable-gpu',
      '--hide-scrollbars',
      '--mute-audio',
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-extensions',
      '--disable-sync',
      '--disable-background-networking',
      '--disable-component-update',
      '--user-data-dir=' + profile,
      '--window-size=' + width + ',' + height,
      '--virtual-time-budget=' + DRAW_MS,
      '--screenshot=' + file,
      url,
    ], { timeout: TIMEOUT_MS, signal });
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

module.exports = { takePicture, run, clearLeftovers };
