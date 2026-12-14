// Turns the box's picture signal off, so a screen without HDMI-CEC (a
// computer monitor) goes to sleep. Uses kmsblank from the kms++-utils
// package (setup installs it), which holds the signal off for as long as it
// runs. It can only have the screen once mpv has let go of it (player.js).
'use strict';
const { spawn } = require('child_process');

// -> promise of { gone(), restore() } once kmsblank has held the signal off
// for `settleMs` (when it can't have the screen, it ends at once); rejects
// with why not. gone() is whether it has ended since; restore() ends it, and
// resolves when the screen is free again (or, if even SIGKILL doesn't end
// it, a while later: the player must never wait for ever).
// Versions from late 2026 on hold the screen only when given -w, which older
// ones don't know: without it they end at once, well, and are started again.
async function cutSignal(options = {}) {
  try {
    return await hold([], options);
  } catch (e) {
    if (!e.endedWell) throw e;
    return hold(['-w'], options);
  }
}

function hold(args, { start = spawn, settleMs = 500, killMs = 2000 }) {
  return new Promise((resolve, reject) => {
    let said = ''; // the last it printed
    let ended = false;
    // Its input stays open: kmsblank stops when it ends, and a service's is
    // /dev/null.
    const child = start('kmsblank', args, { stdio: ['pipe', 'pipe', 'pipe'] });
    const closed = new Promise((done) => {
      const end = (why, endedWell) => {
        ended = true;
        reject(Object.assign(new Error(why), { endedWell })); // nothing, once it has settled
        done();
      };
      child.on('error', (e) => end(e.message, false));
      child.on('close', (code, signal) => {
        const line = said.trim().split('\n').pop();
        end(code && line ? line : 'kmsblank stopped (' + (signal ? 'signal ' + signal : 'exit code ' + code) + ')', code === 0);
      });
    });
    for (const out of [child.stdout, child.stderr]) {
      out.setEncoding('utf8');
      out.on('data', (text) => { said = (said + text).slice(-1000); });
    }
    child.stdin.on('error', () => { /* it has ended: 'close' says so */ });
    const restore = async () => {
      if (ended) return;
      child.kill('SIGTERM');
      const timers = [setTimeout(() => child.kill('SIGKILL'), killMs)];
      const enough = new Promise((done) => timers.push(setTimeout(done, killMs + 1000)));
      await Promise.race([closed, enough]);
      timers.forEach(clearTimeout);
    };
    setTimeout(() => resolve({ gone: () => ended, restore }), settleMs);
  });
}

module.exports = { cutSignal };
