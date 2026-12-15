// Tests for asking the TV to show the box over HDMI-CEC (scheduler/cec.js),
// run with Node:
//   node scheduler/tests/cec.test.js
'use strict';
const assert = require('assert');
const { wakeTv, sleepTv, tvPower, showBox, osdName } = require('../cec.js');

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

test('the box asks the TV for its power over HDMI-CEC', async () => {
  const runs = [];
  let reply = '';
  const runner = async (cmd, args) => {
    runs.push([cmd].concat(args).join(' '));
    return { stdout: args[1] === '/dev/cec0' ? printed('f.f.f.f', false) : printed('2.0.0.0', true) + reply };
  };
  const options = { name: 'tvbox2', devices: ['/dev/cec0', '/dev/cec1'], runner };
  const says = (state) => '\tReceived from TV (0 to 4):\nREPORT_POWER_STATUS (0x90):\n\tpwr-state: ' + state + '\n';
  for (const [printedState, power] of [['on (0x00)', 'on'], ['standby (0x01)', 'standby'], ['to-on (0x02)', 'to-on'], ['to-standby (0x03)', 'to-standby']]) {
    reply = says(printedState);
    assert.deepEqual(await tvPower(options), { device: '/dev/cec1', address: '2.0.0.0', power });
  }
  assert.deepEqual(runs.slice(0, 2), [
    'cec-ctl -d /dev/cec0 --playback --osd-name tvbox2 --to 0 --give-device-power-status',
    'cec-ctl -d /dev/cec1 --playback --osd-name tvbox2 --to 0 --give-device-power-status',
  ]);
  assert.equal(runs.length, 8, 'nothing else is sent');
  // No reply, and a TV that refuses the question (its reason has a number too).
  for (reply of ['', '\tReceived from TV (0 to 4):\nFEATURE_ABORT (0x00):\n\tabort-msg: 143 (0x8f)\n\treason: unrecognized-op (0x00)\n']) {
    assert.equal((await tvPower(options)).power, null);
  }
  assert.equal(await tvPower({ devices: [], runner }), null);
  await assert.rejects(tvPower({ devices: ['/dev/cec0'], runner }), /didn't answer on \/dev\/cec0/);
});

test('the box tells the TV to show its input', async () => {
  const runs = [];
  const runner = async (cmd, args) => { runs.push([cmd].concat(args).join(' ')); return { stdout: '' }; };
  await showBox({ device: '/dev/cec1', address: '2.0.0.0' }, { runner });
  assert.deepEqual(runs, ['cec-ctl -d /dev/cec1 --to 15 --active-source phys-addr=2.0.0.0']);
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
