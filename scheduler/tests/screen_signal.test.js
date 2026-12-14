// Tests for screen_signal.js, with small programs in place of kmsblank.
//   node scheduler/tests/screen_signal.test.js
'use strict';
const assert = require('assert');
const { spawn } = require('child_process');
const { cutSignal } = require('../screen_signal.js');

const tests = [];
const test = (name, fn) => tests.push([name, fn]);
let passed = 0;

// A stand-in started as kmsblank would be: the same way, another program.
function standIn(script) {
  const s = { child: null };
  s.start = (command, args, options) => {
    s.asked = [command, ...args];
    s.child = spawn('sh', ['-c', script], options);
    return s.child;
  };
  return s;
}
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return false; } };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

test('kmsblank holds the signal off until it is let go', async () => {
  // Like kmsblank: says what it blanks, and stops when its input ends.
  const s = standIn('echo "Connector 0: blank"; exec cat');
  const started = Date.now();
  const held = await cutSignal({ start: s.start, settleMs: 200 });
  assert.deepEqual(s.asked, ['kmsblank']);
  assert.ok(Date.now() - started >= 190, 'only once it has held it a while');
  await wait(200);
  assert.equal(held.gone(), false);
  assert.ok(alive(s.child.pid));
  await held.restore();
  assert.ok(!alive(s.child.pid), 'gone by the time letting go has finished');
  assert.equal(held.gone(), true);
  await held.restore(); // again: nothing to do

  // One that won't end when asked is made to.
  const stubborn = standIn('trap "" TERM; while :; do sleep 0.05; done');
  const stuck = await cutSignal({ start: stubborn.start, settleMs: 200, killMs: 200 });
  await stuck.restore();
  assert.ok(!alive(stubborn.child.pid));

  // One that nothing ends isn't waited for for ever.
  const immortal = standIn('exec sleep 5');
  const held3 = await cutSignal({ start: immortal.start, settleMs: 50, killMs: 50 });
  const kill = immortal.child.kill.bind(immortal.child);
  immortal.child.kill = () => true;
  const asked = Date.now();
  await held3.restore();
  assert.ok(Date.now() - asked < 3000);
  kill('SIGKILL');

  // One that ends by itself is noticed.
  const brief = await cutSignal({ start: standIn('sleep 0.4').start, settleMs: 100 });
  assert.equal(brief.gone(), false);
  await wait(800);
  assert.equal(brief.gone(), true);

  // A newer one, which holds the screen only with -w.
  const runs = [];
  const newer = (command, args, options) => {
    runs.push(args);
    return spawn('sh', ['-c', args.includes('-w') ? 'exec cat' : 'exit 0'], options);
  };
  const held2 = await cutSignal({ start: newer, settleMs: 200 });
  assert.deepEqual(runs, [[], ['-w']]);
  assert.equal(held2.gone(), false);
  await held2.restore();
  const never = standIn('exit 0');
  await assert.rejects(cutSignal({ start: never.start, settleMs: 2000 }), { message: 'kmsblank stopped (exit code 0)' });

  // It can't have the screen, or isn't there.
  const refused = standIn('echo "Connector 0: blank"; echo "Failed to set DPMS: -13" >&2; exit 255');
  await assert.rejects(cutSignal({ start: refused.start, settleMs: 2000 }), { message: 'Failed to set DPMS: -13' });
  await assert.rejects(cutSignal({ start: standIn('exit 3').start, settleMs: 2000 }), { message: 'kmsblank stopped (exit code 3)' });
  const missing = (command, args, options) => spawn('/nowhere/kmsblank', args, options);
  await assert.rejects(cutSignal({ start: missing, settleMs: 2000 }), /ENOENT/);
  const noRoom = () => { throw new Error('spawn EMFILE'); };
  await assert.rejects(cutSignal({ start: noRoom, settleMs: 2000 }), { message: 'spawn EMFILE' });
});

(async () => {
  // A promise that never settles would end Node quietly with code 0.
  process.exitCode = 1;
  let failed = false;
  for (const [name, fn] of tests) {
    try { await fn(); passed++; } catch (e) { console.error('FAIL: ' + name + '\n  ' + e.message); failed = true; }
  }
  console.log(passed + ' passed' + (failed ? ', some FAILED' : ''));
  process.exitCode = failed ? 1 : 0;
})();
