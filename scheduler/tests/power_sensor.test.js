// Tests for reading roboPower (scheduler/power_sensor.js), run with Node:
//   node scheduler/tests/power_sensor.test.js
// The port, the folder of ports, the clock and the timer are fakes.
'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createPowerReader, openPort } = require('../power_sensor.js');

let passed = 0;
const tests = [];
function test(name, fn) { tests.push([name, fn]); }

// A reader over a fake port. `byId` is what /dev/serial/by-id holds (null:
// no such folder); `opened` lists the ports opened, and `port` is the last
// one's callbacks; `stopped` lists why it was told to stop. `wait(ms)` runs
// the oldest thing it wanted to do after that long.
function reader({ byId = null, quiet = false } = {}) {
  const r = { byId, quiet, clock: 0, opened: [], logs: [], port: null, stopped: [], waiting: [] };
  const made = createPowerReader({
    listDir: (p) => (p === '/dev/serial/by-id' ? r.byId : null),
    open: (port, callbacks) => {
      r.opened.push(port);
      r.port = callbacks;
      return { stop: (why) => { r.stopped.push(why); callbacks.close(why); } };
    },
    steady: () => r.clock,
    log: (m) => r.logs.push(m),
    quiet: () => r.quiet,
    later: (fn, ms) => { r.waiting.push([fn, ms]); },
  });
  r.latest = made.latest;
  r.tries = () => r.waiting.filter(([, ms]) => ms === 5000).length;
  r.wait = (ms) => {
    const i = r.waiting.findIndex(([, wanted]) => wanted === ms);
    assert.ok(i !== -1, 'it wants to do something after ' + ms + ' ms');
    r.waiting.splice(i, 1)[0][0]();
  };
  made.start();
  return r;
}

test("the box reads roboPower's lines", () => {
  const r = reader();
  assert.equal(r.latest(), null, 'nothing yet');
  r.clock = 1000;
  r.port.data('{"power":15}\r\n');
  assert.deepEqual(r.latest(), { power: 15, at: 1000 });
  r.clock = 2000;
  r.port.data('not json\r\n{"power":"x"}\r\nnull\r\n{"po');
  assert.deepEqual(r.latest(), { power: 15, at: 1000 }, 'other lines are ignored');
  r.clock = 3000;
  r.port.data('wer":1712}\r\n');
  assert.deepEqual(r.latest(), { power: 1712, at: 3000 });
  assert.deepEqual(r.logs, []);
  // Rubbish with no line breaks isn't kept, and the next whole line is read.
  r.port.data('{"power":7' + ' '.repeat(1001));
  r.port.data('}\n{"power":8');
  assert.equal(r.latest().power, 1712);
  // Nor is half a line from before the port closed.
  r.port.close('the port closed');
  r.wait(5000);
  r.port.data('{"power":9}\n');
  assert.equal(r.latest().power, 9);
});

test("the box finds roboPower's port", () => {
  const r = reader({ byId: ['usb-Other_Thing_1-if00', 'usb-Particle_Photon_3a0021-if00'] });
  assert.deepEqual(r.opened, ['/dev/serial/by-id/usb-Particle_Photon_3a0021-if00']);
  const no = 'roboPower: no USB port (cannot open /dev/ttyACM0: No such file).';
  // Unplugged: tried again every 5 seconds, said once.
  r.byId = null;
  r.port.close('the port closed');
  assert.deepEqual(r.logs, ['roboPower: no USB port (the port closed).']);
  for (let i = 0; i < 3; i++) {
    r.wait(5000);
    assert.equal(r.opened.pop(), '/dev/ttyACM0');
    r.port.close('cannot open /dev/ttyACM0: No such file');
  }
  assert.equal(r.logs.length, 1, r.logs.join('\n'));
  // Read again, then lost again: said again.
  r.wait(5000);
  r.port.data('{"power":15}\n');
  r.port.close('cannot open /dev/ttyACM0: No such file');
  assert.deepEqual(r.logs.slice(1), [no]);
  assert.equal(r.tries(), 1, 'one try at a time');
  // Switched off on the website: not a word, and said afresh once it is on.
  const q = reader({ quiet: true });
  assert.deepEqual(q.opened, ['/dev/ttyACM0']);
  q.port.close('cannot open /dev/ttyACM0: No such file');
  q.wait(5000);
  q.port.close('cannot open /dev/ttyACM0: No such file');
  assert.deepEqual(q.logs, []);
  q.quiet = false;
  q.wait(5000);
  q.port.close('cannot open /dev/ttyACM0: No such file');
  assert.deepEqual(q.logs, [no]);
});

test('a port that sends no readings is let go and looked for again', async () => {
  const r = reader(); // something else is on /dev/ttyACM0
  r.port.data('hello\n');
  r.wait(30000);
  assert.deepEqual(r.stopped, ['/dev/ttyACM0 sends no readings']);
  assert.deepEqual(r.logs, ['roboPower: no USB port (/dev/ttyACM0 sends no readings).']);
  r.byId = ['usb-Particle_Photon_3a0021-if00']; // roboPower is plugged in
  r.wait(5000);
  assert.equal(r.opened.pop(), '/dev/serial/by-id/usb-Particle_Photon_3a0021-if00');
  // One that keeps sending them is kept, until it goes quiet.
  for (let i = 0; i < 3; i++) { r.port.data('{"power":15}\n'); r.wait(30000); }
  assert.equal(r.stopped.length, 1);
  r.wait(30000);
  assert.equal(r.stopped.length, 2);
  // Letting go is at once, even with the port stuck while it is being set up:
  // here stty is a stand-in that takes 5 seconds, writing to a file meanwhile.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'power-test-'));
  const beats = path.join(dir, 'beats');
  fs.writeFileSync(path.join(dir, 'stty'), '#!/bin/sh\nfor i in $(seq 100); do echo >> "' + beats + '"; sleep 0.05; done\n', { mode: 0o755 });
  const PATH = process.env.PATH;
  process.env.PATH = dir + ':' + PATH;
  const whys = [];
  const port = openPort('/dev/null', { data() {}, close: (why) => whys.push(why) });
  process.env.PATH = PATH;
  const pause = (ms) => new Promise((next) => setTimeout(next, ms));
  for (let i = 0; i < 100 && !fs.existsSync(beats); i++) await pause(50);
  assert.ok(fs.existsSync(beats), 'stty is running');
  port.stop('it is stuck');
  assert.deepEqual(whys, ['it is stuck']);
  await pause(300);
  const then = fs.statSync(beats).size;
  await pause(500);
  assert.equal(fs.statSync(beats).size, then, 'stty is stopped too');
  assert.equal(whys.length, 1, 'said once');
  fs.rmSync(dir, { recursive: true });
});

test("a port that can't be opened is said once and never stops the player", async () => {
  const closed = (port) => new Promise((resolve, reject) => {
    const late = setTimeout(() => reject(new Error(port + ' never closed')), 5000);
    let sync = true;
    const whys = [];
    openPort(port, { data() {}, close: (why) => { assert.ok(!sync, 'not before openPort returns'); whys.push(why); clearTimeout(late); setTimeout(() => resolve(whys), 50); } });
    sync = false;
  });
  assert.deepEqual(await closed('/dev/no-such-port'), ["/dev/no-such-port isn't there"]);
  const notSerial = await closed('/dev/null');
  assert.equal(notSerial.length, 1);
  assert.ok(/^stty: /.test(notSerial[0]), 'not a serial port: ' + notSerial[0]);
  // Out of file descriptors: spawn gives a child with no pipes. Tried in a
  // Node of its own, allowed only a few.
  const script = `
    const fs = require('fs');
    const { openPort } = require(${JSON.stringify(require.resolve('../power_sensor.js'))});
    const fds = [];
    try { for (;;) fds.push(fs.openSync('/dev/null')); } catch (e) { /* none left */ }
    openPort('/dev/null', { data() {}, close: (why) => {
      for (const fd of fds) fs.closeSync(fd);
      console.log('closed: ' + why);
    } });`;
  const r = require('child_process').spawnSync('sh', ['-c', 'ulimit -n 100 && exec "$0" -e "$1"', process.execPath, script], { encoding: 'utf8' });
  assert.ok(/^closed: .*EMFILE/.test(r.stdout), r.stdout + r.stderr);
});

(async () => {
  for (const [name, fn] of tests) {
    try { await fn(); passed++; } catch (e) { console.error('FAIL: ' + name + '\n  ' + e.message); process.exitCode = 1; }
  }
  console.log(passed + ' passed' + (process.exitCode ? ', some FAILED' : ''));
})();
