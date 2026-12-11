// Tests for asking the TV to show the box over HDMI-CEC (scheduler/cec.js),
// run with Node:
//   node scheduler/tests/cec.test.js
'use strict';
const assert = require('assert');
const { wakeTv, sleepTv, osdName } = require('../cec.js');

let passed = 0;
const tests = [];
function test(name, fn) { tests.push([name, fn]); }

// What cec-ctl prints when it configures a port and sends Image View On.
const printed = (address, acked) =>
  'Driver Info:\n\tPhysical Address           : ' + address + '\n' +
  'Transmit from Playback Device 1 to TV (4 to 0):\nIMAGE_VIEW_ON (0x04)\n' +
  (acked ? '\tSequence: 45 Tx Timestamp: 535258.146933s\n' : '\tTx, Not Acknowledged (4), Max Retries\n');

test('the box sends the TV the HDMI-CEC commands for its input', async () => {
  const runs = [];
  const runner = async (cmd, args) => {
    runs.push([cmd].concat(args).join(' '));
    if (args.includes('--image-view-on')) return { stdout: args[1] === '/dev/cec0' ? printed('f.f.f.f', false) : printed('2.0.0.0', true) };
    return { stdout: '' };
  };
  const answer = await wakeTv({ name: 'tvbox2', devices: ['/dev/cec0', '/dev/cec1'], runner });
  assert.deepEqual(answer, { device: '/dev/cec1', address: '2.0.0.0' });
  assert.deepEqual(runs, [
    'cec-ctl -d /dev/cec0 --playback --osd-name tvbox2 --to 0 --image-view-on',
    'cec-ctl -d /dev/cec1 --playback --osd-name tvbox2 --to 0 --image-view-on',
    'cec-ctl -d /dev/cec1 --to 15 --active-source phys-addr=2.0.0.0',
  ]);
});

test('the box sends the TV the HDMI-CEC standby command', async () => {
  const runs = [];
  const runner = async (cmd, args) => {
    runs.push([cmd].concat(args).join(' '));
    return { stdout: args[1] === '/dev/cec0' ? printed('f.f.f.f', false) : printed('2.0.0.0', true) };
  };
  const answer = await sleepTv({ name: 'tvbox2', devices: ['/dev/cec0', '/dev/cec1'], runner });
  assert.deepEqual(answer, { device: '/dev/cec1', address: '2.0.0.0' });
  assert.deepEqual(runs, [
    'cec-ctl -d /dev/cec0 --playback --osd-name tvbox2 --to 0 --standby',
    'cec-ctl -d /dev/cec1 --playback --osd-name tvbox2 --to 0 --standby',
  ]);
  assert.equal(await sleepTv({ devices: [], runner }), null);
});

test('a TV that never acknowledges is an error naming why', async () => {
  const runner = async (cmd, args) => ({ stdout: printed('2.0.0.0', false) });
  await assert.rejects(wakeTv({ name: 'tvbox', devices: ['/dev/cec0'], runner }), /didn't answer on \/dev\/cec0/);
  // The TV on the first port (1.0.0.0) ignores CEC; the second port is empty.
  const cafe = async (cmd, args) => ({ stdout: printed(args[1] === '/dev/cec0' ? '1.0.0.0' : 'f.f.f.f', false) });
  await assert.rejects(wakeTv({ name: 'tvbox', devices: ['/dev/cec0', '/dev/cec1'], runner: cafe }), /^Error: the TV didn't answer on \/dev\/cec0$/);
  const failing = async () => { throw new Error('spawn cec-ctl ENOENT'); };
  await assert.rejects(wakeTv({ name: 'tvbox', devices: ['/dev/cec0'], runner: failing }), /ENOENT/);
});

test('no HDMI-CEC device answers null without running anything', async () => {
  let ran = false;
  assert.equal(await wakeTv({ name: 'tvbox', devices: [], runner: async () => { ran = true; return { stdout: '' }; } }), null);
  assert.equal(ran, false);
});

test("the TV is told the box's name, cut to 14 characters", () => {
  assert.equal(osdName('tvbox2'), 'tvbox2');
  assert.equal(osdName('a-very-long-box-name.local'), 'a-very-long-bo');
  assert.equal(osdName(''), 'TV Box');
});

(async () => {
  for (const [name, fn] of tests) {
    try { await fn(); passed++; } catch (e) { console.error('FAIL: ' + name + '\n  ' + e.message); process.exitCode = 1; }
  }
  console.log(passed + ' passed' + (process.exitCode ? ', some FAILED' : ''));
})();
