// Tests for the box's player (scheduler/player.js), run with Node:
//   node scheduler/tests/player.test.js
// mpv, the clock, files and folders are replaced with fakes.
'use strict';
const assert = require('assert');
const config = require('../config.js');
const { createPlayer, watchMpv, watchScreen, restartScreen } = require('../player.js');
const { FakeMpv, FakeChild } = require('./fake_mpv.js');
const { FakeScreen } = require('./fake_screen.js');
const { FakePage } = require('./fake_pages.js');

const ROOT = '/home/test/video-scheduler';
const STARTING = require('fs').readFileSync(require('path').join(__dirname, '..', '..', 'playlists', 'filters.json'), 'utf8');
const at = (month, day, h = 12, m = 0) => new Date(2026, month - 1, day, h, m);

let passed = 0;
const tests = [];
function test(name, fn) { tests.push([name, fn]); }

// Ours plays every upload, when picked.
const OURS = JSON.stringify({ without_tags: true, filters: [{ name: 'Ours', uploads_after: 0, schedule: [] }] });
const setOrientations = (b, given) => { b.files[ROOT + '/orientation.json'] = JSON.stringify(Object.fromEntries(Object.entries(given).map(([name, o]) => ['photos/' + name, o]))); };

// A player with fake everything. `dirs` maps folder paths (relative to the
// video folder) to the names in them. Set `box.now` and `box.clockSet`
// before each tick.
function box(dirs = {}, extra = {}) {
  const files = { [ROOT + '/github-filters.json']: STARTING, [ROOT + '/filters.json']: OURS };
  const logs = [];
  const folders = { [ROOT]: [] };
  for (const [k, v] of Object.entries(dirs)) {
    folders[ROOT + '/' + k] = v;
    if (!k.includes('/') && !folders[ROOT].includes(k)) folders[ROOT].push(k);
  }
  const mpv = new FakeMpv();
  const screen = mpv.screen = new FakeScreen(config.box.rotate); // as the box starts it
  const b = {
    files, logs, folders, mpv, screen, restarts: [], now: at(10, 20, 18), clockSet: true,
    rel: () => mpv.files().map((f) => f.replace(ROOT + '/', '')),
  };
  b.player = createPlayer({
    config: extra.config || config,
    readTilt: extra.readTilt,
    readAddress: extra.readAddress,
    hostname: extra.hostname || 'tvbox',
    makeAddressCode: extra.makeAddressCode,
    fetchWeather: extra.fetchWeather,
    wakeTv: extra.wakeTv,
    sleepTv: extra.sleepTv,
    tvPower: extra.tvPower,
    showBox: extra.showBox,
    wait: async () => {},
    screen,
    restart: (why) => b.restarts.push(why),
    readPowerSensor: extra.readPowerSensor,
    steady: extra.steady,
    webshot: extra.webshot,
    pages: extra.pages && (b.pages = extra.pages(b)),
    savePicture: extra.savePicture,
    savedPicture: extra.savedPicture,
    videoRoot: ROOT,
    mpv,
    now: () => b.now,
    clockIsSet: () => b.clockSet,
    readText: (p) => (p in files ? files[p] : null),
    readBytes: (p) => (p in files ? Buffer.from(files[p]) : null),
    writeText: (p, text) => { files[p] = text; },
    removeFile: (p) => {
      delete files[p];
      const dir = p.slice(0, p.lastIndexOf('/'));
      if (folders[dir]) folders[dir] = folders[dir].filter((n) => dir + '/' + n !== p);
    },
    listFolder: (p) => (p in folders ? folders[p].slice() : null),
    // Photos and videos are portrait unless named otherwise.
    mediaSize: (p) => {
      const n = p.split('/').pop();
      if (n.includes('broken')) return null;
      if (n.includes('huge')) return { width: 4284, height: 5712 }; // a 24 MP phone photo
      if (n.includes('mirrored')) return { width: 96, height: 160, mirrored: true };
      if (n.includes('wide')) return { width: 160, height: 96 };
      if (n.includes('square')) return { width: 100, height: 100 };
      return { width: 96, height: 160 };
    },
    log: (m) => logs.push(m),
  });
  b.tick = () => b.player.tick();
  // How the screen had been turned by the time the first item was queued.
  const command = mpv.command.bind(mpv);
  mpv.command = (name, ...rest) => {
    if (name === 'loadfile' && !b.turnedBeforePlaying) b.turnedBeforePlaying = screen.turns.slice();
    return command(name, ...rest);
  };
  return b;
}

// ---- Plays the schedule through mpv ----

test('the box plays the scheduled playlist', async () => {
  const b = box({ halloween: ['fuzzy.mp4', 'mochi.mp4'] });
  await b.tick();
  assert.deepEqual(b.rel(), ['halloween/fuzzy.mp4', 'halloween/mochi.mp4', 'halloween/fuzzy.mp4']);
  assert.equal(b.mpv.playing(), ROOT + '/halloween/fuzzy.mp4');
  await b.tick(); // what started playing is logged on the next tick
  assert.ok(b.logs.includes('Halloween kid: playing fuzzy.mp4'), b.logs.join('\n'));
});

test('the box switches playlists when the schedule changes', async () => {
  const b = box({ halloween: ['fuzzy.mp4', 'grownup'], 'halloween/grownup': ['jump.mp4'] });
  b.now = at(10, 20, 19, 29);
  await b.tick();
  assert.deepEqual(b.rel(), ['halloween/fuzzy.mp4', 'halloween/fuzzy.mp4', 'halloween/fuzzy.mp4']);
  b.now = at(10, 20, 19, 30);
  await b.tick();
  assert.deepEqual(b.rel().slice(0, 2), ['halloween/fuzzy.mp4', 'halloween/grownup/jump.mp4']);
  assert.equal(b.files[ROOT + '/status'], 'Halloween grownup (scheduled until 11:00 PM)\n');
});

test('a playlist that comes back resumes at the item it was on', async () => {
  const b = box({ halloween: ['a.mp4', 'b.mp4', 'c.mp4'] });
  await b.tick();
  b.mpv.finish(); // a ends, b plays
  await b.tick();
  assert.equal(b.mpv.playing(), ROOT + '/halloween/b.mp4');
  const override = ROOT + '/override.json';
  b.files[override] = JSON.stringify({ tags: null, setAt: +b.now, expires: null, untilCleared: true });
  await b.tick();
  assert.deepEqual(b.rel(), []);
  delete b.files[override];
  await b.tick();
  assert.equal(b.rel()[0], 'halloween/b.mp4');
});

test('an item added while playing is queued without a restart', async () => {
  const b = box({ halloween: ['a.mp4'] });
  await b.tick();
  b.folders[ROOT + '/halloween'].push('b.mp4');
  b.mpv.finish();
  await b.tick();
  const files = b.rel();
  assert.ok(files.indexOf('halloween/b.mp4') > files.indexOf('halloween/a.mp4'), files.join(', '));
  assert.ok(b.logs.includes('Halloween kid: playing a.mp4'), b.logs.join('\n'));
});

test('the box keeps the next items queued', async () => {
  const b = box({ halloween: ['a.mp4', 'b.mp4', 'c.mp4'] });
  for (let i = 0; i < 5; i++) {
    await b.tick();
    const files = b.rel();
    assert.equal(files.length, 3, 'after video ' + i + ': ' + files.join(', '));
    assert.equal(b.mpv.playing(), b.mpv.files()[0]);
    b.mpv.finish();
  }
  assert.ok(b.logs.includes('Halloween kid: playing c.mp4'), b.logs.join('\n'));
});

// ---- Black when nothing should play ----

test('the box shows black when nothing is scheduled', async () => {
  const b = box({ halloween: ['fuzzy.mp4'] });
  await b.tick();
  assert.ok(b.mpv.playing());
  b.now = at(10, 20, 23, 30);
  await b.tick();
  assert.equal(b.mpv.playing(), null);
  assert.deepEqual(b.rel(), []);
  assert.equal(b.files[ROOT + '/status'], 'black (nothing scheduled until Wed 5:00 AM)\n');
});

test('the box shows black while an override chooses black', async () => {
  const b = box({ halloween: ['fuzzy.mp4'] });
  await b.tick();
  assert.ok(b.mpv.playing());
  b.files[ROOT + '/override.json'] = JSON.stringify({ tags: null, setAt: +b.now, expires: null, untilCleared: true });
  await b.tick();
  assert.equal(b.mpv.playing(), null);
  assert.deepEqual(b.rel(), []);
  assert.equal(b.files[ROOT + '/status'], 'black (override until cleared)\n');
});

// ---- Asks the TV to show the box (HDMI-CEC) ----

// A fake wakeTv: counts asks and answers each with `answer()` (a value, or
// a thrown error). `settle()` lets the player's unawaited ask finish.
function tvBox(answer, dirs = { halloween: ['fuzzy.mp4'] }) {
  const tv = { asks: 0 };
  const b = box(dirs, { wakeTv: async () => { tv.asks++; return answer(tv.asks); } });
  b.tv = tv;
  b.settle = () => new Promise((r) => setImmediate(r));
  b.tvLogs = () => b.logs.filter((m) => /\bTV\b|HDMI/.test(m) && !m.startsWith('Now showing'));
  return b;
}
const answers = () => ({ device: '/dev/cec0', address: '2.0.0.0' });
const BLACK_OVERRIDE = (b) => JSON.stringify({ tags: null, setAt: +b.now, expires: null, untilCleared: true });

test('the box asks the TV to show it when something starts playing', async () => {
  const b = tvBox(answers);
  await b.tick();
  await b.settle();
  assert.equal(b.tv.asks, 1);
  assert.deepEqual(b.tvLogs(), ['TV: asked it to turn on and show the box (HDMI-CEC on /dev/cec0).']);
  for (let i = 0; i < 3; i++) { b.mpv.finish(); await b.tick(); await b.settle(); }
  assert.equal(b.tv.asks, 1, 'not again while Halloween kid plays');
  b.files[ROOT + '/override.json'] = BLACK_OVERRIDE(b);
  await b.tick(); await b.settle();
  assert.equal(b.tv.asks, 1, 'not for black');
  delete b.files[ROOT + '/override.json'];
  await b.tick(); await b.settle();
  assert.equal(b.tv.asks, 2, 'once more when a playlist starts again');
  // Nor later on, once the TV says it is on.
  const c = lookBox({ power: () => 'on' });
  await c.start();
  await c.pass(600);
  assert.equal(c.did.filter((x) => x.startsWith('on@')).length, 1);
});

test("the box doesn't ask the TV while black", async () => {
  const b = tvBox(answers);
  b.now = at(10, 20, 23, 30);
  for (let i = 0; i < 3; i++) { await b.tick(); await b.settle(); }
  assert.equal(b.mpv.playing(), null);
  assert.equal(b.tv.asks, 0);
  assert.deepEqual(b.tvLogs(), []);
});

test("a TV that doesn't answer is logged once", async () => {
  let works = false;
  const b = tvBox(() => { if (!works) throw new Error("the TV didn't answer on /dev/cec0"); return answers(); });
  await b.tick(); await b.settle();
  b.files[ROOT + '/override.json'] = BLACK_OVERRIDE(b);
  await b.tick(); await b.settle();
  delete b.files[ROOT + '/override.json'];
  await b.tick(); await b.settle();
  assert.equal(b.tv.asks, 2);
  assert.deepEqual(b.tvLogs(), ["WARNING: Couldn't ask the TV to show the box: the TV didn't answer on /dev/cec0"]);
  works = true;
  b.files[ROOT + '/override.json'] = BLACK_OVERRIDE(b);
  await b.tick(); await b.settle();
  delete b.files[ROOT + '/override.json'];
  await b.tick(); await b.settle();
  assert.equal(b.tvLogs().pop(), 'TV: asked it to turn on and show the box (HDMI-CEC on /dev/cec0).');
});

test('a box with no HDMI-CEC asks no TV', async () => {
  const b = tvBox(() => null);
  await b.tick(); await b.settle();
  b.files[ROOT + '/override.json'] = BLACK_OVERRIDE(b);
  await b.tick(); await b.settle();
  delete b.files[ROOT + '/override.json'];
  await b.tick(); await b.settle();
  assert.deepEqual(b.tvLogs(), ["TV: no HDMI-CEC here, so the TV isn't asked to show the box."]);
});

test("one ask at a time, without holding up what plays", async () => {
  let release;
  const b = box({ halloween: ['fuzzy.mp4'] }, { wakeTv: () => { b.asks = (b.asks || 0) + 1; return new Promise((r) => { release = r; }); } });
  await b.tick();
  assert.ok(b.mpv.playing(), 'plays while the TV is being asked');
  b.files[ROOT + '/override.json'] = BLACK_OVERRIDE(b);
  await b.tick();
  delete b.files[ROOT + '/override.json'];
  await b.tick();
  assert.equal(b.asks, 1, 'the running ask covers the second start');
  release(answers());
  await new Promise((r) => setImmediate(r));
  assert.ok(b.logs.includes('TV: asked it to turn on and show the box (HDMI-CEC on /dev/cec0).'), b.logs.join('\n'));
});

// ---- Turns the TV off when black (HDMI-CEC) ----

// Fake wakeTv and sleepTv that note 'on' and 'off' in order; `off(n)` (a
// value, or a thrown error) answers the nth off ask.
function onOffBox(dirs = { halloween: ['fuzzy.mp4'] }, off = answers) {
  const asked = [];
  let offs = 0;
  const b = box(dirs, {
    wakeTv: async () => { asked.push('on'); return answers(); },
    sleepTv: async () => { asked.push('off'); offs++; return off(offs); },
  });
  b.asked = asked;
  b.settle = () => new Promise((r) => setImmediate(r));
  b.tvLogs = () => b.logs.filter((m) => /\bTV\b|HDMI/.test(m) && !m.startsWith('Now showing'));
  return b;
}

test('the box turns the TV off when it goes black', async () => {
  const b = onOffBox();
  await b.tick(); await b.settle();
  assert.deepEqual(b.asked, ['on']);
  b.files[ROOT + '/override.json'] = BLACK_OVERRIDE(b);
  for (let i = 0; i < 3; i++) { await b.tick(); await b.settle(); }
  assert.deepEqual(b.asked, ['on', 'off'], 'once for the stretch of black');
  assert.equal(b.tvLogs().pop(), 'TV: turned it off for black (HDMI-CEC on /dev/cec0).');
  delete b.files[ROOT + '/override.json'];
  await b.tick(); await b.settle();
  assert.deepEqual(b.asked, ['on', 'off', 'on']);
});

test('the box turns the TV off at start-up with nothing scheduled', async () => {
  const b = onOffBox();
  b.now = at(10, 20, 23, 30);
  for (let i = 0; i < 3; i++) { await b.tick(); await b.settle(); }
  assert.equal(b.mpv.playing(), null);
  assert.deepEqual(b.asked, ['off']);
});

test("the box doesn't turn the TV off before the clock is set", async () => {
  const b = onOffBox();
  b.now = at(10, 20, 23, 30);
  b.clockSet = false;
  for (let i = 0; i < 2; i++) { await b.tick(); await b.settle(); }
  assert.deepEqual(b.asked, []);
  b.clockSet = true;
  await b.tick(); await b.settle();
  assert.deepEqual(b.asked, ['off']);
});

test('a show starting while the TV is being turned off still turns it on', async () => {
  let release;
  const asked = [];
  const b = box({ halloween: ['fuzzy.mp4'] }, {
    wakeTv: async () => { asked.push('on'); return answers(); },
    sleepTv: () => { asked.push('off'); return new Promise((r) => { release = r; }); },
  });
  const settle = () => new Promise((r) => setImmediate(r));
  b.files[ROOT + '/override.json'] = BLACK_OVERRIDE(b);
  await b.tick(); await settle();
  assert.deepEqual(asked, ['off']);
  delete b.files[ROOT + '/override.json'];
  await b.tick(); await settle();
  assert.ok(b.mpv.playing(), 'plays while the TV is being turned off');
  assert.deepEqual(asked, ['off'], 'one ask at a time');
  release(answers());
  await settle(); await settle();
  assert.deepEqual(asked, ['off', 'on']);
});

test("a TV that doesn't turn off is logged once", async () => {
  const b = onOffBox(undefined, () => { throw new Error("the TV didn't answer on /dev/cec0"); });
  await b.tick(); await b.settle();
  for (let i = 0; i < 2; i++) {
    b.files[ROOT + '/override.json'] = BLACK_OVERRIDE(b);
    await b.tick(); await b.settle();
    delete b.files[ROOT + '/override.json'];
    await b.tick(); await b.settle();
  }
  assert.deepEqual(b.asked, ['on', 'off', 'on', 'off', 'on']);
  assert.deepEqual(b.tvLogs().filter((m) => m.startsWith('WARNING')), ["WARNING: Couldn't turn the TV off: the TV didn't answer on /dev/cec0"]);
});

// ---- Looks whether the TV came on ----

// A box whose TV can be asked whether it is on. `b.pass(seconds)` ticks once
// a second on the steady clock. `tv.power()` answers a look: 'on', 'standby',
// …, null (doesn't say), or throws (no acknowledgement); `tv.wake()` answers
// an ask. `b.did` notes everything sent to the TV, as 'what@second', looks
// apart in `b.looked`.
const NOT_ACKED = () => { throw new Error("the TV didn't answer on /dev/cec0"); };
function lookBox(tv, extra = {}) {
  let seconds = 0;
  let reading = null;
  const did = [];
  const looked = [];
  const b = box({ halloween: ['fuzzy.mp4'] }, {
    wakeTv: async () => { did.push('on@' + seconds); return tv.wake ? tv.wake(seconds) : answers(); },
    sleepTv: async () => { did.push('off@' + seconds); return answers(); },
    tvPower: async () => { looked.push(seconds); return Object.assign(answers(), { power: await tv.power(seconds) }); },
    showBox: async (at) => { assert.deepEqual([at.device, at.address], ['/dev/cec0', '2.0.0.0']); did.push('show@' + seconds); if (tv.show) tv.show(); },
    readPowerSensor: extra.power && (() => reading),
    steady: () => 5000000 + seconds * 1000,
  });
  b.did = did;
  b.looked = looked;
  b.settle = async () => { for (let i = 0; i < 5; i++) await new Promise((r) => setImmediate(r)); };
  b.start = async () => { await b.tick(); await b.settle(); };
  b.pass = async (count) => {
    for (let i = 0; i < count; i++) {
      seconds++;
      b.now = new Date(b.now.getTime() + 1000);
      if (b.drawing !== undefined) reading = { power: b.drawing, at: 5000000 + seconds * 1000 };
      await b.start();
    }
  };
  b.black = () => { b.files[ROOT + '/override.json'] = BLACK_OVERRIDE(b); };
  b.unblack = () => { delete b.files[ROOT + '/override.json']; };
  b.tvLogs = () => b.logs.filter((m) => /\bTV\b|HDMI/.test(m) && !m.startsWith('Now showing'));
  return b;
}
const ASKED = 'TV: asked it to turn on and show the box (HDMI-CEC on /dev/cec0).';
const askedAgain = (why) => 'TV: ' + why + ', so asked it again to turn on and show the box (HDMI-CEC on /dev/cec0).';

test('a TV that came on is told once more to show the box', async () => {
  const tv = { power: () => 'on' };
  const b = lookBox(tv);
  await b.start();
  await b.pass(29);
  assert.deepEqual([b.did, b.looked], [['on@0'], []], 'not before 30 seconds');
  await b.pass(1);
  assert.deepEqual([b.did, b.looked], [['on@0', 'show@30'], [30]]);
  await b.pass(119);
  assert.deepEqual([b.did, b.looked], [['on@0', 'show@30'], [30]], 'not looked at again for 2 minutes');
  assert.deepEqual(b.tvLogs(), [ASKED]);
  // Telling it fails: nothing to do about it, and the next show is asked as ever.
  const c = lookBox({ power: () => 'on', show: NOT_ACKED });
  await c.start();
  await c.pass(300);
  assert.deepEqual(c.did, ['on@0', 'show@30', 'show@150', 'show@270']);
  assert.deepEqual(c.tvLogs(), [ASKED]);
  c.black();
  await c.pass(1);
  assert.deepEqual(c.did.slice(4), ['off@301']);
});

test('a TV that is still off is asked again', async () => {
  const b = lookBox({ power: (s) => (s <= 60 ? 'standby' : 'on') });
  await b.start();
  await b.pass(209);
  assert.deepEqual(b.did, ['on@0', 'on@60', 'show@90']);
  assert.deepEqual(b.looked, [30, 60, 90]);
  assert.deepEqual(b.tvLogs(), [ASKED, askedAgain('it was still off'), "TV: it's on now, after being asked 2 times."]);
});

test('a TV that never comes on is given up on', async () => {
  for (const state of ['standby', 'to-standby']) {
    const b = lookBox({ power: () => state });
    await b.start();
    await b.pass(239);
    assert.deepEqual(b.did, ['on@0', 'on@60', 'on@120', 'on@180']);
    const GIVEN_UP = "WARNING: The TV still says it's off, after being asked 4 times to turn on.";
    assert.ok(!b.logs.includes(GIVEN_UP), 'not before 4 minutes');
    await b.pass(1);
    assert.equal(b.logs.filter((m) => m === GIVEN_UP).length, 1, b.logs.join('\n'));
    await b.pass(119);
    assert.deepEqual(b.did, ['on@0', 'on@60', 'on@120', 'on@180']);
    assert.deepEqual(b.looked, [30, 60, 90, 120, 150, 180, 210, 240]);
    assert.equal(b.logs.filter((m) => m === GIVEN_UP).length, 1);
  }
});

test('a TV still turning on is left to it', async () => {
  const b = lookBox({ power: (s) => (s <= 90 ? 'to-on' : 'on') });
  await b.start();
  await b.pass(239);
  assert.deepEqual(b.did, ['on@0', 'show@120']);
  assert.deepEqual(b.tvLogs(), [ASKED]);
  // Still at it after 4 minutes: it doesn't say it's off, so no warning.
  const c = lookBox({ power: () => 'to-on' });
  await c.start();
  await c.pass(359);
  assert.deepEqual([c.did, c.looked.length], [['on@0'], 8]);
  assert.deepEqual(c.tvLogs(), [ASKED]);
});

test("a TV that doesn't say whether it's on is asked once more", async () => {
  const b = lookBox({ power: () => null });
  await b.start();
  await b.pass(179);
  assert.deepEqual(b.did, ['on@0', 'on@60']);
  assert.deepEqual(b.looked, [30, 60]);
  assert.deepEqual(b.tvLogs(), [ASKED, askedAgain("it doesn't say whether it's on")]);
});

test('a TV that misses one look is still looked at', async () => {
  const b = lookBox({ power: (s) => (s === 60 ? null : 'standby') });
  await b.start();
  await b.pass(359);
  assert.deepEqual(b.did, ['on@0', 'on@120', 'on@180']);
  assert.ok(b.logs.includes("WARNING: The TV still says it's off, after being asked 3 times to turn on."), b.logs.join('\n'));
});

test("a TV that didn't answer is asked again", async () => {
  const WHY = "WARNING: Couldn't ask the TV to show the box: the TV didn't answer on /dev/cec0";
  const b = lookBox({ power: (s) => (s <= 60 ? NOT_ACKED() : 'on'), wake: (s) => (s < 60 ? NOT_ACKED() : answers()) });
  await b.start();
  await b.pass(209);
  assert.deepEqual(b.did, ['on@0', 'on@60', 'show@90']);
  assert.deepEqual(b.tvLogs(), [WHY, askedAgain("it hadn't answered"), "TV: it's on now, after being asked 2 times."]);
  const never = lookBox({ power: NOT_ACKED, wake: NOT_ACKED });
  await never.start();
  await never.pass(359);
  assert.deepEqual(never.did, ['on@0', 'on@60', 'on@120', 'on@180']);
  assert.deepEqual(never.tvLogs(), [WHY]);
});

test('a TV is no longer looked at once the box is black', async () => {
  const b = lookBox({ power: () => 'standby' });
  await b.start();
  await b.pass(20);
  b.black();
  await b.pass(600);
  assert.deepEqual(b.did, ['on@0', 'off@21']);
  assert.deepEqual(b.looked, []);
  // The next show starts the looking afresh.
  b.unblack(); b.now = at(10, 20, 18);
  await b.pass(61);
  assert.deepEqual(b.did.slice(-2), ['on@621', 'on@681']);
  assert.deepEqual(b.looked, [651, 681]);
});

test('an answer that comes after the box went black is ignored', async () => {
  for (const late of ['on', 'standby']) {
    let answer;
    const b = lookBox({ power: () => new Promise((r) => { answer = r; }) });
    await b.start();
    await b.pass(60); // the first look is never answered meanwhile
    assert.deepEqual(b.looked, [30], 'one at a time');
    b.black();
    await b.pass(2);
    assert.deepEqual(b.did, ['on@0'], 'the off ask waits for the look');
    answer(late);
    await b.settle();
    await b.pass(120);
    assert.deepEqual(b.did, ['on@0', 'off@62']);
    assert.deepEqual(b.looked, [30]);
  }
  // Nor does a look that fails then, when it would be time to ask again.
  let fail;
  const c = lookBox({ power: (s) => (s < 60 ? 'standby' : new Promise((r, reject) => { fail = reject; })) });
  await c.start();
  await c.pass(60);
  c.black();
  await c.pass(2);
  fail(new Error("the TV didn't answer on /dev/cec0"));
  await c.settle();
  await c.pass(120);
  assert.deepEqual(c.did, ['on@0', 'off@62']);
});

test('another show starts the looking afresh', async () => {
  const b = lookBox({ power: () => 'standby' });
  b.folders[ROOT + '/halloween'].push('grownup');
  b.folders[ROOT + '/halloween/grownup'] = ['jump.mp4'];
  b.now = new Date(2026, 9, 20, 19, 28, 20); // Halloween grownup is from 7:30 PM, 100 seconds on
  await b.start();
  await b.pass(459);
  assert.deepEqual(b.did, ['on@0', 'on@60', 'on@100', 'on@160', 'on@220', 'on@280']);
  assert.equal(b.logs.filter((m) => m.includes('still says')).length, 1);
});

test('roboPower taking over ends the looking', async () => {
  const b = lookBox({ power: () => 'standby' }, { power: true });
  await b.start();
  await b.pass(10);
  b.files[ROOT + '/power.json'] = JSON.stringify({ on: true, threshold: 1000 });
  await b.pass(300);
  assert.deepEqual([b.did, b.looked], [['on@0'], []]);
  b.drawing = 2400;
  await b.pass(300);
  assert.deepEqual([b.did, b.looked], [['on@0', 'on@311'], []], "nor after the device's own");
});

test("a box with no HDMI-CEC doesn't look", async () => {
  const b = lookBox({ power: () => 'standby', wake: () => null });
  await b.start();
  await b.pass(300);
  b.black();
  await b.pass(1);
  b.unblack(); // a second show
  await b.pass(300);
  assert.deepEqual([b.did, b.looked], [['on@0'], []]);
});

// ---- Keeps the TV on for the rest of the show ----

const AGAIN_OFF = 'TV: it was off during the show, so asked it again to turn on and show the box (HDMI-CEC on /dev/cec0).';

test('a TV that is on is told every 2 minutes to show the box', async () => {
  const b = lookBox({ power: () => 'on' });
  await b.start();
  await b.pass(30 + 3 * 120);
  assert.deepEqual(b.did, ['on@0', 'show@30', 'show@150', 'show@270', 'show@390']);
  assert.deepEqual(b.looked, [30, 150, 270, 390]);
  assert.deepEqual(b.tvLogs(), [ASKED], 'nothing to log while it stays on');
});

test('a TV that turns off during the show is turned on again', async () => {
  const tv = { power: () => 'on' };
  const b = lookBox(tv);
  await b.start();
  await b.pass(100);
  tv.power = () => 'standby'; // turned off by hand, or by itself
  await b.pass(50);
  assert.deepEqual(b.did, ['on@0', 'show@30', 'on@150'], 'within 2 minutes');
  await b.pass(240);
  assert.deepEqual(b.did.slice(3), ['on@270', 'on@390'], 'every 2 minutes while it stays off');
  tv.power = () => 'on';
  await b.pass(120);
  assert.deepEqual(b.did.slice(5), ['show@510']);
  assert.deepEqual(b.tvLogs(), [ASKED, AGAIN_OFF, "TV: it's on again."], 'logged when it changes');
  tv.power = () => 'to-standby';
  await b.pass(120);
  assert.deepEqual(b.did.slice(6), ['on@630']);
  assert.deepEqual(b.tvLogs().slice(3), [AGAIN_OFF], 'and again the next time');
});

test('a TV given up on is still asked every 2 minutes', async () => {
  const b = lookBox({ power: () => 'standby' });
  await b.start();
  await b.pass(240);
  const logged = b.tvLogs().length; // the asks and the warning
  await b.pass(240);
  assert.deepEqual(b.did, ['on@0', 'on@60', 'on@120', 'on@180', 'on@360', 'on@480']);
  assert.equal(b.tvLogs().length, logged, 'already said');
  const silent = lookBox({ power: () => null });
  await silent.start();
  await silent.pass(300);
  assert.deepEqual(silent.did, ['on@0', 'on@60', 'on@180', 'on@300']);
  assert.equal(silent.tvLogs().length, 2, silent.tvLogs().join('\n'));
});

test('keeping the TV on stops when the box goes black', async () => {
  const b = lookBox({ power: () => 'on' });
  await b.start();
  await b.pass(200);
  b.black();
  await b.pass(600);
  assert.deepEqual(b.did, ['on@0', 'show@30', 'show@150', 'off@201']);
  assert.deepEqual(b.looked, [30, 150]);
});

// ---- Turns the TV on and off with a device's power (roboPower) ----

// A box with roboPower. `b.read(power, seconds)` lets that many seconds pass,
// one tick each, with a reading of `power` in each (null: nothing arrives).
// `saved` is what the website saved about it (undefined: nothing).
const POWER_ON = { on: true, threshold: 200 };
function powerBox(saved, dirs = { halloween: ['fuzzy.mp4'] }, extra = {}) {
  const asked = [];
  let latest = null;
  let seconds = 1000; // the steady clock, nothing to do with the time of day
  const b = box(dirs, {
    wakeTv: async () => { asked.push('on'); return extra.wakeTv ? extra.wakeTv() : answers(); },
    sleepTv: async () => { asked.push('off'); return extra.sleepTv ? extra.sleepTv() : answers(); },
    readAddress: extra.readAddress,
    makeAddressCode: extra.makeAddressCode,
    readPowerSensor: () => latest,
    steady: () => seconds * 1000,
  });
  b.asked = asked;
  b.save = (setting) => { b.files[ROOT + '/power.json'] = typeof setting === 'string' ? setting : JSON.stringify(setting); };
  if (saved !== undefined) b.save(saved);
  b.read = async (power, count = 1) => {
    for (let i = 0; i < count; i++) {
      seconds++;
      b.now = new Date(b.now.getTime() + 1000);
      if (power !== null) latest = { power, at: seconds * 1000 };
      await b.tick();
      await new Promise((r) => setImmediate(r));
    }
  };
  b.black = () => { b.files[ROOT + '/override.json'] = BLACK_OVERRIDE(b); };
  b.unblack = () => { delete b.files[ROOT + '/override.json']; };
  b.said = (text) => b.logs.filter((m) => m === text).length;
  return b;
}
const DEVICE_ON = 'TV: turned it on, the device is drawing power (1712) (HDMI-CEC on /dev/cec0).';
const DEVICE_OFF = 'TV: turned it off, the device stopped drawing power (HDMI-CEC on /dev/cec0).';
const NO_READING = 'WARNING: No reading from roboPower for 10 seconds: leaving the TV as it is.';

test('the TV turns on when the device draws power', async () => {
  const b = powerBox(POWER_ON);
  b.now = at(10, 20, 23, 30);
  await b.read(15, 3);
  assert.equal(b.mpv.playing(), null, 'black is scheduled');
  assert.deepEqual(b.asked, ['off']);
  await b.read(200, 2);
  assert.deepEqual(b.asked, ['off'], 'at the threshold is not above it');
  await b.read(1712);
  assert.deepEqual(b.asked, ['off', 'on']);
  assert.equal(b.said(DEVICE_ON), 1, b.logs.join('\n'));
  await b.read(1650, 5);
  await b.read(201, 5);
  assert.deepEqual(b.asked, ['off', 'on'], 'asked once');
  // The threshold is the one set on the website, even changed while following.
  const c = powerBox({ on: true, threshold: 900 });
  await c.read(800);
  assert.deepEqual(c.asked, ['off']);
  await c.read(901);
  assert.deepEqual(c.asked, ['off', 'on']);
  c.save({ on: true, threshold: 2000 });
  await c.read(1712, 6);
  assert.deepEqual(c.asked, ['off', 'on', 'off']);
});

test('the TV turns off 5 seconds after the device stops drawing power', async () => {
  const b = powerBox(POWER_ON);
  await b.read(1712);
  assert.deepEqual(b.asked, ['on']);
  await b.read(15, 4);
  assert.deepEqual(b.asked, ['on'], 'nothing for 4 seconds');
  await b.read(15);
  assert.deepEqual(b.asked, ['on', 'off']);
  assert.equal(b.said(DEVICE_OFF), 1, b.logs.join('\n'));
  await b.read(15, 70);
  assert.deepEqual(b.asked, ['on', 'off'], 'asked once');
});

test("a short drop in the device's power leaves the TV on", async () => {
  const b = powerBox(POWER_ON);
  b.now = at(10, 20, 23, 30); // black, so only the device turns the TV on
  await b.read(1712);
  await b.read(15, 3);
  await b.read(1712);
  await b.read(15, 4);
  await b.read(1712);
  assert.deepEqual(b.asked, ['on']);
  // Nor does the network setting the clock meanwhile make a drop longer.
  const c = powerBox(POWER_ON);
  await c.read(1712);
  c.now = new Date(+c.now + 3600e3);
  await c.read(15, 3);
  assert.deepEqual(c.asked, ['on']);
});

test("the TV starts off when the device isn't drawing power", async () => {
  const b = powerBox(POWER_ON);
  await b.read(15);
  assert.equal(b.mpv.playing(), ROOT + '/halloween/fuzzy.mp4');
  assert.deepEqual(b.asked, ['off']);
  await b.read(15, 70);
  assert.deepEqual(b.asked, ['off']);
});

test('switching roboPower on takes the TV from the shows at once', async () => {
  const b = powerBox();
  await b.read(15, 3);
  assert.deepEqual(b.asked, ['on'], 'for the show');
  b.save(POWER_ON);
  await b.read(15);
  assert.deepEqual(b.asked, ['on', 'off']);
  await b.read(15, 70);
  assert.deepEqual(b.asked, ['on', 'off']);
  assert.ok(b.mpv.playing(), 'the show plays on');
});

test('shows starting and stopping leave the TV to the device', async () => {
  const b = powerBox(POWER_ON);
  await b.read(1712, 2);
  assert.deepEqual(b.asked, ['on']);
  b.black();
  await b.read(1712, 3);
  assert.equal(b.mpv.playing(), null);
  b.unblack();
  await b.read(1712, 3);
  assert.ok(b.mpv.playing());
  assert.deepEqual(b.asked, ['on']);
  assert.equal(b.said(DEVICE_ON), 1, b.logs.join('\n'));
});

test('a box that stops hearing from roboPower leaves the TV as it is', async () => {
  const b = powerBox(POWER_ON);
  await b.read(1712);
  await b.read(null, 9);
  assert.equal(b.said(NO_READING), 0, 'not yet at 9 seconds');
  assert.deepEqual(b.player.powerReading(), { power: 1712, secondsAgo: 9 }, 'what the website shows');
  await b.read(null);
  assert.equal(b.player.powerReading(), null, 'nor does the website show a reading 10 seconds old');
  assert.equal(b.said(NO_READING), 1, b.logs.join('\n'));
  await b.read(null, 200);
  assert.equal(b.said(NO_READING), 1, 'once');
  assert.deepEqual(b.asked, ['on'], 'the TV is left on');
  await b.read(15, 5);
  assert.equal(b.said('roboPower: reading again.'), 1, b.logs.join('\n'));
  assert.deepEqual(b.asked, ['on'], 'the 5 seconds start again when readings come back');
  await b.read(15);
  assert.deepEqual(b.asked, ['on', 'off']);
  // Lost partway through the 5 seconds: the silence doesn't count towards it.
  const d = powerBox(POWER_ON);
  await d.read(1712);
  await d.read(15, 3);
  await d.read(null, 20);
  assert.deepEqual(d.asked, ['on']);
  // Never heard at all: the same, counted from when it started following.
  const c = powerBox(POWER_ON);
  await c.read(null, 10);
  assert.equal(c.said(NO_READING), 0);
  await c.read(null, 60);
  assert.equal(c.said(NO_READING), 1, c.logs.join('\n'));
  assert.deepEqual(c.asked, []);
});

test('a box with roboPower off turns the TV on and off with the shows', async () => {
  for (const saved of [undefined, { on: false, threshold: 200 }]) {
    const b = powerBox(saved);
    await b.read(1712, 3);
    assert.deepEqual(b.asked, ['on']);
    b.black();
    await b.read(1712, 3);
    assert.deepEqual(b.asked, ['on', 'off']);
    assert.equal(b.said('TV: asked it to turn on and show the box (HDMI-CEC on /dev/cec0).'), 1, b.logs.join('\n'));
    assert.equal(b.said('TV: turned it off for black (HDMI-CEC on /dev/cec0).'), 1, b.logs.join('\n'));
    assert.ok(!b.logs.some((m) => m.includes('roboPower')), b.logs.join('\n'));
    assert.ok(b.player.logic.readPower, 'the box reads the setting');
    assert.deepEqual(b.player.logic.readPower(), saved || { on: false, threshold: 1000 }, 'what is saved, or the default');
  }
});

test("a box that can't read its roboPower setting doesn't follow it", async () => {
  const b = powerBox('not json');
  await b.read(15, 70);
  assert.equal(b.said("WARNING: Couldn't read " + ROOT + '/power.json: not following roboPower.'), 1, b.logs.join('\n'));
  assert.deepEqual(b.asked, ['on'], 'for the show');
});

test('switching roboPower off gives the TV back to the shows', async () => {
  const b = powerBox(POWER_ON);
  await b.read(15, 2);
  assert.deepEqual(b.asked, ['off']);
  assert.ok(b.mpv.playing());
  b.save({ on: false, threshold: 200 });
  await b.read(15, 3);
  assert.deepEqual(b.asked, ['off', 'on']);
  b.black();
  await b.read(15, 3);
  assert.deepEqual(b.asked, ['off', 'on', 'off']);
  // Switched off while black: off at once, though the device still draws.
  const c = powerBox();
  c.black();
  await c.read(1712, 2);
  c.save(POWER_ON);
  await c.read(1712, 2);
  assert.deepEqual(c.asked, ['off', 'on']);
  c.save({ on: false, threshold: 200 });
  await c.read(1712, 3);
  assert.deepEqual(c.asked, ['off', 'on', 'off']);
  // Switched off with the TV asked on already: asked again, as the box can't
  // tell whether it did turn on.
  const d = powerBox(POWER_ON);
  await d.read(1712, 2);
  d.save({ on: false, threshold: 200 });
  await d.read(1712, 3);
  assert.deepEqual(d.asked, ['on', 'on']);
});

// ---- Puts a screen without HDMI-CEC to sleep for roboPower ----

// `powerBox` with a monitor: it answers no ask (`answer` can change that).
// `signals` has what the box did with its picture signal.
function monitorBox(saved = POWER_ON, dirs = { halloween: ['a.mp4', 'b.mp4', 'c.mp4'] }) {
  const m = { answer: async () => { throw new Error("the TV didn't answer on /dev/cec0"); } };
  const b = powerBox(saved, dirs, {
    wakeTv: () => m.answer('on'),
    sleepTv: () => m.answer('off'),
    readAddress: () => '192.168.1.50',
    makeAddressCode: async () => ({ size: 120, stride: 480, pixels: Buffer.alloc(120 * 480) }),
  });
  b.signals = b.screen.signals;
  b.monitor = m;
  b.sleep = async () => { await b.read(1712); await b.read(15, 7); };
  return b;
}
const SIGNAL_OFF = 'TV: turned its picture signal off, the device stopped drawing power.';
const SIGNAL_ON = 'TV: turned its picture signal back on.';

test('a monitor goes to sleep when the device stops drawing power', async () => {
  const b = monitorBox();
  await b.read(1712);
  await b.read(15, 4);
  assert.ok(b.mpv.playing());
  assert.deepEqual(b.signals, [], 'not before the 5 seconds are up');
  await b.read(15, 3);
  assert.deepEqual(b.signals, ['off']);
  assert.equal(b.mpv.playing(), null);
  assert.deepEqual(b.mpv.files(), [], 'nothing is left queued');
  assert.equal(b.said(SIGNAL_OFF), 1, b.logs.join('\n'));
  assert.equal(b.files[ROOT + '/status'], 'Halloween kid (scheduled until 7:30 PM)\n');
  await b.read(15, 70);
  await b.read(null, 70);
  assert.deepEqual(b.signals, ['off'], 'once, and left as it is without readings');
  assert.equal(b.mpv.playing(), null);
});

test('a monitor wakes when the device draws power', async () => {
  const b = monitorBox();
  await b.read(1712);
  b.mpv.finish();
  await b.sleep();
  assert.deepEqual(b.signals, ['off']);
  await b.read(1712);
  assert.deepEqual(b.signals, ['off', 'on']);
  assert.equal(b.mpv.playing(), ROOT + '/halloween/b.mp4', 'where it was');
  assert.equal(b.said(SIGNAL_ON), 1, b.logs.join('\n'));
  assert.ok(!b.logs.some((m) => m.includes('Skipping')), b.logs.join('\n'));
  await b.read(1712, 5);
  assert.deepEqual(b.signals, ['off', 'on']);
  await b.read(15, 8);
  assert.deepEqual(b.signals, ['off', 'on', 'off'], 'and again the next time');
});

test('a monitor sleeps and wakes while the box is black', async () => {
  const b = monitorBox();
  b.now = at(10, 20, 23, 30);
  b.files[ROOT + '/address-code.json'] = JSON.stringify({ show: true, onDark: true }); // the address stays up on black
  await b.read(1712);
  assert.equal(Object.keys(b.mpv.overlays).length, 1);
  await b.sleep();
  assert.deepEqual(b.signals, ['off']);
  assert.deepEqual(b.mpv.overlays, {}, 'nothing is drawn while it sleeps');
  await b.read(1712);
  assert.deepEqual(b.signals, ['off', 'on']);
  assert.equal(Object.keys(b.mpv.overlays).length, 1, 'the address is up again');
  assert.equal(b.mpv.playing(), null);
  assert.deepEqual(b.mpv.files(), []);
});

test('a TV that answers HDMI-CEC keeps its picture signal', async () => {
  const b = monitorBox();
  b.monitor.answer = async () => answers();
  await b.sleep();
  assert.equal(b.said(DEVICE_OFF), 1, b.logs.join('\n'));
  assert.deepEqual(b.signals, []);
  assert.ok(b.mpv.playing());
  // Nor does an ask to turn on that fails late count as one to turn off.
  const c = monitorBox();
  let failOn;
  c.monitor.answer = (way) => (way === 'off' ? Promise.resolve(answers()) : new Promise((resolve, reject) => { failOn = () => reject(new Error('no answer')); }));
  await c.read(1712);
  await c.read(15, 7);
  failOn();
  await c.read(15, 3);
  assert.equal(c.said(DEVICE_OFF), 1, c.logs.join('\n'));
  assert.deepEqual(c.signals, []);
});

test('a box with no HDMI-CEC puts its screen to sleep', async () => {
  const b = monitorBox();
  b.monitor.answer = async () => null;
  await b.sleep();
  assert.deepEqual(b.signals, ['off']);
  await b.sleep();
  assert.deepEqual(b.signals, ['off', 'on', 'off'], 'though it has given up on HDMI-CEC');
  // Finding out by the first ask to turn off, partway through a tick: the
  // show is set aside before the signal goes, so it carries on from there.
  const c = monitorBox();
  c.monitor.answer = async () => null;
  await c.read(15, 3);
  assert.deepEqual(c.signals, ['off']);
  await c.player.refilter();
  assert.deepEqual(c.mpv.files(), [], 'nothing is queued while there is no screen');
  await c.read(1712);
  assert.equal(c.mpv.playing(), ROOT + '/halloween/a.mp4');
  // Or while the tick is already seeing to what plays: the next one does it.
  const d = monitorBox();
  await d.read(1712);
  let fail;
  d.monitor.answer = () => new Promise((resolve, reject) => { fail = () => reject(new Error('no answer')); });
  const getProperty = d.mpv.getProperty.bind(d.mpv);
  let checked = false;
  d.mpv.getProperty = async (name) => {
    if (name === 'playlist' && fail && !checked) { // as it queues what plays
      checked = true;
      fail();
      await new Promise((r) => setImmediate(r));
    }
    return getProperty(name);
  };
  await d.read(15, 5);
  assert.ok(checked);
  assert.deepEqual(d.signals, []);
  assert.ok(d.mpv.playing());
  await d.read(15);
  assert.deepEqual(d.signals, ['off']);
});

test('a device back on before the screen has answered keeps the picture', async () => {
  const b = monitorBox();
  let fail;
  await b.read(1712);
  b.monitor.answer = () => new Promise((resolve, reject) => { fail = () => reject(new Error('no answer')); });
  await b.read(15, 6);
  assert.ok(fail, 'asked to go to standby');
  await b.read(1712);
  fail();
  await b.read(15, 3); // within the 5 seconds
  assert.deepEqual(b.signals, []);
  assert.ok(b.mpv.playing());
});

test('switching roboPower off wakes the monitor', async () => {
  const b = monitorBox();
  await b.sleep();
  assert.deepEqual(b.signals, ['off']);
  b.save({ on: false, threshold: 200 });
  await b.read(15);
  assert.deepEqual(b.signals, ['off', 'on']);
  assert.ok(b.mpv.playing());
  await b.read(15, 70);
  assert.deepEqual(b.signals, ['off', 'on']);
});

test("a box that can't turn the picture signal off plays on", async () => {
  const WHY = "WARNING: Couldn't turn the picture signal off: the screen still says it is on";
  const b = monitorBox();
  b.screen.powerError = 'the screen still says it is on';
  await b.sleep();
  await b.read(15);
  assert.ok(b.mpv.playing(), 'the show plays');
  assert.equal(b.said(WHY), 1, b.logs.join('\n'));
  await b.sleep();
  assert.equal(b.said(WHY), 1, 'once for the same reason');
  b.screen.powerError = null;
  await b.sleep();
  assert.deepEqual(b.signals, ['off'], 'tried again at the next stop');
  b.screen.powerError = 'the screen still says it is on';
  await b.sleep();
  assert.equal(b.said(WHY), 2, 'said again once it has worked in between');
  // While black: back to a black picture.
  const d = monitorBox();
  d.now = at(10, 20, 23, 30);
  d.screen.powerError = 'the screen still says it is on';
  await d.sleep();
  assert.equal(d.said(WHY), 1, d.logs.join('\n'));
  assert.equal(d.screen.on, true);
  // One that goes off after all, too late to count: the show isn't left on a dark screen.
  const e = monitorBox();
  Object.assign(e.screen, { powerError: "sway didn't answer", powerLate: true });
  await e.sleep();
  await e.read(15);
  assert.equal(e.screen.on, true);
  assert.ok(e.mpv.playing());
});

test('a picture signal that comes back by itself is used', async () => {
  const b = monitorBox();
  await b.sleep();
  b.screen.on = true;
  await b.read(15);
  assert.ok(b.mpv.playing());
  assert.equal(b.said("WARNING: Couldn't keep the picture signal off."), 1, b.logs.join('\n'));
  await b.read(15, 70);
  assert.deepEqual(b.signals, ['off'], 'not fought over');
  await b.sleep();
  assert.deepEqual(b.signals, ['off', 'off'], 'tried again at the next stop');
});

test("a monitor that isn't there when the device draws power is tried until it is", async () => {
  const LOST = "WARNING: The screen isn't there to turn back on. Trying until it is.";
  const b = monitorBox();
  await b.sleep();
  b.screen.there = false;
  await b.read(1712, 40);
  assert.equal(b.mpv.playing(), null, 'nothing plays to no screen');
  assert.equal(b.said(LOST), 1, b.logs.join('\n'));
  assert.equal(b.said(SIGNAL_ON), 0);
  assert.equal(await b.player.snapshot(), null);
  assert.deepEqual(b.restarts, [], 'the box waits for it');
  b.screen.there = true;
  await b.read(1712);
  assert.ok(b.mpv.playing());
  assert.equal(b.said(SIGNAL_ON), 1, b.logs.join('\n'));
  assert.ok(!b.logs.some((m) => m.includes('Skipping')), b.logs.join('\n'));
  // The device stops again while it still isn't there: it comes back dark,
  // not to a show.
  await b.read(15, 8);
  b.screen.there = false;
  await b.read(1712);
  assert.equal(b.said(LOST), 2, 'each time it was lost, once: ' + b.logs.join('\n'));
  await b.read(15, 8);
  b.screen.there = true;
  await b.read(15, 2);
  assert.equal(b.mpv.playing(), null);
  assert.equal(b.screen.on, false);
  // One that is there, but whose signal won't come back: the same.
  const c = monitorBox();
  await c.sleep();
  const power = c.screen.power.bind(c.screen);
  c.screen.power = async (on) => { if (on) throw new Error('the screen still says it is off'); return power(on); };
  await c.read(1712, 3);
  assert.equal(c.said(LOST), 1, c.logs.join('\n'));
  c.screen.power = power;
  await c.read(1712);
  assert.ok(c.mpv.playing());
});

test("black doesn't put a monitor to sleep without roboPower", async () => {
  const b = monitorBox({ on: false, threshold: 200 });
  await b.read(15, 2);
  b.black();
  await b.read(15, 70);
  assert.equal(b.mpv.playing(), null);
  assert.deepEqual(b.signals, []);
});

test('a sleeping monitor has no picture to show on the website', async () => {
  const b = monitorBox();
  await b.sleep();
  b.screen.pictureError = 'no screen';
  assert.deepEqual(await b.player.snapshot(), { black: 'The TV is asleep: the device it follows is off.' });
  assert.ok(!b.logs.some((m) => m.includes('picture of the TV')), b.logs.join('\n'));
});

// ---- Black until the clock is set ----

test('the box stays black until the clock is set', async () => {
  const b = box({ halloween: ['fuzzy.mp4'] });
  b.clockSet = false;
  await b.tick();
  assert.equal(b.mpv.playing(), null);
  assert.deepEqual(b.rel(), []);
  assert.equal(b.files[ROOT + '/status'], 'black (waiting for the clock to be set)\n');
});

test('the box starts playing once the clock is set', async () => {
  const b = box({ halloween: ['fuzzy.mp4'] });
  b.clockSet = false;
  await b.tick();
  b.clockSet = true;
  await b.tick();
  assert.equal(b.mpv.playing(), ROOT + '/halloween/fuzzy.mp4');
  assert.equal(b.files[ROOT + '/status'], 'Halloween kid (scheduled until 7:30 PM)\n');
});

// A box with no network, its steady clock at `b.seconds`.
function offlineBox(dirs) {
  let b;
  const state = { seconds: 1000 };
  b = box(dirs, { steady: () => state.seconds * 1000 });
  b.clockSet = false;
  b.after = async (s) => { state.seconds += s; b.now = new Date(+b.now + s * 1000); await b.tick(); };
  return b;
}

test("a box with no network goes by its own clock after 2 minutes", async () => {
  const b = offlineBox({ halloween: ['fuzzy.mp4'] });
  await b.tick();
  await b.after(119);
  assert.equal(b.mpv.playing(), null, 'still waiting');
  assert.equal(b.files[ROOT + '/status'], 'black (waiting for the clock to be set)\n');
  await b.after(1);
  assert.equal(b.mpv.playing(), ROOT + '/halloween/fuzzy.mp4');
  assert.equal(b.files[ROOT + '/status'], 'Halloween kid (scheduled until 7:30 PM)\n');
  await b.after(60);
  const warning = "WARNING: No time from the network: going by the box's own clock, which may be behind.";
  assert.equal(b.logs.filter((l) => l === warning).length, 1, b.logs.join('\n'));
  // The network comes back and puts the clock right.
  b.now = at(10, 20, 23, 30);
  b.clockSet = true;
  await b.tick();
  await b.tick();
  assert.equal(b.mpv.playing(), null, 'the schedule is followed at the right time');
  assert.equal(b.logs.filter((l) => l === 'The clock is set from the network.').length, 1, b.logs.join('\n'));
  // Once known, the time stays known.
  b.now = at(10, 20, 18);
  b.clockSet = false;
  await b.tick();
  assert.equal(b.mpv.playing(), ROOT + '/halloween/fuzzy.mp4');
  assert.equal(b.logs.filter((l) => l === warning).length, 1, 'and nothing more is said about it');
});

test('a pick until cleared plays without waiting for the clock', async () => {
  const b = offlineBox({ halloween: ['fuzzy.mp4'], christmas: ['santa.mp4'] });
  b.files[ROOT + '/override.json'] = JSON.stringify({ filters: ['Christmas'], setAt: +b.now, expires: null, untilCleared: true });
  await b.tick();
  assert.equal(b.mpv.playing(), ROOT + '/christmas/santa.mp4');
  assert.ok(b.files[ROOT + '/status'].includes('(override until cleared)'), b.files[ROOT + '/status']);
  // One with an end waits: whether it is over depends on the time.
  const c = offlineBox({ christmas: ['santa.mp4'] });
  c.files[ROOT + '/override.json'] = JSON.stringify({ filters: ['Christmas'], setAt: +c.now, expires: +c.now + 3600000, untilCleared: false });
  await c.tick();
  assert.equal(c.mpv.playing(), null);
  assert.equal(c.files[ROOT + '/status'], 'black (waiting for the clock to be set)\n');
});

// ---- Reports what it shows ----

test('the box writes what it is showing to the status file and the log', async () => {
  const b = box({ halloween: ['fuzzy.mp4'] });
  await b.tick();
  await b.tick();
  assert.equal(b.files[ROOT + '/status'], 'Halloween kid (scheduled until 7:30 PM)\n');
  assert.equal(b.logs.filter((l) => l === 'Now showing: Halloween kid (scheduled until 7:30 PM)').length, 1);
  assert.equal(b.logs.filter((l) => l === 'Halloween kid: playing fuzzy.mp4').length, 1);
});

// ---- Skips videos mpv cannot play ----

test("the box skips an item mpv can't play and logs it once", async () => {
  const b = box({ halloween: ['bad.mp4', 'good.mp4'] });
  await b.tick(); // queue: bad, good, bad
  b.mpv.fail(); // bad fails, good plays
  await b.tick();
  assert.equal(b.mpv.playing(), ROOT + '/halloween/good.mp4');
  b.mpv.finish(); // good ends, bad again
  b.mpv.fail(); // bad fails again
  await b.tick();
  const skips = b.logs.filter((l) => l.startsWith('ERROR: Skipping'));
  assert.equal(skips.length, 1, b.logs.join('\n'));
  assert.ok(skips[0].startsWith('ERROR: Skipping bad.mp4 in Halloween kid'), skips[0]);
  assert.equal(b.mpv.playing(), ROOT + '/halloween/good.mp4');
});

// ---- Recovers when mpv stops ----

test('the box exits when mpv stops, so it is restarted', () => {
  const logs = [];
  let exitCode = null;
  const child = new FakeChild();
  watchMpv(child, { log: (m) => logs.push(m), exit: (code) => { exitCode = code; } });
  child.exit(1);
  assert.deepEqual(logs, ['ERROR: mpv stopped (exit code 1). Exiting so the box restarts.']);
  assert.equal(exitCode, 1);
});

test('the box exits when the screen stops', () => {
  const logs = [];
  const exits = [];
  const how = { log: (m) => logs.push(m), exit: (code) => exits.push(code) };
  const child = new FakeChild();
  watchScreen({ child, lastWords: () => ['[ERROR] no seat'] }, how);
  child.exit(1);
  assert.deepEqual(logs, ['ERROR: The screen stopped (exit code 1). Exiting so the box restarts.', 'Its last words: [ERROR] no seat']);
  assert.deepEqual(exits, [1]);
});

test('a TV that comes back has its picture', async () => {
  const seconds = { now: 0 };
  const b = box({ christmas: ['tree.mp4'] }, { steady: () => seconds.now * 1000 });
  b.now = at(12, 20, 18);
  const pass = async (n) => { for (let i = 0; i < n; i++) { seconds.now++; await b.tick(); } };
  await pass(2);
  const tree = ROOT + '/christmas/tree.mp4';
  assert.equal(b.mpv.playing(), tree);
  b.screen.there = false;
  await pass(60);
  assert.equal(b.mpv.playing(), tree, 'it plays on unseen');
  assert.deepEqual(b.restarts, []);
  b.screen.there = true;
  await pass(60);
  assert.deepEqual([b.mpv.playing(), b.screen.turned, b.restarts], [tree, config.box.rotate, []]);
  // Back, but without the player on it.
  b.screen.there = false;
  await pass(2);
  Object.assign(b.screen, { there: true, shown: false });
  await pass(30);
  assert.deepEqual(b.restarts, [], 'not before 30 seconds');
  await pass(1);
  assert.deepEqual(b.restarts, ["the player hasn't been on it for 30 seconds"]);
  const logs = [];
  const exits = [];
  restartScreen(b.restarts[0], { log: (m) => logs.push(m), exit: (code) => exits.push(code) });
  assert.deepEqual([logs, exits], [["ERROR: The screen stopped (the player hasn't been on it for 30 seconds). Exiting so the box restarts."], [1]]);
  // A screen that doesn't answer counts as one without the player.
  const c = box({ christmas: ['tree.mp4'] }, { steady: () => seconds.now * 1000 });
  c.now = at(12, 20, 18);
  await c.tick();
  c.screen.lookError = "sway didn't answer";
  for (let i = 0; i < 32; i++) { seconds.now++; await c.tick(); }
  assert.equal(c.mpv.playing(), tree);
  assert.equal(c.restarts.length, 1);
});

test('a box started with no TV there plays once there is one', async () => {
  const NONE = 'WARNING: There is no TV on the HDMI port. Nothing plays until there is.';
  const b = box({ christmas: ['tree.mp4'] });
  b.now = at(12, 20, 18);
  b.screen.there = b.mpv.window = false; // mpv gives up on its window then
  for (let i = 0; i < 40; i++) await b.tick();
  assert.deepEqual(b.rel(), [], 'nothing is queued, so nothing is skipped as broken');
  assert.equal(b.files[ROOT + '/status'], 'Christmas (scheduled until 11:00 PM)\n');
  b.screen.there = true;
  await b.tick();
  await b.tick();
  assert.equal(b.mpv.playing(), ROOT + '/christmas/tree.mp4');
  assert.equal(b.logs.filter((l) => l === NONE).length, 1, b.logs.join('\n'));
  assert.ok(!b.logs.some((l) => l.includes('Skipping')), b.logs.join('\n'));
  // One whose window won't open is tried again, and has 30 seconds.
  const seconds = { now: 0 };
  const c = box({ christmas: ['tree.mp4'] }, { steady: () => seconds.now * 1000 });
  c.now = at(12, 20, 18);
  Object.assign(c.mpv, { window: false, stuck: true });
  c.screen.shown = false;
  for (let i = 0; i < 32; i++) { seconds.now++; await c.tick(); }
  assert.equal(c.restarts.length, 1);
  assert.deepEqual(c.rel(), []);
});

test("a window that is gone for a moment doesn't stop what plays", async () => {
  const b = box({ christmas: ['tree.mp4'] });
  b.now = at(12, 20, 18);
  await b.tick();
  const stops = () => b.mpv.commands.filter((c) => c[0] === 'stop').length;
  const before = stops();
  b.mpv.window = false;
  await b.tick();
  b.mpv.window = true;
  await b.tick();
  assert.equal(b.mpv.playing(), ROOT + '/christmas/tree.mp4');
  assert.equal(stops(), before);
});

test("the box says when the graphics chip isn't used", () => {
  const { watchDrawing } = require('../mpv.js');
  const { PassThrough } = require('stream');
  const logs = [];
  const written = [];
  const child = { stdout: new PassThrough(), stderr: new PassThrough() };
  watchDrawing(child, { log: (m) => logs.push(m), write: (text) => written.push(text) });
  child.stdout.write('[vo/gpu/wayland] Suspected softw');
  child.stdout.write('are renderer or indirect context.\n');
  child.stderr.write('something else\n');
  child.stdout.write('[vo/gpu/wayland] Suspected software renderer or indirect context.\n');
  return new Promise((r) => setImmediate(r)).then(() => {
    assert.deepEqual(logs, ["WARNING: The player isn't using the graphics chip."]);
    assert.equal(written.join('').split('\n').length, 4, 'what mpv says is still in the log');
  });
});

// ---- Photos ----

const { mpvArgs } = require('../mpv.js');

test('the box starts the screen before the player', async () => {
  const { startAll } = require('../player.js');
  const did = [];
  const child = new FakeChild();
  const exits = [];
  const screen = { child: new FakeChild(), lastWords: () => [], start: (command, args) => { did.push([command, args]); return child; } };
  const all = await startAll(config, {
    startScreen: async (how) => { did.push(['screen', how.rotate]); return screen; },
    connect: async (socket) => { did.push(['connect', socket]); return 'mpv'; },
    log: () => {}, exit: (code) => exits.push(code), write: () => {},
  });
  assert.deepEqual([all.screen, all.mpv], [screen, 'mpv']);
  assert.deepEqual(did.map((d) => d[0]), ['screen', 'mpv', 'connect']);
  assert.equal(did[0][1], config.box.rotate, 'turned from the start');
  const args = did[1][1];
  for (const a of ['--fullscreen', '--force-window=yes', '--vo=gpu', '--gpu-context=wayland']) assert.ok(args.includes(a), a + ' of ' + args.join(' '));
  assert.ok(!args.some((a) => a.startsWith('--video-rotate')), 'mpv turns nothing itself');
  // Either one ending ends the box.
  assert.deepEqual(exits, []);
  screen.child.exit(1);
  assert.deepEqual(exits, [1]);
  child.exit(1);
  assert.deepEqual(exits, [1, 1]);
});

test('the box shows each photo for 10 seconds', () => {
  const args = mpvArgs(config.box, config);
  assert.ok(args.includes('--image-display-duration=10'), args.join(' '));
  for (const a of ['--keepaspect=yes', '--panscan=1', '--background=color', '--background-color=#000000']) {
    assert.ok(args.includes(a), 'mpv gets ' + a);
  }
});

test('the box sends each picture to the TV as soon as it is drawn', () => {
  // A still photo is drawn once or twice; with frames queued behind each
  // other it could wait unseen until later frames pushed it out.
  assert.ok(mpvArgs(config.box, config).includes('--swapchain-depth=1'));
});

test('the box decodes HEVC in hardware and H.264 in software', () => {
  const args = mpvArgs(config.box, config);
  assert.ok(args.includes('--hwdec=drm'), args.join(' '));
  assert.ok(args.includes('--hwdec-codecs=hevc'), args.join(' '));
  assert.ok(!args.includes('--hwdec=no'));
});

test('each photo fills the screen and each video is fitted whole', async () => {
  const b = box({ photos: ['00001-a.jpg', '00002-b.mp4', '00003-c.png'] });
  b.files[ROOT + '/override.json'] = JSON.stringify({ filters: ['Ours'], setAt: +at(10, 20, 17), expires: null, untilCleared: true });
  await b.tick();
  const queued = b.mpv.entries.map((e) => [e.filename.split('/').pop(), e.options]);
  assert.deepEqual(queued, [['00001-a.jpg', 'panscan=1.0'], ['00002-b.mp4', 'panscan=0'], ['00003-c.png', 'panscan=1.0']]);
});

test('a photo stored mirrored is corrected as it loads', async () => {
  const b = box({ photos: ['00001-mirrored.jpg', '00002-a.jpg'] });
  b.files[ROOT + '/override.json'] = JSON.stringify({ filters: ['Ours'], setAt: +at(10, 20, 17), expires: null, untilCleared: true });
  await b.tick();
  const queued = b.mpv.entries.map((e) => [e.filename.split('/').pop(), e.options]);
  assert.deepEqual(queued.slice(0, 2), [
    ['00001-mirrored.jpg', 'panscan=1.0,vf=%13%lavfi=[vflip]'],
    ['00002-a.jpg', 'panscan=1.0'],
  ]);
});

test('a photo too big for the box\'s graphics is shrunk as it loads', async () => {
  const b = box({ photos: ['00001-huge.jpg', '00002-a.jpg', '00003-b.mp4'] });
  b.files[ROOT + '/override.json'] = JSON.stringify({ filters: ['Ours'], setAt: +at(10, 20, 17), expires: null, untilCleared: true });
  await b.tick();
  const queued = b.mpv.entries.map((e) => [e.filename.split('/').pop(), e.options]);
  assert.deepEqual(queued, [
    ['00001-huge.jpg', 'panscan=1.0,vf=%60%lavfi=[scale=4096:4096:force_original_aspect_ratio=decrease]'],
    ['00002-a.jpg', 'panscan=1.0'],
    ['00003-b.mp4', 'panscan=0'],
  ]);
});

test('a square photo plays either way, shown whole', async () => {
  const b = box({ photos: ['00001-square.png', '00002-broken.jpg', '00003-wide.jpg', '00004-tall.jpg'] });
  b.files[ROOT + '/override.json'] = JSON.stringify({ filters: ['Ours'], setAt: +at(10, 20, 17), expires: null, untilCleared: true });
  await b.tick();
  const queued = b.mpv.entries.map((e) => [e.filename.split('/').pop(), e.options]);
  assert.deepEqual(queued, [['00001-square.png', 'panscan=0'], ['00004-tall.jpg', 'panscan=1.0'], ['00001-square.png', 'panscan=0']],
    'square plays, shown whole; broken (unmeasurable) and wide do not');
  await b.tick();
  const left = b.logs.filter((l) => l.startsWith('WARNING: Leaving out 00002-broken.jpg in Ours: it can\'t be measured. Set its orientation to play it.'));
  assert.equal(left.length, 1, b.logs.join('\n'));
  b.files[ROOT + '/screen.json'] = JSON.stringify({ orientation: 'landscape' });
  await b.tick();
  assert.ok(b.rel().includes('photos/00003-wide.jpg') && b.rel().includes('photos/00001-square.png'), b.rel().join(' '));
  assert.ok(!b.rel().includes('photos/00002-broken.jpg'), b.rel().join(' '));
});

test('an item that can\'t be measured plays once its orientation is set', async () => {
  const b = box({ photos: ['00001-broken.jpg', '00002-wide.jpg'] });
  b.files[ROOT + '/override.json'] = JSON.stringify({ filters: ['Ours'], setAt: +at(10, 20, 17), expires: null, untilCleared: true });
  await b.tick();
  await b.tick();
  assert.deepEqual(b.rel(), [], 'portrait TV: the wide photo does not fit, the broken one is left out');
  const left = b.logs.filter((l) => l === "WARNING: Leaving out 00001-broken.jpg in Ours: it can't be measured. Set its orientation to play it.");
  assert.equal(left.length, 1, b.logs.join('\n'));
  setOrientations(b, { '00001-broken.jpg': 'portrait' });
  await b.tick();
  assert.deepEqual(b.rel(), ['photos/00001-broken.jpg']);
});

test('only items the TV\'s shape play', async () => {
  const b = box({ photos: ['00001-tall.jpg', '00002-tall.mp4', '00003-wide.jpg', '00004-wide.mp4'] });
  b.files[ROOT + '/override.json'] = JSON.stringify({ filters: ['Ours'], setAt: +at(10, 20, 17), expires: null, untilCleared: true });
  await b.tick();
  assert.deepEqual(b.rel(), ['photos/00001-tall.jpg', 'photos/00002-tall.mp4', 'photos/00001-tall.jpg']);
  b.files[ROOT + '/screen.json'] = JSON.stringify({ orientation: 'landscape' });
  await b.tick();
  assert.equal(b.mpv.playing(), ROOT + '/photos/00003-wide.jpg');
  assert.deepEqual(b.rel(), ['photos/00003-wide.jpg', 'photos/00004-wide.mp4', 'photos/00003-wide.jpg']);
});

test('a set orientation decides which way an item plays', async () => {
  const b = box({ photos: ['00001-tall.jpg', '00002-wide.mp4', '00003-wide.png', '00004-wide.jpg'] });
  setOrientations(b, { '00002-wide.mp4': 'portrait', '00003-wide.png': 'portrait' });
  b.files[ROOT + '/override.json'] = JSON.stringify({ filters: ['Ours'], setAt: +at(10, 20, 17), expires: null, untilCleared: true });
  await b.tick();
  const queued = b.mpv.entries.map((e) => [e.filename.split('/').pop(), e.options]);
  assert.deepEqual(queued, [['00001-tall.jpg', 'panscan=1.0'], ['00002-wide.mp4', 'panscan=0'], ['00003-wide.png', 'panscan=0']], 'the wide ones whole');
  b.files[ROOT + '/screen.json'] = JSON.stringify({ orientation: 'landscape' });
  await b.tick();
  assert.deepEqual(b.rel(), ['photos/00004-wide.jpg'], 'only the last while landscape');
});

test('with nothing the TV\'s shape, the screen is black', async () => {
  const b = box({ photos: ['00001-a.jpg', '00002-b.mp4'] });
  b.files[ROOT + '/override.json'] = JSON.stringify({ filters: ['Ours'], setAt: +at(10, 20, 17), expires: null, untilCleared: true });
  await b.tick();
  assert.equal(b.mpv.playing(), ROOT + '/photos/00001-a.jpg', 'portrait TV: the portrait items play');
  b.files[ROOT + '/screen.json'] = JSON.stringify({ orientation: 'landscape' });
  for (let i = 0; i < 4; i++) await b.tick();
  assert.equal(b.mpv.playing(), null, 'turned landscape: black');
  assert.deepEqual(b.rel(), []);
  const said = b.logs.filter((l) => l === 'Nothing in Ours is landscape. Showing black until something is, or the TV is turned back.');
  assert.equal(said.length, 1, b.logs.join('\n'));
  b.files[ROOT + '/screen.json'] = JSON.stringify({ orientation: 'portrait' });
  await b.tick();
  assert.equal(b.mpv.playing(), ROOT + '/photos/00001-a.jpg', 'turned back: playing again');
});

test('the box turns the picture when the TV is turned to landscape', async () => {
  const b = box({ photos: ['00001-tall.jpg', '00002-wide.jpg'] });
  b.files[ROOT + '/override.json'] = JSON.stringify({ filters: ['Ours'], setAt: +at(10, 20, 17), expires: null, untilCleared: true });
  await b.tick();
  const queued = () => b.mpv.entries.map((e) => [e.filename.split('/').pop(), e.options]);
  assert.deepEqual(queued(), [['00001-tall.jpg', 'panscan=1.0,image-display-duration=inf']], 'tall alone, held');
  assert.deepEqual(b.screen.turns, [], 'portrait is how the screen starts');
  b.files[ROOT + '/screen.json'] = JSON.stringify({ orientation: 'landscape' });
  await b.tick();
  assert.equal(b.screen.turned, 0);
  assert.equal(b.mpv.playing(), ROOT + '/photos/00002-wide.jpg', 'tall gave way to wide');
  assert.deepEqual(queued(), [['00002-wide.jpg', 'panscan=1.0,image-display-duration=inf']]);
  assert.ok(b.logs.some((l) => l.startsWith('Screen: landscape')), b.logs.join('\n'));
  b.files[ROOT + '/screen.json'] = JSON.stringify({ orientation: 'portrait' });
  await b.tick();
  assert.equal(b.screen.turned, config.box.rotate);
  assert.equal(b.mpv.playing(), ROOT + '/photos/00001-tall.jpg', 'tall came back');
  assert.equal(b.mpv.entries[0].options, 'panscan=1.0,image-display-duration=inf');
});

test('a box started with the TV landscape turns the picture straight away', async () => {
  const b = box({ photos: ['00001-wide.jpg'] });
  b.files[ROOT + '/screen.json'] = JSON.stringify({ orientation: 'landscape' });
  b.files[ROOT + '/override.json'] = JSON.stringify({ filters: ['Ours'], setAt: +at(10, 20, 17), expires: null, untilCleared: true });
  await b.tick();
  assert.deepEqual(b.turnedBeforePlaying, [0]);
  assert.equal(b.mpv.entries[0].options, 'panscan=1.0,image-display-duration=inf', 'the wide photo fills a landscape TV');
});

test('the box turns the picture over when it is flipped on the website', async () => {
  const b = box({ photos: ['00001-tall.jpg', '00002-tall.jpg'] });
  b.files[ROOT + '/override.json'] = JSON.stringify({ filters: ['Ours'], setAt: +at(10, 20, 17), expires: null, untilCleared: true });
  await b.tick();
  const onScreen = b.mpv.playing();
  const loads = () => b.mpv.commands.filter((c) => c[0] === 'loadfile').length;
  const loaded = loads();
  b.files[ROOT + '/flip.json'] = JSON.stringify({ portrait: true });
  await b.tick();
  assert.equal(b.screen.turned, (config.box.rotate + 180) % 360);
  assert.ok(b.logs.includes('Screen: portrait, turned over (the picture turned ' + (config.box.rotate + 180) % 360 + ' degrees).'), b.logs.join('\n'));
  assert.equal(b.mpv.playing(), onScreen, 'the same item stays on screen');
  assert.equal(loads(), loaded, 'nothing is queued again');
  await b.tick();
  assert.equal(b.screen.turns.length, 1, 'turned once');
  b.files[ROOT + '/flip.json'] = JSON.stringify({ portrait: false });
  await b.tick();
  assert.equal(b.screen.turned, config.box.rotate, 'back the usual way up');
});

test('a box started with the picture flipped turns it over straight away', async () => {
  const b = box({ photos: ['00001-tall.jpg'] });
  b.files[ROOT + '/flip.json'] = JSON.stringify({ portrait: true });
  b.files[ROOT + '/override.json'] = JSON.stringify({ filters: ['Ours'], setAt: +at(10, 20, 17), expires: null, untilCleared: true });
  await b.tick();
  const degrees = (config.box.rotate + 180) % 360;
  assert.deepEqual(b.turnedBeforePlaying, [degrees]);
});

test('a flip for one way of the TV leaves the other alone', async () => {
  const b = box({ photos: ['00001-wide.jpg'] });
  b.files[ROOT + '/flip.json'] = JSON.stringify({ portrait: true });
  b.files[ROOT + '/screen.json'] = JSON.stringify({ orientation: 'landscape' });
  b.files[ROOT + '/override.json'] = JSON.stringify({ filters: ['Ours'], setAt: +at(10, 20, 17), expires: null, untilCleared: true });
  await b.tick();
  assert.equal(b.screen.turned, config.box.landscapeRotate);
  b.files[ROOT + '/flip.json'] = JSON.stringify({ portrait: true, landscape: true });
  await b.tick();
  assert.equal(b.screen.turned, (config.box.landscapeRotate + 180) % 360);
});

test("the box ignores a flip setting it can't read", async () => {
  const b = box({ photos: ['00001-tall.jpg'] });
  b.files[ROOT + '/flip.json'] = 'not json';
  b.files[ROOT + '/override.json'] = JSON.stringify({ filters: ['Ours'], setAt: +at(10, 20, 17), expires: null, untilCleared: true });
  await b.tick();
  await b.tick();
  assert.deepEqual(b.screen.turns, [], 'left as mpv starts, by rotate');
  const said = b.logs.filter((l) => l === "WARNING: Couldn't read " + ROOT + '/flip.json: not turning the picture over.');
  assert.equal(said.length, 1, b.logs.join('\n'));
  assert.equal(b.mpv.playing(), ROOT + '/photos/00001-tall.jpg');
});

test('a lone photo is held on screen, not reloaded', async () => {
  const b = box({ photos: ['00001-a.jpg'] });
  b.files[ROOT + '/override.json'] = JSON.stringify({ filters: ['Ours'], setAt: +at(10, 20, 17), expires: null, untilCleared: true });
  await b.tick();
  const queued = b.mpv.entries.map((e) => [e.filename.split('/').pop(), e.options]);
  assert.deepEqual(queued, [['00001-a.jpg', 'panscan=1.0,image-display-duration=inf']]);
  const loads = () => b.mpv.commands.filter((c) => c[0] === 'loadfile').length;
  await b.tick();
  await b.tick();
  assert.equal(loads(), 1);
  assert.equal(b.mpv.playing(), ROOT + '/photos/00001-a.jpg');
});

test('a held photo gives way when something else is to play', async () => {
  const b = box({ photos: ['00001-a.jpg'] });
  b.files[ROOT + '/override.json'] = JSON.stringify({ filters: ['Ours'], setAt: +at(10, 20, 17), expires: null, untilCleared: true });
  await b.tick();
  b.folders[ROOT + '/photos'].push('00002-b.jpg');
  await b.tick();
  assert.equal(b.mpv.playing(), ROOT + '/photos/00002-b.jpg');
  assert.deepEqual(b.rel(), ['photos/00002-b.jpg', 'photos/00001-a.jpg', 'photos/00002-b.jpg']);
  assert.ok(b.mpv.entries.every((e) => e.options === 'panscan=1.0'), JSON.stringify(b.mpv.entries));
  assert.ok(!b.logs.some((l) => l.startsWith('ERROR')), b.logs.join('\n'));
});

// ---- The tilt switch ----

// A box with a tilt switch on GPIO17, switched on on its website (closed
// while portrait unless `closed` says otherwise), its reading set with
// b.switchTo('open' | 'closed'); b.at(s) ticks at s seconds in. b.reads
// counts the pin reads.
function tiltBox(start = 'closed', saved = { on: true, closed: 'portrait' }) {
  let reading = start;
  const b = box({ photos: ['00001-tall.jpg', '00002-wide.jpg'] }, {
    readTilt: async (gpio) => { assert.equal(gpio, 17); b.reads++; return reading; },
  });
  b.reads = 0;
  if (saved) b.files[ROOT + '/tilt.json'] = JSON.stringify(saved);
  b.files[ROOT + '/override.json'] = JSON.stringify({ filters: ['Ours'], setAt: +at(10, 20, 17), expires: null, untilCleared: true });
  const t0 = +at(10, 20, 18);
  b.switchTo = (r) => { reading = r; };
  b.at = (seconds) => { b.now = new Date(t0 + seconds * 1000); return b.tick(); };
  b.facing = () => (ROOT + '/screen.json' in b.files ? JSON.parse(b.files[ROOT + '/screen.json']).orientation : 'portrait');
  return b;
}

test('the box follows the tilt switch when the TV is turned', async () => {
  const b = tiltBox();
  for (let s = 0; s <= 3; s++) await b.at(s);
  assert.equal(b.facing(), 'portrait');
  b.switchTo('open');
  await b.at(4);
  await b.at(5);
  assert.equal(b.facing(), 'portrait', 'not yet: open for 1 second');
  await b.at(6);
  assert.equal(b.facing(), 'landscape');
  assert.ok(b.logs.includes('Screen: landscape (from the tilt switch).'), b.logs.join('\n'));
  assert.equal(b.screen.turned, 0, 'the picture turned in the same tick');
  b.switchTo('closed');
  for (let s = 7; s <= 9; s++) await b.at(s);
  assert.equal(b.facing(), 'portrait');
  assert.equal(b.screen.turned, config.box.rotate);
});

test('a tilt switch that flickers while the TV turns is ignored until it settles', async () => {
  const b = tiltBox();
  for (let s = 0; s <= 3; s++) await b.at(s);
  b.switchTo('open');
  await b.at(4);
  b.switchTo('closed');
  for (let s = 5; s <= 9; s++) await b.at(s);
  assert.ok(!((ROOT + '/screen.json') in b.files), 'nothing saved');
  assert.deepEqual(b.screen.turns, [], 'not turned');
});

test('the website\'s choice stays until the tilt switch moves', async () => {
  const b = tiltBox();
  for (let s = 0; s <= 3; s++) await b.at(s);
  b.files[ROOT + '/screen.json'] = JSON.stringify({ orientation: 'landscape' }); // Landscape tapped
  for (let s = 4; s <= 10; s++) await b.at(s);
  assert.equal(b.facing(), 'landscape', 'the switch, still closed, leaves it');
  b.switchTo('open');
  for (let s = 11; s <= 13; s++) await b.at(s);
  b.switchTo('closed');
  for (let s = 14; s <= 16; s++) await b.at(s);
  assert.equal(b.facing(), 'portrait', 'it follows the switch once it moves');
});

test('a box with the tilt switch off never reads one', async () => {
  // Nothing saved (as shipped), with the pin reading open as an unwired one does.
  const b = tiltBox('open', null);
  for (let s = 0; s < 5; s++) await b.at(s);
  assert.equal(b.reads, 0);
  assert.equal(b.facing(), 'portrait', 'the TV stays portrait');
  // Saved off: the same.
  const c = tiltBox('open', { on: false, closed: 'portrait' });
  for (let s = 0; s < 5; s++) await c.at(s);
  assert.equal(c.reads, 0);
  // Saved but unreadable: off, said once.
  const d = tiltBox('open', null);
  d.files[ROOT + '/tilt.json'] = 'not json';
  for (let s = 0; s < 5; s++) await d.at(s);
  assert.equal(d.reads, 0);
  const said = d.logs.filter((l) => l === "WARNING: Couldn't read " + ROOT + '/tilt.json: not reading a tilt switch.');
  assert.equal(said.length, 1, d.logs.join('\n'));
});

test('the box follows the tilt switch as soon as it is switched on', async () => {
  const b = tiltBox('open', null);
  for (let s = 0; s <= 3; s++) await b.at(s);
  assert.equal(b.facing(), 'portrait');
  b.files[ROOT + '/tilt.json'] = JSON.stringify({ on: true, closed: 'portrait' });
  await b.at(4);
  await b.at(5);
  assert.equal(b.facing(), 'portrait', 'not before it has read open for 2 seconds');
  await b.at(6);
  assert.equal(b.facing(), 'landscape', 'open, so landscape');
  // Switched off: no more reads, and the TV stays as the website says.
  b.files[ROOT + '/tilt.json'] = JSON.stringify({ on: false, closed: 'portrait' });
  const reads = b.reads;
  b.files[ROOT + '/screen.json'] = JSON.stringify({ orientation: 'portrait' });
  b.switchTo('closed');
  for (let s = 7; s <= 12; s++) await b.at(s);
  assert.equal(b.reads, reads, 'not read while off');
  assert.equal(b.facing(), 'portrait');
});

test('a tilt switch that reads the wrong way round is followed the other way', async () => {
  const b = tiltBox('closed', { on: true, closed: 'landscape' });
  for (let s = 0; s <= 3; s++) await b.at(s);
  assert.equal(b.facing(), 'landscape', 'closed is landscape');
  b.switchTo('open');
  for (let s = 4; s <= 7; s++) await b.at(s);
  assert.equal(b.facing(), 'portrait');
  // Told it's the usual way round, while it stays open: followed afresh.
  b.files[ROOT + '/tilt.json'] = JSON.stringify({ on: true, closed: 'portrait' });
  for (let s = 8; s <= 11; s++) await b.at(s);
  assert.equal(b.facing(), 'landscape', 'open is landscape now');
});

test('a tilt switch that can\'t be read is logged once', async () => {
  const b = box({ photos: ['00001-a.jpg'] }, { readTilt: async () => { throw new Error('spawn gpioget ENOENT'); } });
  b.files[ROOT + '/tilt.json'] = JSON.stringify({ on: true, closed: 'portrait' });
  for (let s = 0; s < 5; s++) { b.now = new Date(+at(10, 20, 18) + s * 1000); await b.tick(); }
  const warnings = b.logs.filter((l) => l.startsWith("WARNING: Couldn't read the tilt switch on GPIO17: "));
  assert.equal(warnings.length, 1, b.logs.join('\n'));
  assert.ok(!((ROOT + '/screen.json') in b.files));
});

// The box playing Photos, with its website wired to it as on the box.
async function photosPlaying() {
  const b = box({ photos: ['00001-a.jpg', '00002-b.mp4', '00003-c.png'] });
  b.files[ROOT + '/override.json'] = JSON.stringify({ filters: ['Ours'], setAt: +at(10, 20, 17), expires: null, untilCleared: true });
  await b.tick();
  const { createWebsite } = require('../website.js');
  const site = createWebsite({
    config, videoRoot: ROOT, now: () => b.now, log: (m) => b.logs.push(m),
    readText: (p) => (p in b.files ? b.files[p] : null),
    writeText: (p, t) => { b.files[p] = t; },
    removeFile: (p) => {
      delete b.files[p];
      b.folders[ROOT + '/photos'] = b.folders[ROOT + '/photos'].filter((n) => ROOT + '/photos/' + n !== p);
    },
    listFolder: (p) => (p in b.folders ? b.folders[p].slice() : null),
    fileSize: () => 1,
    readTail: () => null,
    startSync: () => true,
    freeBytes: () => 0,
    beforeRemove: (p) => b.player.dropFile(p),
    filtersChanged: b.player.refilter,
    renamed: b.player.renamed,
  });
  b.ask = async (path, body) => {
    const r = await site.handle({ method: body ? 'POST' : 'GET', path, headers: {}, body: JSON.stringify(body) });
    assert.equal(r.status, 200, r.body);
    return JSON.parse(r.body);
  };
  b.remove = (name) => site.handle({
    method: 'POST', path: '/api/uploads/remove', headers: {}, body: JSON.stringify({ name }),
  });
  return b;
}

test('removing the upload on screen moves on to the next', async () => {
  const b = await photosPlaying();
  assert.equal(b.mpv.playing(), ROOT + '/photos/00001-a.jpg');
  const r = await b.remove('00001-a.jpg');
  assert.equal(r.status, 200, r.body);
  assert.equal(b.mpv.playing(), ROOT + '/photos/00002-b.mp4');
  assert.equal(b.rel()[0], 'photos/00002-b.mp4');
  assert.ok(!b.rel().includes('photos/00001-a.jpg'), b.rel().join(' '));
  await b.tick();
  assert.ok(!b.logs.some((l) => l.startsWith('ERROR')), b.logs.join('\n'));
});

test('removing a queued upload takes it out of the queue', async () => {
  const b = await photosPlaying();
  const r = await b.remove('00002-b.mp4');
  assert.equal(r.status, 200, r.body);
  assert.equal(b.mpv.playing(), ROOT + '/photos/00001-a.jpg');
  assert.ok(!b.rel().includes('photos/00002-b.mp4'), b.rel().join(' '));
  await b.tick();
  assert.ok(!b.rel().includes('photos/00002-b.mp4'), b.rel().join(' '));
  assert.ok(!b.logs.some((l) => l.startsWith('ERROR')), b.logs.join('\n'));
});

test('renaming a playlist that is picked keeps it on', async () => {
  const b = await photosPlaying();
  b.mpv.finish();
  await b.tick();
  const { filters, version } = await b.ask('/api/filters');
  const [before, loads] = [b.rel(), b.mpv.commands.length];
  await b.ask('/api/filters', { version, filters: filters.map((f) => (f.name === 'Ours' ? { name: 'Kids', was: 'Ours' } : { name: f.name, github: f.github })) });
  assert.deepEqual(JSON.parse(b.files[ROOT + '/override.json']), { filters: ['Kids'], setAt: +at(10, 20, 17), expires: null, untilCleared: true });
  await b.tick();
  assert.equal(b.files[ROOT + '/status'], 'Kids (override until cleared)\n');
  assert.deepEqual(b.rel(), before, 'what is on goes on');
  assert.ok(!b.mpv.commands.slice(loads).some((c) => c[0] === 'stop'), 'never black');
  assert.ok(!b.logs.some((l) => l.startsWith('Ending') || l.startsWith('ERROR')), b.logs.join('\n'));
});

// ---- Filters changing while a filter plays ----

// The box playing Family: uploads a, b, c, those given ticked in it.
async function familyPlaying(ticked) {
  const b = box({ photos: ['00001-a.jpg', '00002-b.jpg', '00003-c.jpg'] });
  b.files[ROOT + '/override.json'] = JSON.stringify({ filters: ['Family'], setAt: +at(10, 20, 17), expires: null, untilCleared: true });
  b.holds = (names) => {
    b.files[ROOT + '/filters.json'] = JSON.stringify({ without_tags: true, filters: [{ name: 'Family', items: names.map((n) => 'photos/' + n), schedule: [] }] });
  };
  b.holds(ticked);
  await b.tick();
  b.refilter = () => b.player.refilter();
  return b;
}

test('putting an item in the playlist that plays queues it in its place', async () => {
  const b = await familyPlaying(['00001-a.jpg', '00003-c.jpg']);
  assert.deepEqual(b.rel(), ['photos/00001-a.jpg', 'photos/00003-c.jpg', 'photos/00001-a.jpg']);
  b.holds(['00001-a.jpg', '00002-b.jpg', '00003-c.jpg']);
  await b.refilter();
  assert.equal(b.mpv.playing(), ROOT + '/photos/00001-a.jpg');
  assert.deepEqual(b.rel(), ['photos/00001-a.jpg', 'photos/00002-b.jpg', 'photos/00003-c.jpg']);
});

test('taking out the item on screen moves on to the next item', async () => {
  const b = await familyPlaying(['00001-a.jpg', '00002-b.jpg', '00003-c.jpg']);
  const stops = () => b.mpv.commands.filter((c) => c[0] === 'stop').length;
  const before = stops();
  b.holds(['00002-b.jpg', '00003-c.jpg']);
  await b.refilter();
  assert.equal(b.mpv.playing(), ROOT + '/photos/00002-b.jpg');
  assert.deepEqual(b.rel(), ['photos/00002-b.jpg', 'photos/00003-c.jpg', 'photos/00002-b.jpg']);
  assert.equal(stops(), before, 'mpv was never stopped (no black gap)');
  await b.tick();
  assert.ok(!b.logs.some((l) => l.startsWith('ERROR')), b.logs.join('\n'));
});

test('taking out the last item on screen goes round to the first', async () => {
  const b = await familyPlaying(['00001-a.jpg', '00002-b.jpg', '00003-c.jpg']);
  b.mpv.finish(); b.mpv.finish(); // c, the last, on screen
  await b.tick();
  assert.equal(b.mpv.playing(), ROOT + '/photos/00003-c.jpg');
  b.holds(['00001-a.jpg', '00002-b.jpg']);
  await b.refilter();
  assert.equal(b.mpv.playing(), ROOT + '/photos/00001-a.jpg');
  assert.ok(!b.rel().includes('photos/00003-c.jpg'), b.rel().join(' '));
});

test('taking everything out while a playlist plays shows black and says so once', async () => {
  const b = await familyPlaying(['00001-a.jpg', '00002-b.jpg']);
  b.holds([]);
  await b.refilter();
  await b.tick();
  await b.tick();
  assert.equal(b.mpv.playing(), null);
  const none = 'Nothing in Family yet. Showing black until something is.';
  assert.equal(b.logs.filter((l) => l === none).length, 1, b.logs.join('\n'));
});

test('putting an item in while a playlist shows black starts it at once', async () => {
  const b = await familyPlaying([]);
  assert.equal(b.mpv.playing(), null);
  b.holds(['00002-b.jpg']);
  await b.refilter();
  assert.equal(b.mpv.playing(), ROOT + '/photos/00002-b.jpg');
});

test('an orientation is changed while its playlist plays', async () => {
  const b = box({ photos: ['00001-tall.jpg', '00002-wide.jpg'] });
  b.files[ROOT + '/override.json'] = JSON.stringify({ filters: ['Ours'], setAt: +at(10, 20, 17), expires: null, untilCleared: true });
  await b.tick();
  assert.deepEqual(b.rel(), ['photos/00001-tall.jpg']);
  setOrientations(b, { '00002-wide.jpg': 'portrait' });
  await b.player.refilter();
  assert.ok(b.rel().includes('photos/00002-wide.jpg'), b.rel().join(' '));
  while (b.mpv.playing() !== ROOT + '/photos/00002-wide.jpg') { b.mpv.finish(); await b.tick(); }
  const stops = () => b.mpv.commands.filter((c) => c[0] === 'stop').length;
  const before = stops();
  setOrientations(b, {});
  await b.player.refilter();
  assert.equal(b.mpv.playing(), ROOT + '/photos/00001-tall.jpg');
  assert.ok(!b.rel().includes('photos/00002-wide.jpg'), b.rel().join(' '));
  assert.equal(stops(), before, 'never black');
});

test("changing playlists that aren't playing leaves the queue as it was", async () => {
  const b = box({ halloween: ['fuzzy.mp4'], photos: ['00001-a.jpg'] });
  await b.tick(); // Halloween kid, scheduled
  const before = b.rel();
  b.files[ROOT + '/filters.json'] = JSON.stringify({ filters: [{ name: 'Family', items: ['photos/00001-a.jpg'], schedule: [] }] });
  await b.player.refilter();
  assert.deepEqual(b.rel(), before);
});

// ---- The address code ----

// A box playing the uploads a and b, at the address `b.address` (null: none).
// The codes it makes are listed in `b.made`.
async function codeBox(more = {}, photos = ['00001-a.jpg', '00002-b.jpg']) {
  const state = { address: '10.0.0.25' };
  const made = [];
  const b = box({ photos }, Object.assign({
    readAddress: () => state.address,
    makeAddressCode: async (url, maxSize) => { made.push([url, maxSize]); return { size: 116, stride: 464, pixels: Buffer.from(url) }; },
  }, more));
  b.made = made;
  b.setAddress = (a) => { state.address = a; };
  b.files[ROOT + '/override.json'] = JSON.stringify({ filters: ['Ours'], setAt: +at(10, 20, 17), expires: null, untilCleared: true });
  b.later = (seconds) => { b.now = new Date(b.now.getTime() + seconds * 1000); };
  b.overlay = () => b.mpv.overlays[1] || null;
  b.adds = 0;
  const command = b.mpv.command.bind(b.mpv);
  b.mpv.command = (name, ...rest) => { if (name === 'overlay-add') b.adds++; return command(name, ...rest); };
  b.state = () => JSON.parse(b.files['/run/tvbox/address-code.json'] || 'null');
  return b;
}

test('the address code stays up while items play', async () => {
  const b = await codeBox();
  await b.tick(); // a starts
  assert.deepEqual(b.made, [['http://10.0.0.25/chat', 120]]);
  assert.equal(b.files['/run/tvbox/address-code.bgra'].toString(), 'http://10.0.0.25/chat');
  assert.deepEqual(b.overlay(), [1080 - 116 - 24, 1920 - 116 - 24, '/run/tvbox/address-code.bgra', 0, 'bgra', 116, 116, 464]);
  assert.deepEqual(b.state(), { showing: true, x: 940, y: 1780, size: 116, width: 1080, height: 1920, url: 'http://10.0.0.25/chat' });
  const started = [];
  for (let s = 1; s <= 60; s++) {
    b.later(1);
    if (s % 10 === 0) { b.mpv.finish(); started.push(b.mpv.playing()); }
    await b.tick();
    assert.ok(b.overlay(), 'up at ' + s + ' s');
  }
  assert.ok(started.includes(ROOT + '/photos/00002-b.jpg') && started.includes(ROOT + '/photos/00001-a.jpg'), 'a and b took turns');
  assert.equal(b.adds, 1, 'drawn once, not again as each item starts');
  assert.equal(b.made.length, 1, 'made once');
  assert.equal(b.logs.filter((l) => l === 'Address code: http://10.0.0.25/chat').length, 1, b.logs.join('\n'));
});

test('the address code follows a new address', async () => {
  const b = await codeBox();
  await b.tick();
  b.setAddress('10.0.0.31');
  b.mpv.finish();
  await b.tick();
  assert.deepEqual(b.made.map((m) => m[0]), ['http://10.0.0.25/chat', 'http://10.0.0.31/chat']);
  assert.equal(b.files['/run/tvbox/address-code.bgra'].toString(), 'http://10.0.0.31/chat');
  assert.equal(b.state().url, 'http://10.0.0.31/chat');
});

test('no address code without an address or when switched off', async () => {
  const b = await codeBox();
  b.setAddress(null);
  await b.tick();
  assert.equal(b.overlay(), null);
  assert.deepEqual(b.made, []);
  b.setAddress('10.0.0.25');
  b.files[ROOT + '/address-code.json'] = JSON.stringify({ show: false });
  b.mpv.finish();
  await b.tick();
  assert.equal(b.overlay(), null);
  // Switched back on: within a second, with the same item on screen, and staying.
  b.files[ROOT + '/address-code.json'] = JSON.stringify({ show: true });
  const onScreen = b.mpv.playing();
  b.later(1);
  await b.tick();
  assert.ok(b.overlay(), 'back within a second');
  assert.equal(b.mpv.playing(), onScreen);
  for (let i = 0; i < 5; i++) { b.later(1); await b.tick(); assert.ok(b.overlay(), 'stays up'); }
  // Switched off while up: taken away at the next tick.
  b.files[ROOT + '/address-code.json'] = JSON.stringify({ show: false });
  await b.tick();
  assert.equal(b.overlay(), null);
  // qrencode missing: no code, and a warning once.
  const c = await codeBox({ makeAddressCode: async () => { throw new Error('spawn qrencode ENOENT'); } });
  await c.tick();
  c.mpv.finish();
  await c.tick();
  assert.equal(c.overlay(), null);
  assert.equal(c.logs.filter((l) => l === "WARNING: Couldn't make the address code: spawn qrencode ENOENT").length, 1, c.logs.join('\n'));
});

test('no address code on a black screen chosen on the website or by the schedule', async () => {
  const b = await codeBox();
  await b.tick();
  assert.ok(b.overlay());
  b.files[ROOT + '/override.json'] = JSON.stringify({ black: true, setAt: +b.now, expires: null, untilCleared: true });
  await b.tick();
  assert.equal(b.mpv.playing(), null);
  assert.equal(b.overlay(), null, 'black picked by hand');
  assert.equal(b.state().showing, false);
  for (let s = 0; s < 5; s++) { b.later(1); await b.tick(); assert.equal(b.overlay(), null, 'stays dark'); }
  // Nothing scheduled: dark too.
  const c = await codeBox();
  await c.tick();
  assert.ok(c.overlay());
  delete c.files[ROOT + '/override.json'];
  c.files[ROOT + '/github-filters.json'] = JSON.stringify({ filters: [] });
  await c.tick();
  assert.equal(c.mpv.playing(), null);
  assert.equal(c.overlay(), null, 'nothing scheduled');
});

test('the address code stays up on a dark screen when the box is set to', async () => {
  const b = await codeBox();
  b.files[ROOT + '/address-code.json'] = JSON.stringify({ show: true, onDark: true });
  delete b.files[ROOT + '/override.json'];
  b.files[ROOT + '/github-filters.json'] = JSON.stringify({ filters: [] });
  await b.tick(); // nothing scheduled
  assert.equal(b.mpv.playing(), null);
  assert.deepEqual(b.overlay(), [1080 - 116 - 24, 1920 - 116 - 24, '/run/tvbox/address-code.bgra', 0, 'bgra', 116, 116, 464], 'up on the dark screen');
  assert.equal(b.state().url, 'http://10.0.0.25/chat');
  assert.deepEqual(await b.player.snapshot(), { black: 'The TV is black except for its QR code: nothing is on now.' });
  // Black picked by hand: still up, never redrawn.
  b.files[ROOT + '/override.json'] = JSON.stringify({ black: true, setAt: +b.now, expires: null, untilCleared: true });
  for (let s = 0; s < 10; s++) { b.later(1); await b.tick(); assert.ok(b.overlay(), 'up at ' + s); }
  assert.equal(b.adds, 1, 'drawn once');
  // Turned: the new corner straight away.
  b.files[ROOT + '/screen.json'] = JSON.stringify({ orientation: 'landscape' });
  await b.tick();
  if (!b.overlay()) { b.later(1); await b.tick(); }
  assert.deepEqual(b.overlay().slice(0, 2), [1920 - 116 - 24, 1080 - 116 - 24], 'landscape corner');
  // Switched off: gone.
  b.files[ROOT + '/address-code.json'] = JSON.stringify({ show: false, onDark: true });
  b.later(1);
  await b.tick();
  assert.equal(b.overlay(), null);
});

test('the address code stays up on a black screen when nothing fits', async () => {
  // Turning the TV with nothing its shape: black, and the code back in the new corner straight away.
  const b = await codeBox();
  await b.tick();
  b.files[ROOT + '/screen.json'] = JSON.stringify({ orientation: 'landscape' });
  await b.tick();
  assert.equal(b.mpv.playing(), null, 'black: the uploads are portrait');
  if (!b.overlay()) { b.later(1); await b.tick(); }
  assert.deepEqual(b.overlay().slice(0, 2), [1920 - 116 - 24, 1080 - 116 - 24], 'landscape: the new corner');
  const adds = b.adds;
  for (let s = 0; s < 10; s++) { b.later(1); await b.tick(); assert.ok(b.overlay(), 'up at ' + s + ' s'); }
  assert.equal(b.adds, adds, 'not drawn again while black');
  // A new address while black: drawn again for it.
  b.setAddress('10.0.0.31');
  b.later(1);
  await b.tick();
  assert.equal(b.state().url, 'http://10.0.0.31/chat');
  // No address: taken away.
  b.setAddress(null);
  b.later(1);
  await b.tick();
  assert.equal(b.overlay(), null);
  // Another TV, of another size: drawn again in its corner.
  const t = await codeBox();
  await t.tick();
  t.screen.panel = { width: 3840, height: 2160 };
  t.later(5);
  await t.tick();
  assert.deepEqual(t.overlay().slice(0, 2), [2160 - 116 - 24, 3840 - 116 - 24]);
  // Turned while the screen doesn't answer: the shape it must have now.
  const u = await codeBox();
  await u.tick();
  u.files[ROOT + '/screen.json'] = JSON.stringify({ orientation: 'landscape' });
  u.screen.lookError = "sway didn't answer";
  for (let i = 0; i < 3; i++) { await u.tick(); u.later(1); }
  assert.deepEqual(u.overlay().slice(0, 2), [1920 - 116 - 24, 1080 - 116 - 24]);
  // Every upload removed (nothing to play): black, and the code up from the first tick.
  const c = await codeBox({}, []);
  await c.tick();
  assert.equal(c.mpv.playing(), null);
  assert.ok(c.overlay(), 'up with nothing to play');
  assert.equal(c.state().url, 'http://10.0.0.25/chat');
});

// A box with the code on, playing `filters` (the first picked by hand):
// each a filter of the upload a and its websites. Pages are pictures
// /run/tvbox/web/page-N.png. `b.on()` says what is on screen: 'a' or a page.
async function pageCodeBox(filters) {
  let n = 0;
  const b = await codeBox({
    webshot: async () => { const file = '/run/tvbox/web/page-' + (++n) + '.png'; b.files[file] = 'png'; return file; },
  }, ['00001-a.jpg']);
  b.files[ROOT + '/filters.json'] = JSON.stringify({ filters: filters.map((f) => Object.assign({ uploads_after: 0, schedule: [] }, f)) });
  b.files[ROOT + '/override.json'] = JSON.stringify({ filters: filters.map((f) => f.name), setAt: +b.now, expires: null, untilCleared: true });
  b.on = () => { const p = b.mpv.playing() || ''; return p.endsWith('/00001-a.jpg') ? 'a' : p.includes('/web/') ? 'page' : p; };
  // Ticks (finishing what is on screen) until `what` comes on.
  b.until = async (what) => {
    for (let i = 0; i < 20; i++) {
      if (b.on() === what) return;
      b.later(1); b.mpv.finish(); await b.tick();
    }
    assert.fail('never showed ' + what + ': ' + b.mpv.playing());
  };
  return b;
}
const SIGN = 'https://example.com/sign';
const NEWS = 'https://example.com/news';

test('the address code steps aside for a page that hides it', async () => {
  const b = await pageCodeBox([{ name: 'Cafe', websites: [{ url: SIGN, refreshMinutes: 5, hideAddressCode: true }] }]);
  await b.tick();
  await b.tick(); // the page's picture is taken and queued
  await b.until('a');
  assert.ok(b.overlay(), 'up while a plays');
  await b.until('page');
  assert.equal(b.overlay(), null, 'taken away when the page comes on');
  assert.deepEqual(b.state(), { showing: false });
  for (let i = 0; i < 3; i++) { b.later(1); await b.tick(); assert.equal(b.overlay(), null, 'stays away while the page shows'); }
  const adds = b.adds;
  await b.until('a');
  assert.ok(b.overlay(), 'drawn again when a starts');
  assert.equal(b.adds, adds + 1);
  assert.equal(b.state().showing, true);
});

test("a page that doesn't hide the address code keeps it", async () => {
  const b = await pageCodeBox([{ name: 'Cafe', websites: [{ url: NEWS, refreshMinutes: 5 }] }]);
  await b.tick();
  await b.tick();
  await b.until('a');
  await b.until('page');
  assert.ok(b.overlay(), 'up over the page');
  await b.until('a');
  assert.ok(b.overlay());
  assert.equal(b.adds, 1, 'drawn only once');
});

test('a page shown with another playlist that hides it', async () => {
  const b = await pageCodeBox([
    { name: 'Morning', websites: [{ url: SIGN, refreshMinutes: 5 }] },
    { name: 'Cafe', websites: [{ url: SIGN, refreshMinutes: 5, hideAddressCode: true }] },
  ]);
  await b.tick();
  await b.tick(); // the page's picture is taken and queued
  await b.until('a');
  assert.ok(b.overlay());
  await b.until('page');
  assert.equal(b.overlay(), null, 'taken away: Cafe hides it');
});

// ---- A picture of the TV ----

test('the box takes a picture of what is on the TV', async () => {
  const b = box({ halloween: ['fuzzy.mp4', 'wide.mp4'] });
  await b.tick();
  const shot = async () => { const { jpeg, turned } = await b.player.snapshot(); return [jpeg.toString(), turned]; };
  assert.deepEqual(await shot(), ['the TV 1080x1920', 0], 'taller than wide');
  b.files[ROOT + '/screen.json'] = JSON.stringify({ orientation: 'landscape' });
  await b.tick();
  assert.deepEqual(await shot(), ['the TV 1920x1080', 0]);
  b.files[ROOT + '/screen.json'] = JSON.stringify({ orientation: 'portrait' });
  b.files[ROOT + '/flip.json'] = JSON.stringify({ portrait: true, landscape: false });
  await b.tick();
  assert.deepEqual(await shot(), ['the TV 1080x1920', 0], 'upright when turned over too');
  // Two askers at once: one after the other.
  const real = b.screen.picture.bind(b.screen);
  let taking = 0;
  b.screen.picture = async () => { assert.equal(++taking, 1); await new Promise((r) => setImmediate(r)); taking--; return real(); };
  await Promise.all([shot(), shot()]);
});

test("no picture of the TV when mpv can't take one", async () => {
  const b = box({ halloween: ['fuzzy.mp4'] });
  await b.tick();
  b.screen.pictureError = "grim didn't finish in 5 seconds";
  assert.equal(await b.player.snapshot(), null);
  assert.ok(b.logs.includes("WARNING: Couldn't take a picture of the TV: grim didn't finish in 5 seconds"), b.logs.join('\n'));
});

test('a black TV has no picture, and that is not a fault', async () => {
  const b = box({ halloween: ['fuzzy.mp4'] });
  assert.equal(await b.player.snapshot().then((s) => s && s.black), undefined, 'not before the box knows what to show');
  await b.tick();
  assert.ok((await b.player.snapshot()).jpeg);
  b.files[ROOT + '/override.json'] = JSON.stringify({ black: true, setAt: 0, untilCleared: true });
  const asked = () => b.screen.pictures;
  await b.tick();
  const before = asked();
  assert.deepEqual(await b.player.snapshot(), { black: 'The TV is black: nothing is on now.' });
  assert.equal(asked(), before, 'none is taken');
  assert.ok(!b.logs.some((m) => m.includes('picture of the TV')), b.logs.join('\n'));
});

test('a TV with nothing to play says why it is black', async () => {
  const b = box({ halloween: [] });
  await b.tick();
  const shot = await b.player.snapshot();
  assert.ok(shot.black.startsWith('The TV is black: Nothing in '), shot.black);
  assert.ok(!b.logs.some((m) => m.includes('picture of the TV')), b.logs.join('\n'));
});

// ---- Website filters ----

// A box with the website filter Weather on all day, and a fake Chromium:
// b.shots lists what it was asked for; b.pageFails makes the next loads fail.
function webBox(refreshMinutes = 5) {
  let n = 0;
  const shots = [];
  const extra = {
    webshot: async (url, width, height) => {
      shots.push([url, width, height]);
      if (b.pageFails) throw new Error('net::ERR_NAME_NOT_RESOLVED');
      const file = '/run/tvbox/web/page-' + (++n) + '.png';
      b.files[file] = 'png';
      return file;
    },
  };
  const b = box({}, extra);
  b.shots = shots;
  b.files[ROOT + '/filters.json'] = JSON.stringify({ filters: [{ name: 'Weather',
    websites: [{ url: 'https://example.com/weather', refreshMinutes }], schedule: [{ from: '01-01', to: '12-31' }] }] });
  b.screen = () => b.mpv.entries.map((e) => [e.filename, e.options]);
  return b;
}
const HELD = 'panscan=0,image-display-duration=inf'; // a lone site's picture, held on screen

test('a website playlist shows its page', async () => {
  const b = webBox();
  await b.tick();
  await b.tick(); // the picture is put up once taken
  assert.deepEqual(b.shots, [['https://example.com/weather', 1080, 1920]]);
  assert.deepEqual(b.screen(), [['/run/tvbox/web/page-1.png', HELD]]);
  assert.equal(b.mpv.playing(), '/run/tvbox/web/page-1.png');
  assert.ok(b.logs.includes('Weather: showing https://example.com/weather'), b.logs.join('\n'));
  for (let i = 0; i < 3; i++) await b.tick();
  assert.equal(b.shots.length, 1, 'not loaded again before its refresh');
  assert.deepEqual(b.screen(), [['/run/tvbox/web/page-1.png', HELD]], 'held, not reloaded');
  assert.ok(!b.logs.some((l) => /ERROR|WARNING/.test(l)), b.logs.join('\n'));
});

test('the page is loaded again on its refresh', async () => {
  const b = webBox(5);
  await b.tick();
  await b.tick();
  b.now = new Date(+b.now + 4 * 60 * 1000 + 59 * 1000);
  await b.tick();
  await b.tick();
  assert.equal(b.shots.length, 1, 'no new picture before 5 minutes');
  b.now = new Date(+b.now + 1000);
  await b.tick();
  await b.tick();
  assert.equal(b.shots.length, 2);
  assert.deepEqual(b.screen(), [['/run/tvbox/web/page-2.png', HELD]]);
  assert.ok(!('/run/tvbox/web/page-1.png' in b.files), 'the old picture is deleted');
  assert.equal(b.logs.filter((l) => l === 'Weather: showing https://example.com/weather').length, 1, b.logs.join('\n'));
});

test('turning the TV loads the page at its new shape', async () => {
  const b = webBox(60);
  await b.tick();
  await b.tick();
  b.files[ROOT + '/screen.json'] = JSON.stringify({ orientation: 'landscape' });
  await b.tick();
  await b.tick();
  assert.deepEqual(b.shots.map((s) => s.slice(1)), [[1080, 1920], [1920, 1080]]);
  assert.deepEqual(b.screen(), [['/run/tvbox/web/page-2.png', HELD]]);
  assert.ok(!('/run/tvbox/web/page-1.png' in b.files));
});

test('a website with no picture yet is why the TV is black', async () => {
  const b = webBox(1);
  b.pageFails = true;
  await b.tick();
  await b.tick();
  assert.deepEqual(await b.player.snapshot(), { black: 'The TV is black: its website has no picture yet.' });
});

test('a page that stops loading keeps its last picture', async () => {
  const b = webBox(1);
  await b.tick();
  await b.tick();
  b.pageFails = true;
  for (let i = 0; i < 2; i++) {
    b.now = new Date(+b.now + 60 * 1000);
    await b.tick();
    await b.tick();
    assert.deepEqual(b.screen(), [['/run/tvbox/web/page-1.png', HELD]], 'the first picture stays');
  }
  assert.equal(b.shots.length, 3);
  const warning = "WARNING: Couldn't load https://example.com/weather for Weather: net::ERR_NAME_NOT_RESOLVED";
  assert.equal(b.logs.filter((l) => l === warning).length, 1, b.logs.join('\n'));
  b.pageFails = false;
  b.now = new Date(+b.now + 60 * 1000);
  await b.tick();
  await b.tick();
  assert.deepEqual(b.screen(), [['/run/tvbox/web/page-2.png', HELD]], 'the new picture replaces the old');
  assert.ok(!('/run/tvbox/web/page-1.png' in b.files), 'and the old one is deleted');
  assert.equal(b.shots.length, 4);
  assert.ok(b.logs.includes('Loaded https://example.com/weather for Weather again.'), b.logs.join('\n'));
});

test('a page that never loads leaves the screen black', async () => {
  const b = webBox(1);
  b.pageFails = true;
  for (let i = 0; i < 4; i++) await b.tick();
  assert.equal(b.mpv.playing(), null);
  assert.deepEqual(b.screen(), []);
  assert.equal(b.shots.length, 1, 'not tried again every tick');
  b.now = new Date(+b.now + 60 * 1000);
  await b.tick();
  await b.tick();
  assert.equal(b.shots.length, 2, 'tried again a minute later');
  const warning = "WARNING: Couldn't load https://example.com/weather for Weather: net::ERR_NAME_NOT_RESOLVED";
  assert.equal(b.logs.filter((l) => l === warning).length, 1, b.logs.join('\n'));
});

test('a website whose first picture fails is tried again within a minute', async () => {
  const b = webBox(60);
  b.pageFails = true;
  await b.tick();
  await b.tick();
  assert.equal(b.shots.length, 1, 'the first try fails');
  assert.deepEqual(b.screen(), []);
  b.now = new Date(+b.now + 59 * 1000);
  await b.tick();
  await b.tick();
  assert.equal(b.shots.length, 1, 'not again before a minute');
  b.pageFails = false;
  b.now = new Date(+b.now + 1000);
  await b.tick();
  await b.tick();
  assert.equal(b.shots.length, 2, 'loaded again a minute later, not after 60 minutes');
  assert.deepEqual(b.screen(), [['/run/tvbox/web/page-1.png', HELD]], 'the picture is on screen');
  b.pageFails = true;
  b.now = new Date(+b.now + 60 * 60 * 1000);
  await b.tick();
  await b.tick();
  assert.equal(b.shots.length, 3, 'tried on the refresh');
  for (let i = 0; i < 5; i++) {
    b.now = new Date(+b.now + 60 * 1000);
    await b.tick();
    await b.tick();
  }
  assert.equal(b.shots.length, 3, 'with a picture, a failed load waits for the refresh');
  assert.deepEqual(b.screen(), [['/run/tvbox/web/page-1.png', HELD]], 'and its last picture stays');
  b.now = new Date(+b.now + 55 * 60 * 1000);
  await b.tick();
  await b.tick();
  assert.equal(b.shots.length, 4, 'and is tried on the next refresh');
});

test('a website with no picture is tried again a minute after the failed load ended', async () => {
  let fail;
  let tries = 0;
  // A Chromium that fails when told.
  const b = box({}, { webshot: () => { tries++; return new Promise((resolve, reject) => { fail = () => reject(new Error('net::ERR_TIMED_OUT')); }); } });
  b.files[ROOT + '/filters.json'] = webBox(60).files[ROOT + '/filters.json'];
  await b.tick(); // Chromium starts
  b.now = new Date(+b.now + 50 * 1000);
  fail();
  await b.tick(); // the failure is used
  b.now = new Date(+b.now + 59 * 1000);
  await b.tick();
  await b.tick();
  assert.equal(tries, 1, 'not again 59 seconds after it failed (109 after it started)');
  b.now = new Date(+b.now + 1000);
  await b.tick();
  assert.equal(tries, 2, 'again a minute after it failed');
});

test('a website whose picture fails after the TV is turned keeps its old picture', async () => {
  const b = webBox(60);
  await b.tick();
  await b.tick();
  assert.deepEqual(b.screen(), [['/run/tvbox/web/page-1.png', HELD]]);
  b.pageFails = true;
  b.files[ROOT + '/screen.json'] = JSON.stringify({ orientation: 'landscape' });
  await b.tick();
  await b.tick();
  assert.deepEqual(b.shots.map((s) => s.slice(1)), [[1080, 1920], [1920, 1080]], 'tried at landscape');
  for (let i = 0; i < 5; i++) {
    b.now = new Date(+b.now + 60 * 1000);
    await b.tick();
    await b.tick();
  }
  assert.equal(b.shots.length, 2, 'not again until its refresh');
  assert.deepEqual(b.screen(), [['/run/tvbox/web/page-1.png', HELD]], 'the portrait picture stays');
});

test('a website playlist that stops playing takes its picture down', async () => {
  const b = webBox();
  await b.tick();
  await b.tick();
  b.files[ROOT + '/override.json'] = JSON.stringify({ tags: null, setAt: +b.now, expires: null, untilCleared: true });
  await b.tick();
  assert.equal(b.mpv.playing(), null);
  assert.ok(!('/run/tvbox/web/page-1.png' in b.files), 'its picture is deleted');
});

test('a picture that arrives after its playlist stopped is deleted', async () => {
  let finish;
  let stopSignal;
  // A Chromium that finishes when told (even if told to stop, as a late one would).
  const slow = box({}, { webshot: (url, w, h, signal) => { stopSignal = signal; return new Promise((resolve) => { finish = resolve; }); } });
  slow.files[ROOT + '/filters.json'] = webBox().files[ROOT + '/filters.json'];
  await slow.tick(); // Chromium starts
  slow.files[ROOT + '/override.json'] = JSON.stringify({ tags: null, setAt: +slow.now, expires: null, untilCleared: true });
  await slow.tick(); // black chosen meanwhile
  assert.ok(stopSignal && stopSignal.aborted, 'Chromium is told to stop');
  slow.files['/run/tvbox/web/late.png'] = 'png';
  finish('/run/tvbox/web/late.png');
  await slow.tick();
  await slow.tick();
  assert.equal(slow.mpv.playing(), null);
  assert.ok(!('/run/tvbox/web/late.png' in slow.files), 'the late picture is deleted');
  assert.ok(!slow.logs.some((l) => l.includes(': showing ')), slow.logs.join('\n'));
});

test('a new address for a website playlist is loaded at once', async () => {
  const b = webBox(60);
  await b.tick();
  await b.tick();
  const saved = JSON.parse(b.files[ROOT + '/filters.json']);
  saved.filters[0].websites[0].url = 'https://example.com/clock';
  b.files[ROOT + '/filters.json'] = JSON.stringify(saved);
  await b.tick();
  await b.tick();
  assert.deepEqual(b.shots.map((s) => s[0]), ['https://example.com/weather', 'https://example.com/clock']);
  assert.deepEqual(b.screen(), [['/run/tvbox/web/page-2.png', HELD]]);
  assert.ok(b.logs.includes('Weather: showing https://example.com/clock'), b.logs.join('\n'));
});

test('only one Chromium runs at a time', async () => {
  let running = 0;
  let most = 0;
  const waiting = [];
  const b = box({}, { webshot: () => { running++; most = Math.max(most, running); return new Promise((r) => waiting.push(r)); } });
  b.files[ROOT + '/filters.json'] = JSON.stringify({ filters: [{ name: 'Weather',
    websites: [{ url: 'https://example.com/weather' }], schedule: [{ from: '01-01', to: '12-31' }] }] });
  await b.tick();
  b.files[ROOT + '/screen.json'] = JSON.stringify({ orientation: 'landscape' }); // turned while loading
  await b.tick();
  await b.tick();
  assert.equal(most, 1);
  assert.equal(waiting.length, 1, 'the landscape picture waits for the portrait one');
  b.files['/run/tvbox/web/p.png'] = 'png';
  running--;
  waiting[0]('/run/tvbox/web/p.png');
  await b.tick();
  await b.tick();
  assert.equal(waiting.length, 2, 'then the landscape one is taken at once');
  assert.ok(!('/run/tvbox/web/p.png' in b.files), 'the portrait picture, no longer the TV\'s shape, is deleted');
  assert.equal(b.mpv.playing(), null);
});

test('a playlist changed to only a website stops playing its items', async () => {
  const b = webBox(5);
  b.files[ROOT + '/filters.json'] = JSON.stringify({ filters: [{ name: 'Weather', folders: ['halloween'], schedule: [{ from: '01-01', to: '12-31' }] }] });
  b.folders[ROOT].push('halloween');
  b.folders[ROOT + '/halloween'] = ['a.mp4', 'b.mp4'];
  await b.tick();
  assert.equal(b.mpv.playing(), ROOT + '/halloween/a.mp4');
  b.files[ROOT + '/filters.json'] = JSON.stringify({ filters: [{ name: 'Weather',
    websites: [{ url: 'https://example.com/weather', refreshMinutes: 5 }], schedule: [{ from: '01-01', to: '12-31' }] }] });
  await b.player.refilter(); // saved on the website
  await b.tick();
  assert.equal(b.mpv.playing(), null, 'its items are gone while the page loads');
  await b.tick();
  assert.deepEqual(b.screen(), [['/run/tvbox/web/page-1.png', HELD]]);
  assert.ok(!b.logs.some((l) => l.startsWith('Nothing in Weather')), b.logs.join('\n'));
});

test('a shorter refresh takes effect at once', async () => {
  const b = webBox(1440);
  await b.tick();
  await b.tick();
  const saved = JSON.parse(b.files[ROOT + '/filters.json']);
  saved.filters[0].websites[0].refreshMinutes = 5;
  b.files[ROOT + '/filters.json'] = JSON.stringify(saved);
  b.now = new Date(+b.now + 5 * 60 * 1000);
  await b.tick();
  await b.tick();
  assert.equal(b.shots.length, 2, 'loaded again 5 minutes after the last, not a day');
});

test('a failure for an address since changed is not warned about', async () => {
  let finish;
  const b = box({}, { webshot: (url) => (url.endsWith('old') ? new Promise((r, reject) => { finish = reject; }) : Promise.resolve(add())) });
  let n = 0;
  const add = () => { const f = '/run/tvbox/web/new-' + (++n) + '.png'; b.files[f] = 'png'; return f; };
  const weather = (url) => JSON.stringify({ filters: [{ name: 'Weather', websites: [{ url }], schedule: [{ from: '01-01', to: '12-31' }] }] });
  b.files[ROOT + '/filters.json'] = weather('https://example.com/old');
  await b.tick();
  b.files[ROOT + '/filters.json'] = weather('https://example.com/new');
  finish(new Error('net::ERR_FAILED'));
  await b.tick();
  await b.tick();
  await b.tick();
  assert.ok(!b.logs.some((l) => l.includes("Couldn't load")), b.logs.join('\n'));
  assert.ok(!b.logs.some((l) => l.includes(' again.')), b.logs.join('\n'));
  assert.ok(b.logs.includes('Weather: showing https://example.com/new'), b.logs.join('\n'));
});

// A box with the website filter CNN, whose site refuses the box while
// `b.refuse` says why; then its pictures are notes.
function cnnBox() {
  let n = 0;
  const b = box({}, {
    webshot: async (url, width, height) => {
      b.shots.push([url, width, height]);
      const file = '/run/tvbox/web/' + (b.refuse ? 'note-' : 'page-') + (++n) + '.png';
      b.files[file] = 'png';
      return b.refuse ? { file, refused: b.refuse } : { file };
    },
  });
  b.shots = [];
  b.refuse = 'it answered only "Unknown Error"';
  b.files[ROOT + '/filters.json'] = JSON.stringify({ filters: [{ name: 'CNN', website: { url: 'http://cnn.com' } }] });
  b.files[ROOT + '/override.json'] = JSON.stringify({ filters: ['CNN'], setAt: +b.now, expires: null, untilCleared: true });
  return b;
}
const REFUSED = 'WARNING: cnn.com won\'t let the box show it (it answered only "Unknown Error"); showing a note on the TV instead.';

test('a site that refuses the box gets a note on the TV', async () => {
  const b = cnnBox();
  await b.tick();
  await b.tick();
  assert.deepEqual(b.shots, [['http://cnn.com', 1080, 1920]]);
  assert.equal(b.mpv.playing(), '/run/tvbox/web/note-1.png');
  for (let i = 0; i < 3; i++) {
    b.now = new Date(+b.now + 60 * 1000);
    await b.tick();
    await b.tick();
  }
  assert.equal(b.shots.length, 4, 'checked again on each refresh');
  assert.equal(b.logs.filter((l) => l === REFUSED).length, 1, b.logs.join('\n'));
  assert.ok(!b.logs.some((l) => l.startsWith('CNN: showing')), 'not logged as showing the site');
  assert.deepEqual(b.mpv.files(), ['/run/tvbox/web/note-4.png'], 'one note held, the old ones gone');
  assert.ok(!('/run/tvbox/web/note-1.png' in b.files));
});

test('a site that lets the box in again is shown', async () => {
  const b = cnnBox();
  await b.tick();
  await b.tick();
  b.refuse = null;
  b.now = new Date(+b.now + 60 * 1000);
  await b.tick();
  await b.tick();
  assert.equal(b.mpv.playing(), '/run/tvbox/web/page-2.png');
  assert.ok(b.logs.includes('Loaded http://cnn.com for CNN again.'), b.logs.join('\n'));
  assert.ok(b.logs.includes('CNN: showing http://cnn.com'), b.logs.join('\n'));
  assert.ok(!('/run/tvbox/web/note-1.png' in b.files));
});


// ---- Good pictures through a bad network ----

// webBox, where `b.result` ({ incomplete } or { refused }) says how each load
// goes, and pictures kept on the card are in `b.card`.
function patchyBox(refreshMinutes = 5, card = {}) {
  let n = 0;
  const b = box({}, {
    webshot: async (url, width, height) => {
      b.shots.push([url, width, height]);
      if (b.result.error) throw new Error(b.result.error);
      const file = '/run/tvbox/web/page-' + (++n) + '.png';
      b.files[file] = 'png';
      return Object.assign({ file }, b.result);
    },
    savePicture: (url, shape, file) => { b.saves++; card[url + ' ' + shape] = file; },
    savedPicture: (url, shape) => {
      if (!card[url + ' ' + shape]) return null;
      const file = '/run/tvbox/web/saved-' + (++n) + '.png';
      b.files[file] = 'png';
      return file;
    },
  });
  Object.assign(b, { shots: [], saves: 0, card, result: {} });
  b.files[ROOT + '/filters.json'] = webBox(refreshMinutes).files[ROOT + '/filters.json'];
  b.after = async (minutes) => { b.now = new Date(+b.now + minutes * 60000); await b.tick(); await b.tick(); };
  return b;
}
const PART = '/beans.json: ERR_EMPTY_RESPONSE';

test("a half-loaded page doesn't replace a good picture", async () => {
  const b = patchyBox(5);
  await b.after(0);
  assert.equal(b.mpv.playing(), '/run/tvbox/web/page-1.png');
  b.result = { incomplete: PART };
  await b.after(5);
  assert.equal(b.mpv.playing(), '/run/tvbox/web/page-1.png', 'the good picture stays');
  assert.ok(!('/run/tvbox/web/page-2.png' in b.files), 'the half-loaded one is deleted');
  await b.after(1);
  assert.equal(b.shots.length, 3, 'tried again a minute later, not 5');
  const warning = 'WARNING: Only part of https://example.com/weather loaded for Weather (' + PART + '); keeping its last picture.';
  assert.equal(b.logs.filter((l) => l === warning).length, 1, b.logs.join('\n'));
  b.result = {};
  await b.after(1);
  assert.equal(b.mpv.playing(), '/run/tvbox/web/page-4.png');
  assert.ok(b.logs.includes('Loaded https://example.com/weather for Weather again.'), b.logs.join('\n'));
  await b.after(4);
  assert.equal(b.shots.length, 4, 'back to its refresh');
});

test('a page that only ever half loads is shown after an hour', async () => {
  const b = patchyBox(60);
  await b.after(0);
  b.result = { incomplete: PART };
  await b.after(60);
  for (let i = 0; i < 59; i++) await b.after(1);
  assert.equal(b.mpv.playing(), '/run/tvbox/web/page-1.png');
  await b.after(1);
  assert.notEqual(b.mpv.playing(), '/run/tvbox/web/page-1.png');
  assert.ok(b.mpv.playing().startsWith('/run/tvbox/web/page-'));
  assert.equal(b.saves, 1, 'a half-loaded picture is never kept on the card');
});

test('a half-loaded page is shown when there is nothing better', async () => {
  const b = patchyBox(5);
  b.result = { incomplete: PART };
  await b.after(0);
  assert.equal(b.mpv.playing(), '/run/tvbox/web/page-1.png');
  const warning = 'WARNING: Only part of https://example.com/weather loaded for Weather (' + PART + '); showing it until it loads whole.';
  assert.ok(b.logs.includes(warning), b.logs.join('\n'));
  b.result = {};
  await b.after(1);
  assert.equal(b.mpv.playing(), '/run/tvbox/web/page-2.png', 'replaced within a minute');
});

test("a site's refusal doesn't replace a good picture for an hour", async () => {
  const b = patchyBox(5);
  await b.after(0);
  b.result = { refused: 'it answered 503 Service Unavailable' };
  await b.after(5);
  assert.equal(b.mpv.playing(), '/run/tvbox/web/page-1.png');
  assert.ok(b.logs.includes("WARNING: example.com won't let the box show it (it answered 503 Service Unavailable); keeping its last picture."), b.logs.join('\n'));
  for (let i = 0; i < 60; i++) await b.after(1);
  assert.notEqual(b.mpv.playing(), '/run/tvbox/web/page-1.png', 'then the note');
  assert.ok(b.logs.some((l) => l.endsWith('showing a note on the TV instead.')), b.logs.join('\n'));
});

test('a box started with no network shows the last picture it kept', async () => {
  const before = patchyBox(5);
  await before.after(0);
  for (const bad of [{ error: 'Chromium saved no picture' }, { incomplete: PART }]) {
    const b = patchyBox(60, before.card); // the same card, after a restart
    b.result = bad;
    await b.after(0);
    assert.equal(b.mpv.playing(), '/run/tvbox/web/saved-' + (bad.error ? 1 : 2) + '.png', JSON.stringify(bad));
    b.result = {};
    await b.after(1);
    assert.ok(b.mpv.playing().startsWith('/run/tvbox/web/page-'), 'the real page a minute after the network is back');
  }
  const online = patchyBox(60, before.card);
  await online.after(0);
  assert.equal(online.mpv.playing(), '/run/tvbox/web/page-1.png', 'not used when the page loads');
});

test('a good picture is kept on the card at most once an hour', async () => {
  const b = patchyBox(5);
  await b.after(0);
  for (let i = 0; i < 11; i++) await b.after(5);
  assert.equal(b.saves, 1);
  await b.after(5);
  assert.equal(b.saves, 2);
});

// ---- Websites taking turns with items ----

// A box playing Morning: the photos named (all the uploads)
// and the websites given, refreshed every `refresh` minutes; its fake
// Chromium names each picture after the site's host and a count. With
// `manual`, a picture is only taken when b.release() is called.
function mixBox(photos, sites, { refresh = 60, manual = false, refused = null } = {}) {
  let n = 0;
  const waiting = [];
  const b = box(photos.length ? { photos: photos.slice() } : {}, {
    webshot: (url, width, height) => {
      b.shots.push([url, width, height]);
      const file = '/run/tvbox/web/' + new URL(url).host + '-' + (++n) + '.png';
      const take = () => { b.files[file] = 'png'; return refused ? { file, refused } : file; };
      if (!manual) return Promise.resolve(take());
      return new Promise((resolve) => waiting.push(() => resolve(take())));
    },
  });
  b.shots = [];
  b.release = () => waiting.shift()();
  b.files[ROOT + '/filters.json'] = JSON.stringify({ filters: [{ name: 'Morning', uploads_after: photos.length ? 0 : undefined,
    websites: sites.map((url) => ({ url, refreshMinutes: refresh })), schedule: [{ from: '01-01', to: '12-31' }] }] });
  // What mpv plays over the next `count` items, by short name, ticking between.
  b.played = async (count) => {
    const out = [];
    for (let i = 0; i < count; i++) {
      await b.tick();
      const now = b.mpv.playing();
      out.push(now ? now.split('/').pop().replace(/^\d+-/, '').replace(/\.(jpg|png)$/, '') : null);
      b.mpv.finish();
    }
    return out;
  };
  return b;
}
const S1 = 'https://s1.example/';
const S2 = 'https://s2.example/';
const S3 = 'https://s3.example/';

test("a playlist's websites take turns with its items", async () => {
  const photos = ['00001-a.jpg', '00002-b.jpg', '00003-c.jpg', '00004-d.jpg', '00005-e.jpg', '00006-f.jpg'];
  const b = mixBox(photos, [S1, S2]);
  for (let i = 0; i < 3; i++) await b.tick(); // both pictures taken, a, b and c queued meanwhile
  assert.deepEqual(b.shots.map((s) => s[0]), [S1, S2]);
  const order = await b.played(16);
  assert.deepEqual(order, ['a', 'b', 'c', 's1.example-1', 'd', 'e', 'f', 's2.example-2',
    'a', 'b', 'c', 's1.example-1', 'd', 'e', 'f', 's2.example-2']);
  const siteLoads = b.mpv.commands.filter((c) => c[0] === 'loadfile' && c[1].startsWith('/run/tvbox/web/'));
  assert.ok(siteLoads.length >= 4 && siteLoads.every((c) => c[4] === 'panscan=0'), 'each shown as long as a photo, fitted whole');
  // Logged as each comes up: S1 after c, S2 after f.
  const lines = b.logs.filter((l) => l.startsWith('Morning: '));
  const after = (line) => lines[lines.indexOf(line) + 1];
  assert.equal(after('Morning: playing 00003-c.jpg'), 'Morning: showing ' + S1, lines.join('\n'));
  assert.equal(after('Morning: playing 00006-f.jpg'), 'Morning: showing ' + S2, lines.join('\n'));
  // The spacing where rounding up matters: site k after item ceil(k * n / m).
  const T = b.player.logic || null;
  const { createScheduler } = require('../logic.js');
  const spread = createScheduler({ config, videoRoot: ROOT, readText: () => null, writeText: () => {}, listFolder: () => null, log: () => {} }).withSites;
  const names = (n, m) => spread(Array.from({ length: n }, (_, i) => String.fromCharCode(97 + i)), Array.from({ length: m }, (_, i) => 'S' + (i + 1))).join(' ');
  assert.equal(names(5, 2), 'a b c S1 d e S2');
  assert.equal(names(7, 3), 'a b c S1 d e S2 f g S3');
  assert.equal(names(1, 3), 'a S1 S2 S3');
  assert.equal(names(0, 2), 'S1 S2');
  assert.ok(!b.logs.some((l) => /ERROR|WARNING|Nothing in/.test(l)), b.logs.join('\n'));
});

test('a website with no picture yet is left out of the round', async () => {
  const b = mixBox(['00001-a.jpg', '00002-b.jpg'], [S1], { manual: true });
  await b.tick();
  assert.deepEqual(b.rel(), ['photos/00001-a.jpg', 'photos/00002-b.jpg', 'photos/00001-a.jpg'], 'only the photos');
  assert.equal(b.shots.length, 1, 'its picture is being taken');
  b.release();
  assert.deepEqual(await b.played(6), ['a', 'b', 's1.example-1', 'a', 'b', 's1.example-1'], 'after the first b, not after what was queued');
});

test("a website's first picture isn't kept waiting behind repeats", async () => {
  const b = mixBox(['00001-village.mp4'], [S1], { manual: true });
  await b.tick();
  assert.deepEqual(b.rel(), ['photos/00001-village.mp4', 'photos/00001-village.mp4', 'photos/00001-village.mp4'], 'only the village while S1 is taken');
  b.release();
  assert.deepEqual(await b.played(6), ['village.mp4', 's1.example-1', 'village.mp4', 's1.example-1', 'village.mp4', 's1.example-1']);
  // A refreshed picture waits its turn, as before.
  b.now = new Date(+b.now + 61 * 60 * 1000);
  await b.tick(); // the refresh starts
  const queued = b.rel();
  b.release();
  await b.tick(); // and arrives
  assert.deepEqual(b.rel(), queued, 'nothing queued again');
  // The same for a site that won't let the box in: its note comes next.
  const c = mixBox(['00001-village.mp4'], [S1], { manual: true, refused: 'HTTP 403' });
  await c.tick();
  c.release();
  assert.deepEqual(await c.played(4), ['village.mp4', 's1.example-1', 'village.mp4', 's1.example-1']);
  assert.equal(c.logs.filter((m) => m.includes("won't let the box show it")).length, 1, c.logs.join('\n'));
});

test('a website stays for its own time', async () => {
  const b = mixBox(['00001-a.jpg'], [S1, S2]);
  const set = (showSeconds) => {
    const given = JSON.parse(b.files[ROOT + '/filters.json']);
    given.filters[0].websites[0].showSeconds = showSeconds;
    b.files[ROOT + '/filters.json'] = JSON.stringify(given);
  };
  set(90);
  for (let i = 0; i < 3; i++) await b.tick();
  await b.played(6);
  const times = {};
  for (const [name, file, , , options] of b.mpv.commands) {
    if (name === 'loadfile') times[file.split('/').pop()] = (/image-display-duration=(\d+)/.exec(options) || [])[1] || String(config.photoSeconds);
  }
  assert.deepEqual(times, { '00001-a.jpg': '10', 's1.example-1.png': '90', 's2.example-2.png': '10' });
});

test('the longer time counts when playlists play together', async () => {
  const b = mixBox([], [S1, S2]);
  const day = [{ from: '01-01', to: '12-31' }];
  b.files[ROOT + '/filters.json'] = JSON.stringify({ filters: [
    { name: 'Morning', websites: [{ url: S1, showSeconds: 30 }], schedule: day },
    { name: 'News', websites: [{ url: S1, showSeconds: 90 }, { url: S2 }], schedule: day }] });
  b.files[ROOT + '/override.json'] = JSON.stringify({ filters: ['Morning', 'News'], setAt: +b.now, expires: null, untilCleared: true });
  for (let i = 0; i < 3; i++) await b.tick();
  await b.played(3);
  const s1 = b.mpv.commands.filter((c) => c[0] === 'loadfile' && c[1].includes('s1.example'));
  assert.ok(s1.length, b.logs.join('\n'));
  assert.ok(s1.slice(1).every((c) => /image-display-duration=90$/.test(c[4])), JSON.stringify(s1));
});

test('a playlist of only websites shows each in turn', async () => {
  const b = mixBox([], [S1, S2, S3]);
  for (let i = 0; i < 4; i++) await b.tick(); // all three taken
  await b.played(3); // what was queued while they arrived
  const order = await b.played(9);
  const cycle = ['s1.example-1', 's2.example-2', 's3.example-3'];
  assert.ok(order.every((x) => cycle.includes(x)), 'no black between: ' + order.join(', '));
  for (let i = 1; i < order.length; i++) {
    assert.equal(order[i], cycle[(cycle.indexOf(order[i - 1]) + 1) % 3], order.join(', '));
  }
  assert.ok(b.mpv.entries.every((e) => e.options === 'panscan=0'), 'none held: they take turns');
  assert.ok(!b.logs.some((l) => /Nothing in/.test(l)), b.logs.join('\n'));
});

test("a refreshed website's next turn shows the new picture", async () => {
  const b = mixBox(['00001-a.jpg', '00002-b.jpg'], [S1], { refresh: 1 });
  await b.tick(); // a, b, a queued; S1 being taken
  // Played on until S1's first picture is queued behind what is on screen.
  for (let i = 0; i < 6 && !b.mpv.files().includes('/run/tvbox/web/s1.example-1.png'); i++) await b.played(1);
  assert.ok(b.mpv.files().includes('/run/tvbox/web/s1.example-1.png'), b.rel().join(', '));
  assert.notEqual(b.mpv.playing(), '/run/tvbox/web/s1.example-1.png', 'queued, not yet on screen');
  b.now = new Date(+b.now + 60 * 1000);
  await b.tick(); // the refresh starts
  await b.tick(); // and arrives
  assert.equal(b.shots.length, 2);
  assert.ok(b.mpv.files().includes('/run/tvbox/web/s1.example-1.png'), 'the queued turn keeps the old picture');
  assert.ok('/run/tvbox/web/s1.example-1.png' in b.files, 'not deleted while queued');
  // Played on to the old picture's queued turn: still there while on screen.
  for (let i = 0; i < 6 && b.mpv.playing() !== '/run/tvbox/web/s1.example-1.png'; i++) await b.played(1);
  await b.tick();
  assert.equal(b.mpv.playing(), '/run/tvbox/web/s1.example-1.png');
  assert.ok('/run/tvbox/web/s1.example-1.png' in b.files, 'not deleted while on screen');
  const order = await b.played(6);
  assert.ok(order.includes('s1.example-2'), order.join(', '));
  assert.ok(order.lastIndexOf('s1.example-1') < order.indexOf('s1.example-2'), 'the old picture never comes back: ' + order.join(', '));
  await b.tick();
  assert.ok(!b.mpv.files().includes('/run/tvbox/web/s1.example-1.png'));
  assert.ok(!('/run/tvbox/web/s1.example-1.png' in b.files), 'deleted once mpv is past it');
});

test('a website taken out of a playlist leaves the round, its pictures deleted', async () => {
  const b = mixBox(['00001-a.jpg', '00002-b.jpg'], [S1, S2]);
  for (let i = 0; i < 3; i++) await b.tick();
  await b.played(4);
  const saved = JSON.parse(b.files[ROOT + '/filters.json']);
  saved.filters[0].websites = saved.filters[0].websites.slice(0, 1); // S2 taken out
  b.files[ROOT + '/filters.json'] = JSON.stringify(saved);
  await b.player.refilter();
  const order = await b.played(9);
  assert.ok(order.slice(3).every((x) => x !== 's2.example-2'), order.join(', '));
  assert.ok(order.includes('s1.example-1'), order.join(', '));
  await b.tick();
  assert.ok(!('/run/tvbox/web/s2.example-2.png' in b.files), 'its picture is deleted');
  assert.ok(!b.logs.some((l) => /ERROR/.test(l)), b.logs.join('\n'));
});

test('a website that fails sits out while the photos keep turning', async () => {
  const b = mixBox(['00001-a.jpg', '00002-b.jpg'], [S1], { refresh: 1 });
  const take = b.player; // the fake Chromium fails for this one
  b.files[ROOT + '/filters.json'] = b.files[ROOT + '/filters.json'];
  const failing = box({ photos: ['00001-a.jpg', '00002-b.jpg'] }, { webshot: async () => { throw new Error('net::ERR_FAILED'); } });
  failing.files[ROOT + '/filters.json'] = b.files[ROOT + '/filters.json'];
  const played = [];
  for (let i = 0; i < 6; i++) {
    await failing.tick();
    played.push(failing.mpv.playing());
    failing.mpv.finish();
  }
  assert.ok(played.every((p) => p && p.startsWith(ROOT + '/photos/')), played.join(', '));
  const warning = "WARNING: Couldn't load " + S1 + ' for Morning: net::ERR_FAILED';
  assert.equal(failing.logs.filter((l) => l === warning).length, 1, failing.logs.join('\n'));
  assert.ok(!failing.logs.some((l) => /Nothing in/.test(l)), failing.logs.join('\n'));
  assert.ok(take);
});

// ---- The time and weather strip ----

const PORTLAND = { name: 'Portland', region: 'Oregon', country: 'United States', latitude: 45.52, longitude: -122.68 };
const SALEM = { name: 'Salem', region: 'Oregon', country: 'United States', latitude: 44.94, longitude: -123.04 };
const COLD = { temp: 38.4, code: 2, high: 44.6, low: 31.2 };
const settle = () => new Promise((resolve) => setImmediate(resolve)); // lets a fetch's answer land

// A box playing two uploads, 10 seconds each, until cleared, with the strip
// on for Portland. b.weather is what the next fetch answers (an Error to
// fail, or a function returning a promise); b.fetched lists [time, place].
function stripBox(start = at(12, 8, 19, 42), overlaySetting = { show: true, place: PORTLAND }) {
  const b = box({ photos: ['00001-a.jpg', '00002-b.jpg'] }, {
    fetchWeather: async (place) => {
      b.fetched.push([b.now.toTimeString().slice(0, 5), place.name]);
      const w = b.weather;
      if (w instanceof Error) throw w;
      return typeof w === 'function' ? w(place) : w;
    },
  });
  b.now = start;
  b.fetched = [];
  b.weather = COLD;
  b.files[ROOT + '/override.json'] = JSON.stringify({ filters: ['Ours'], setAt: +start - 60000, expires: null, untilCleared: true });
  b.files[ROOT + '/overlay.json'] = JSON.stringify(overlaySetting);
  b.later = (seconds) => { b.now = new Date(b.now.getTime() + seconds * 1000); };
  b.strip = () => b.mpv.osdOverlays[1] || null;
  // What the strip says, as lines, without its ASS tags.
  b.says = () => (b.strip() ? b.strip().data.replace(/\{[^}]*\}/g, '').split('\\N') : null);
  b.draws = 0;
  const command = b.mpv.command.bind(b.mpv);
  b.mpv.command = (name, ...rest) => { if (name === 'osd-overlay' && rest[1] === 'ass-events') b.draws++; return command(name, ...rest); };
  b.step = async (seconds = 1) => { b.later(seconds); await b.tick(); await settle(); };
  return b;
}

test('the strip stays up while items play', async () => {
  const b = stripBox();
  await b.tick();
  await settle();
  await b.tick(); // the weather has landed
  assert.deepEqual(b.says(), ['7:42 PM', '⛅ 38° Partly cloudy · H 45° L 31°']);
  assert.deepEqual([b.strip().resX, b.strip().resY], [1080, 1920]);
  assert.equal(JSON.parse(b.files['/run/tvbox/strip.json']).showing, true);
  const started = [];
  for (let sec = 1; sec <= 60; sec++) {
    b.later(1);
    if (sec % 10 === 0) { b.mpv.finish(); started.push(b.mpv.playing()); }
    await b.tick();
    assert.ok(b.strip(), 'up at ' + sec + ' s');
  }
  assert.ok(started.includes(ROOT + '/photos/00002-b.jpg') && started.includes(ROOT + '/photos/00001-a.jpg'), 'a and b took turns');
});

test('the time changes on the minute', async () => {
  const b = stripBox(new Date(2026, 11, 8, 19, 42, 30));
  await b.tick();
  await settle();
  await b.tick();
  const before = b.draws;
  for (let sec = 1; sec <= 29; sec++) {
    if (sec % 10 === 0) b.mpv.finish(); // items start; the strip isn't redrawn for them
    await b.step();
  }
  assert.equal(b.draws, before, 'not redrawn inside the minute');
  await b.step(); // 7:43:00
  assert.equal(b.says()[0], '7:43 PM');
  assert.equal(b.draws, before + 1, 'drawn once for the new minute');
});

test('the weather is fetched every 15 minutes', async () => {
  const b = stripBox(at(12, 8, 19, 0));
  await b.tick();
  await settle();
  for (let m = 1; m < 15; m++) await b.step(60);
  assert.deepEqual(b.fetched, [['19:00', 'Portland']]);
  b.weather = { temp: 36, code: 61, high: 44, low: 30 };
  await b.step(60); // 7:15
  assert.deepEqual(b.fetched.map((f) => f[0]), ['19:00', '19:15']);
  await b.tick();
  assert.deepEqual(b.says(), ['7:15 PM', '☂ 36° Rain · H 44° L 30°']);
});

test('a failed fetch keeps the last weather for 3 hours', async () => {
  const b = stripBox(at(12, 8, 19, 0));
  await b.tick();
  await settle();
  b.weather = new Error('getaddrinfo ENOTFOUND api.open-meteo.com');
  const seen = {};
  for (let m = 1; m <= 181; m++) {
    await b.step(60);
    await b.tick();
    seen[b.now.toTimeString().slice(0, 5)] = b.says();
  }
  assert.deepEqual(seen['21:59'], ['9:59 PM', '⛅ 38° Partly cloudy · H 45° L 31°']);
  assert.deepEqual(seen['22:01'], ['10:01 PM']);
  const tries = b.fetched.map((f) => f[0]);
  assert.deepEqual(tries.slice(0, 4), ['19:00', '19:15', '19:30', '19:45']);
  assert.equal(tries.length, 13, 'every 15 minutes, no more often: ' + tries.join(' '));
  const warnings = b.logs.filter((l) => l.startsWith("WARNING: Couldn't fetch the weather: "));
  assert.deepEqual(warnings, ["WARNING: Couldn't fetch the weather: getaddrinfo ENOTFOUND api.open-meteo.com"]);
});

test('the weather coming back is logged once', async () => {
  const b = stripBox(at(12, 8, 19, 0));
  await b.tick();
  await settle();
  b.weather = new Error('fetch failed');
  for (let m = 1; m <= 59; m++) await b.step(60); // tries at 7:15, 7:30, 7:45 fail
  b.weather = { temp: 35, code: 0, high: 44, low: 30 };
  await b.step(60); // 8:00
  await b.tick();
  for (let m = 1; m <= 30; m++) await b.step(60);
  assert.equal(b.logs.filter((l) => l === 'Weather is back.').length, 1, b.logs.join('\n'));
  assert.deepEqual(b.says(), ['8:30 PM', '☀ 35° Clear · H 44° L 30°']);
});

test('a weather answer for an old place is thrown away', async () => {
  const b = stripBox(at(12, 8, 19, 0));
  let answerPortland;
  b.weather = (place) => (place.name === 'Portland'
    ? new Promise((resolve) => { answerPortland = () => resolve({ temp: 99, code: 0, high: 99, low: 99 }); })
    : Promise.resolve({ temp: 40, code: 3, high: 46, low: 33 }));
  await b.tick(); // Portland's fetch starts and waits
  b.files[ROOT + '/overlay.json'] = JSON.stringify({ show: true, place: SALEM });
  await b.step();
  answerPortland();
  await settle();
  await b.step();
  assert.deepEqual(b.fetched.map((f) => f[1]), ['Portland', 'Salem']);
  assert.deepEqual(b.says(), ['7:00 PM', '☁ 40° Cloudy · H 46° L 33°']);
});

test('the strip goes away on black', async () => {
  // Noon, outside every schedule: the uploads play for a minute, then nothing.
  const b = stripBox(at(10, 20, 12));
  b.files[ROOT + '/override.json'] = JSON.stringify({ filters: ['Ours'], setAt: +b.now - 1000, expires: +b.now + 60000, untilCleared: false });
  await b.tick();
  assert.ok(b.strip(), 'up while the uploads play');
  await b.step(61);
  assert.match(b.files[ROOT + '/status'], /black/);
  assert.equal(b.strip(), null, 'taken away with the picture');
  assert.equal(JSON.parse(b.files['/run/tvbox/strip.json']).showing, false);
  const draws = b.draws;
  for (let i = 0; i < 120; i++) await b.step();
  assert.equal(b.draws, draws, 'not drawn again while black');
});

test('the strip goes away when nothing fits the TV', async () => {
  const b = stripBox();
  await b.tick();
  assert.ok(b.strip());
  b.files[ROOT + '/screen.json'] = JSON.stringify({ orientation: 'landscape' }); // the uploads are portrait
  await b.step();
  await b.step();
  assert.equal(b.strip(), null);
});

test('switching the overlay off takes the strip away at once', async () => {
  const b = stripBox();
  await b.tick();
  assert.ok(b.strip());
  b.files[ROOT + '/overlay.json'] = JSON.stringify({ show: false, place: PORTLAND });
  await b.step();
  assert.equal(b.strip(), null, 'gone within a tick');
  const draws = b.draws;
  for (let i = 0; i < 90; i++) await b.step();
  assert.equal(b.draws, draws, 'not drawn again while off');
});

test('the overlay without a place shows nothing', async () => {
  const b = stripBox(at(12, 8, 19, 42), { show: true, place: null });
  for (let i = 0; i < 5; i++) await b.step();
  assert.ok(b.mpv.playing(), 'the uploads play');
  assert.equal(b.strip(), null);
  assert.equal(b.draws, 0);
  assert.deepEqual(b.fetched, [], 'no place, no weather to fetch');
});

// ---- Pages hosted on the box ----

// A filter Cafe showing `url` (refreshed every 60 minutes), on a box named
// tvbox at `address`.
function boxPageBox(url = 'http://tvbox.local:8090/cafe/', address = '10.0.0.25') {
  let n = 0;
  const shots = [];
  const b = box({}, {
    readAddress: () => b.address,
    webshot: async (u) => {
      shots.push(u);
      if (b.pageFails) throw new Error('net::ERR_FAILED');
      const file = '/run/tvbox/web/page-' + (++n) + '.png';
      b.files[file] = 'png';
      return file;
    },
  });
  b.shots = shots;
  b.address = address;
  b.now = at(12, 21, 9, 0);
  b.files[ROOT + '/filters.json'] = JSON.stringify({ filters: [{ name: 'Cafe',
    websites: [{ url, refreshMinutes: 60 }], schedule: [{ from: '01-01', to: '12-31' }] }] });
  b.screen = () => b.mpv.entries.map((e) => e.filename);
  b.at = async (h, m, s = 0) => { b.now = new Date(2026, 11, 21, h, m, s); await b.tick(); await b.tick(); };
  return b;
}

test('the box opens its own page by its IP', async () => {
  const b = boxPageBox('http://tvbox.local:8090/cafe/', '10.0.0.25');
  await b.at(9, 0);
  assert.deepEqual(b.shots, ['http://10.0.0.25:8090/cafe/']);
  assert.ok(b.logs.includes('Cafe: showing http://tvbox.local:8090/cafe/'), b.logs.join('\n'));
});

test('the box with no IP opens its own page on itself', async () => {
  const b = boxPageBox('http://tvbox.local:8090/cafe/', null);
  await b.at(9, 0);
  assert.deepEqual(b.shots, ['http://127.0.0.1:8090/cafe/']);
});

test("another site's address is left as it is", async () => {
  const b = boxPageBox('https://example.com/weather', '10.0.0.25');
  await b.at(9, 0);
  assert.deepEqual(b.shots, ['https://example.com/weather']);
  const own = boxPageBox('http://tvbox.local:8090/weather/', '10.0.0.25');
  await own.at(9, 0);
  assert.deepEqual(own.shots, ['http://10.0.0.25:8090/weather/'], "where the box's own is not");
});

test('a page opened with no IP is opened again once there is one', async () => {
  const b = boxPageBox('http://tvbox.local:8090/cafe/', null);
  await b.at(9, 0);
  await b.at(9, 10);
  assert.equal(b.shots.length, 1, 'once, while there is none');
  b.address = '10.0.0.25';
  await b.at(9, 10, 1);
  assert.deepEqual(b.shots, ['http://127.0.0.1:8090/cafe/', 'http://10.0.0.25:8090/cafe/']);
  assert.deepEqual(b.screen(), ['/run/tvbox/web/page-2.png']);
  // Another one from the router, which the page can't be loaded at yet.
  b.address = '10.0.0.31';
  b.pageFails = true;
  await b.at(9, 20);
  await b.at(9, 20, 50);
  assert.equal(b.shots.length, 3, 'not tried again at once');
  b.pageFails = false;
  await b.at(9, 21, 1);
  assert.deepEqual(b.shots.slice(2), Array(2).fill('http://10.0.0.31:8090/cafe/'));
  await b.at(9, 50);
  assert.equal(b.shots.length, 4, 'and then back to its refresh');
});

test('a page stays as it is when the box loses its IP', async () => {
  const b = boxPageBox();
  await b.at(9, 0);
  b.address = null;
  await b.at(9, 10);
  b.address = '10.0.0.25';
  await b.at(9, 20);
  assert.deepEqual(b.shots, ['http://10.0.0.25:8090/cafe/']);
});

test('a site is not loaded again for a new IP of the box', async () => {
  const b = boxPageBox('https://example.com/weather', null);
  await b.at(9, 0);
  b.address = '10.0.0.25';
  await b.at(9, 10);
  assert.equal(b.shots.length, 1);
});

test('saving to a page on the box takes its picture again', async () => {
  const b = boxPageBox();
  await b.at(9, 0);
  assert.equal(b.shots.length, 1);
  b.now = new Date(2026, 11, 21, 9, 10, 0);
  b.player.pageChanged('cafe');
  await b.at(9, 10, 4);
  assert.equal(b.shots.length, 1, 'not before 5 seconds with no change');
  await b.at(9, 10, 5);
  assert.equal(b.shots.length, 2, 'taken again at 9:10:05');
  assert.deepEqual(b.screen(), ['/run/tvbox/web/page-2.png'], 'the new picture replaces the old');
  await b.at(9, 30);
  assert.equal(b.shots.length, 2, 'and then back to its refresh');
  // Two saves: 5 seconds from the last.
  b.now = new Date(2026, 11, 21, 9, 40, 0);
  b.player.pageChanged('cafe');
  b.now = new Date(2026, 11, 21, 9, 40, 3);
  b.player.pageChanged('cafe');
  await b.at(9, 40, 5);
  assert.equal(b.shots.length, 2);
  await b.at(9, 40, 8);
  assert.equal(b.shots.length, 3);
});

test('a changed page whose picture fails is tried again a minute later', async () => {
  const b = boxPageBox();
  await b.at(9, 0);
  b.now = new Date(2026, 11, 21, 9, 10, 0);
  b.player.pageChanged('cafe');
  b.pageFails = true;
  await b.at(9, 10, 5);
  assert.equal(b.shots.length, 2);
  b.pageFails = false;
  await b.at(9, 11, 4);
  assert.equal(b.shots.length, 2);
  await b.at(9, 11, 5);
  assert.equal(b.shots.length, 3);
  assert.deepEqual(b.screen(), ['/run/tvbox/web/page-2.png']);
  await b.at(9, 40);
  assert.equal(b.shots.length, 3, 'then back to its refresh');
});

test("saving to another page leaves a website's refresh alone", async () => {
  const b = boxPageBox();
  await b.at(9, 0);
  b.now = new Date(2026, 11, 21, 9, 10, 0);
  b.player.pageChanged('bakery');
  await b.at(9, 10, 5);
  await b.at(9, 59, 59);
  assert.equal(b.shots.length, 1, 'no new picture before 10:00');
  await b.at(10, 0);
  assert.equal(b.shots.length, 2);
});

// ---- Live pages ----

// A box playing Morning: the photos or videos named and the websites given
// ({ url, showSeconds, … }), with two fake pages. run(seconds) goes on second
// by second, each item staying for its time; `onTv()` says what is in front.
function liveBox(items, sites, more = {}) {
  const b = box(items.length ? { photos: items.slice() } : {}, Object.assign({ pages: (it) => [new FakePage(it, 2), new FakePage(it, 3)] }, more));
  Object.assign(b, { seconds: 0, loadSeconds: 1, loads: [], waiting: [], result: {}, video: null, most: 0, since: null, on: null });
  b.day = [{ from: '01-01', to: '12-31' }];
  b.set = (filters) => { b.files[ROOT + '/filters.json'] = JSON.stringify({ filters }); };
  b.set([{ name: 'Morning', uploads_after: items.length ? 0 : undefined, websites: sites, schedule: b.day }]);
  b.settle = async () => { for (let i = 0; i < 20; i++) { await new Promise((r) => setImmediate(r)); await b.player.fronted(); } };
  b.onTv = () => {
    const page = b.pages.find((p) => p.workspace === b.screen.inFront);
    if (page) return page.at ? 'live ' + page.at : 'an empty page';
    const file = b.mpv.playing();
    return file ? file.split('/').pop() : 'black';
  };
  b.front = () => b.pages.find((p) => p.workspace === b.screen.inFront);
  b.run = async (seconds, each = () => {}) => {
    for (let i = 0; i < seconds; i++) {
      await b.tick();
      await b.settle();
      each(b.onTv());
      b.now = new Date(+b.now + 1000);
      b.seconds++;
      for (const p of b.pages) if (!p.held && p.video > 0) p.video -= b.loops ? 0 : 1000;
      for (const go of b.waiting.splice(0)) go();
      await b.settle();
      const entry = b.mpv.pos === -1 ? null : b.mpv.entries[b.mpv.pos];
      if (!entry) { b.on = null; continue; }
      if (b.on !== entry.id) Object.assign(b, { on: entry.id, since: b.seconds - 1 });
      const stays = /image-display-duration=([\w.]+)/.exec(entry.options);
      const lasts = stays ? (stays[1] === 'inf' ? Infinity : Number(stays[1])) : b.videoSeconds && /mp4$/.test(entry.filename) ? b.videoSeconds : 10;
      if (b.seconds - b.since >= lasts) { b.mpv.finish(); await b.settle(); }
    }
  };
  // Goes on until `what` is in front.
  b.until = async (what, most = 120) => {
    const there = () => (what instanceof RegExp ? what.test(b.onTv()) : b.onTv() === what);
    for (let i = 0; i < most && !there(); i++) await b.run(1);
    assert.ok(there(), b.onTv() + ', not ' + what + '\n' + b.logs.join('\n'));
  };
  return b;
}
const LIVE = 'live ' + S1;
const warned = (b, text) => b.logs.filter((l) => l === 'WARNING: ' + text).length;
const A = '00001-a.jpg';

test('a page comes up at its turn', async () => {
  const b = liveBox([A], [{ url: S1, refreshMinutes: 60 }]);
  await b.until(LIVE);
  await b.until(A);
  assert.ok(b.pages.every((p) => p.held || !p.at), 'its videos wait');
  // a's time is over, between two ticks.
  while (b.onTv() === A && !b.mpv.entries[b.mpv.pos + 1].filename.includes('/web/')) await b.run(1);
  b.mpv.finish();
  await b.settle();
  assert.equal(b.onTv(), LIVE, 'without waiting for the next tick');
  assert.equal(b.front().held, false);
  // And a back once it is drawn.
  await b.run(1);
  b.mpv.draws = false;
  b.mpv.finish();
  await b.settle();
  assert.equal(b.onTv(), LIVE, 'not before a is drawn');
  b.mpv.drawn();
  await b.settle();
  assert.equal(b.onTv(), A);
});

test('a page that turns up during its turn is shown then', async () => {
  const b = liveBox([A], [{ url: S1, showSeconds: 180 }]);
  await b.until(LIVE);
  await b.until(A, 200);
  for (const p of b.pages) if (p.at) p.crash();
  b.loadSeconds = 25;
  await b.until(/^page-/);
  const turn = b.mpv.entries[b.mpv.pos].id;
  await b.until(LIVE, 150);
  assert.equal(b.mpv.entries[b.mpv.pos].id, turn, 'in the same turn');
});

test("a page that loads too late doesn't cover the next item", async () => {
  const b = liveBox(['00001-a.mp4'], [{ url: S1 }]);
  b.videoSeconds = 40;
  await b.until(LIVE);
  await b.until('00001-a.mp4');
  for (const p of b.pages) if (p.at) p.crash();
  b.loadSeconds = 55; // past its turn
  const seen = [];
  await b.run(70, (on) => seen.push(on));
  assert.ok(!seen.includes(LIVE), seen.join(' '));
  assert.equal(b.onTv(), '00001-a.mp4');
});

test("a page doesn't stay up over black", async () => {
  const b = liveBox([A], [{ url: S1 }]);
  await b.until(LIVE);
  b.files[ROOT + '/override.json'] = JSON.stringify({ black: true, setAt: +b.now, untilCleared: true });
  await b.run(2);
  assert.equal(b.onTv(), 'black');
  assert.equal(b.screen.inFront, 1);
  delete b.files[ROOT + '/override.json'];
  await b.until(LIVE);
  b.set([{ name: 'Morning', uploads_after: 0, websites: [{ url: S1 }], schedule: [] }]);
  await b.run(2);
  assert.equal(b.onTv(), 'black');
});

test('a page whose browser stops gives way to its picture', async () => {
  const b = liveBox([A], [{ url: S1, showSeconds: 60 }]);
  await b.until(LIVE);
  const loads = b.loads.length;
  const playing = b.mpv.playing();
  b.front().crash();
  await b.settle();
  assert.equal(b.onTv(), playing.split('/').pop(), 'at once');
  await b.run(1);
  const said = 'The page ' + S1 + ' stopped (its browser stopped, signal SIGKILL); showing its last picture.';
  assert.equal(warned(b, said), 1);
  await b.until(LIVE);
  assert.ok(b.loads.length > loads);
  assert.equal(warned(b, said), 1);
});

test('a page that hangs gives way to its picture', async () => {
  const b = liveBox([A], [{ url: S1, showSeconds: 600 }]);
  await b.until(LIVE);
  const loads = b.loads.length;
  await b.run(3);
  b.front().hung = true;
  const seen = [];
  await b.run(21, (on) => seen.push(on));
  assert.ok(seen.some((on) => /^page-\d/.test(on)), seen.join(' '));
  assert.equal(warned(b, 'The page ' + S1 + ' stopped (it stopped answering); showing its last picture.'), 1);
  await b.until(LIVE, 70);
  assert.ok(b.loads.length > loads);
});

// The seconds each turn of an item lasts, over `seconds`, without the first
// and the last, which may be cut: { what is in front: [seconds, ...] }.
async function turnsOf(b, seconds) {
  const turns = [];
  await b.run(seconds, (on) => {
    const last = turns[turns.length - 1];
    if (last && last.on === on) last.seconds++; else turns.push({ on, seconds: 1 });
  });
  const out = {};
  for (const { on, seconds: n } of turns.slice(1, -1)) (out[on] = out[on] || []).push(n);
  return out;
}

test('a page stays until its video has played', async () => {
  const b = liveBox([A], [{ url: S1, refreshMinutes: 60, wholeVideo: true }]);
  b.length = 25.5;
  await b.until(LIVE);
  const turns = await turnsOf(b, 120);
  assert.ok(turns[LIVE].length >= 2);
  // The clock here goes by whole seconds: 26 of them hold 25.5 and the half more.
  assert.deepEqual([[...new Set(turns[LIVE])], [...new Set(turns[A])]], [[26], [10]]);
  const given = b.mpv.commands.filter((c) => c[0] === 'loadfile' && /web\/page-/.test(c[1])).map((c) => /image-display-duration=([\d.]+)/.exec(c[4])[1]);
  assert.equal(given.pop(), '26');
});

test("a video shorter than the page's time doesn't cut it short", async () => {
  const b = liveBox([A], [{ url: S1, refreshMinutes: 60, wholeVideo: true, showSeconds: 40 }]);
  b.length = 15;
  await b.until(LIVE);
  assert.deepEqual([...new Set((await turnsOf(b, 160))[LIVE])], [40]);
});

test('a page that should not show its whole video has its own time', async () => {
  const b = liveBox([A], [{ url: S1, refreshMinutes: 60 }]);
  b.length = 25;
  await b.until(LIVE);
  assert.deepEqual([...new Set((await turnsOf(b, 60))[LIVE])], [10]);
  // Turned on, it needs no other load.
  b.set([{ name: 'Morning', uploads_after: 0, websites: [{ url: S1, refreshMinutes: 60, wholeVideo: true }], schedule: b.day }]);
  await b.run(60);
  const loads = b.loads.length;
  assert.deepEqual([...new Set((await turnsOf(b, 120))[LIVE])], [26]);
  assert.equal(b.loads.length, loads);
});

test('a page with no video keeps its own time', async () => {
  const b = liveBox([A], [{ url: S1, refreshMinutes: 60, wholeVideo: true }, { url: S2, refreshMinutes: 60, wholeVideo: true, showSeconds: 40 }]);
  await b.until('live ' + S2);
  const turns = await turnsOf(b, 200);
  assert.deepEqual([[...new Set(turns[LIVE])], [...new Set(turns['live ' + S2])]], [[10], [40]]);
});

test('a changed video changes the turn', async () => {
  const b = liveBox([A], [{ url: S1, refreshMinutes: 1, wholeVideo: true }]);
  b.length = 25;
  await b.until(LIVE);
  await b.until(A);
  b.length = 15;
  const before = b.loads.length;
  while (b.loads.length === before) await b.run(1);
  await b.run(b.loadSeconds + 1);
  const turns = (await turnsOf(b, 200))[LIVE];
  assert.ok(turns.length >= 3 && turns.slice(1).every((n) => n === 16), JSON.stringify(turns));
});

test('a page that stopped keeps its last length', async () => {
  const b = liveBox([A], [{ url: S1, refreshMinutes: 60, wholeVideo: true }]);
  b.length = 25;
  await b.until(LIVE);
  await b.until(A);
  for (const p of b.pages) if (p.at) p.crash();
  b.wontStart = true;
  const turns = await turnsOf(b, 90);
  const [picture] = Object.keys(turns).filter((on) => /^page-/.test(on));
  assert.ok(turns[picture].length && turns[picture].every((n) => n === 26), JSON.stringify(turns));
});

test('whether the whole video counts is as what plays has it now', async () => {
  const b = liveBox([A], [{ url: S1, refreshMinutes: 60, wholeVideo: true }, { url: S2, refreshMinutes: 60 }]);
  await b.until(LIVE);
  await b.until('live ' + S2);
  const [one, two] = [S1, S2].map((url) => b.pages.find((p) => p.at === url));
  assert.deepEqual([one.whole(), two.whole()], [true, false]);
  b.set([{ name: 'Morning', uploads_after: 0, websites: [{ url: S1, refreshMinutes: 60 }, { url: S2, refreshMinutes: 60, wholeVideo: true }], schedule: b.day }]);
  await b.run(2);
  assert.deepEqual([one.whole(), two.whole()], [false, true]);
  // Two that play together: either is enough.
  b.set([{ name: 'Morning', websites: [{ url: S1, wholeVideo: true }], schedule: b.day }, { name: 'News', websites: [{ url: S1 }, { url: S2 }], schedule: b.day }]);
  b.files[ROOT + '/override.json'] = JSON.stringify({ filters: ['News', 'Morning'], setAt: +b.now, expires: null, untilCleared: true });
  await b.run(30);
  const again = b.pages.find((p) => p.at === S1);
  assert.equal(again.whole(), true);
});

test('a site that refused has no live page', async () => {
  const b = liveBox([A], [{ url: S1 }]);
  b.result = { refused: 'it answered 403 Forbidden' };
  const seen = new Set();
  await b.run(60, (on) => seen.add(on));
  assert.deepEqual([...seen].filter((on) => on.startsWith('live') || on === 'an empty page'), []);
  assert.ok([...seen].some((on) => /^page-/.test(on)), 'the note has its turns');
});

test("a browser that won't start leaves pictures as they are", async () => {
  const b = liveBox([A], [{ url: S1, refreshMinutes: 1 }], { savedPicture: () => '/run/tvbox/web/saved-1.png' });
  b.wontStart = true;
  const seen = {};
  await b.run(3600, (on) => { seen[on] = (seen[on] || 0) + 1; });
  assert.deepEqual(Object.keys(seen).sort(), [A, 'saved-1.png']);
  assert.ok(seen['saved-1.png'] > 1500, JSON.stringify(seen));
  assert.ok(b.loads.length <= 61 && b.loads.length > 30, String(b.loads.length));
  for (let i = 1; i < b.loads.length; i++) assert.ok(b.loads[i].at - b.loads[i - 1].at >= 60);
  assert.equal(b.logs.filter((l) => /^WARNING/.test(l)).length, 1, b.logs.join('\n'));
});

test("a half-loaded page doesn't cover a good picture", async () => {
  const b = liveBox([A], [{ url: S1, refreshMinutes: 1 }]);
  await b.until(LIVE);
  await b.run(30);
  const good = b.pages.find((p) => p.at);
  b.result = { incomplete: '/menu.js: ERR_NAME_NOT_RESOLVED' };
  const half = new Set();
  const load = FakePage.prototype.load;
  for (const p of b.pages) p.load = async (...args) => { const r = await load.apply(p, args); half.add(p); return r; };
  let shown = 0;
  await b.run(600, () => { if (b.front() && half.has(b.front()) && b.front() !== good) shown++; });
  assert.ok(half.size, 'it was loaded again');
  assert.equal(shown, 0);
  let live = 0;
  await b.run(3600, (on) => { if (on === LIVE) live++; });
  assert.ok(live > 0, 'after an hour it is shown, running');
  assert.ok(half.has(b.pages.find((p) => p.at === S1)));
});

test('a page that fails to load again keeps running', async () => {
  const b = liveBox([], [{ url: S1, refreshMinutes: 1 }]);
  await b.until(LIVE);
  const page = b.front();
  const loads = b.loads.length;
  b.result = { error: 'net::ERR_NAME_NOT_RESOLVED' };
  await b.run(150, (on) => assert.equal(on, LIVE));
  assert.ok(b.loads.length - loads >= 2, String(b.loads.length - loads));
  assert.ok(b.front() === page && !page.held && page.at === S1);
});

test('a page waits for its video before it is loaded again', async () => {
  const b = liveBox([], [{ url: S1, refreshMinutes: 1 }]);
  b.video = 180 * 1000;
  await b.until(LIVE);
  const from = b.seconds;
  await b.run(300);
  const again = b.loads.filter((l) => l.at > from);
  assert.ok(again.length >= 1 && again[0].at - from >= 180 && again[0].at - from <= 200, JSON.stringify(again.map((l) => l.at - from)));
});

test('a video that never ends holds a page for an hour', async () => {
  const b = liveBox([], [{ url: S1, refreshMinutes: 1 }]);
  b.video = 30000;
  b.loops = true;
  await b.until(LIVE);
  const first = b.loads[0].at;
  await b.run(62 * 60);
  const again = b.loads.slice(1).map((l) => l.at - first);
  assert.equal(again.length, 1, JSON.stringify(again));
  assert.ok(again[0] >= 3660 && again[0] <= 3675, String(again[0]));
});

test('a page with no video is loaded again when due', async () => {
  const b = liveBox([], [{ url: S1, refreshMinutes: 5 }]);
  await b.until(LIVE);
  const old = b.front();
  b.loadSeconds = 8;
  await b.run(299 - b.seconds + b.loads[0].at, (on) => assert.equal(on, LIVE));
  assert.equal(b.loads.length, 1);
  const seen = [];
  await b.run(14, (on) => { assert.equal(on, LIVE, 'no black between'); seen.push(b.front() === old); });
  assert.equal(b.loads.length, 2);
  assert.equal(b.loads[1].front, old.workspace, 'out of sight');
  assert.ok(seen.filter(Boolean).length >= 7 && !seen.pop(), seen.join());
  assert.equal(old.at, null, 'and the old one goes');
});

test("a change to a page's files doesn't wait for its video", async () => {
  const at = 'http://tvbox.local:8090/menu/';
  const b = liveBox([], [{ url: at, refreshMinutes: 60 }]);
  b.video = 30000;
  b.loops = true;
  await b.run(10);
  assert.ok(b.front() && b.front().at, b.onTv());
  b.player.pageChanged('menu');
  const from = b.seconds;
  await b.run(10);
  assert.equal(b.loads.length, 2);
  assert.ok(b.loads[1].at - from >= 5 && b.loads[1].at - from <= 6, String(b.loads[1].at - from));
});

test('a page that plays by itself is opened again at a new IP', async () => {
  const state = { address: null };
  const b = liveBox([], [{ url: 'http://tvbox.local:8090/menu/', refreshMinutes: 1440 }], { readAddress: () => state.address });
  b.video = 30000;
  b.loops = true;
  await b.run(10);
  assert.equal(b.onTv(), 'live http://127.0.0.1:8090/menu/');
  state.address = '10.0.0.25';
  await b.run(5);
  assert.equal(b.onTv(), 'live http://10.0.0.25:8090/menu/');
  await b.run(60);
  assert.equal(b.loads.length, 2);
});

const PLACE = { show: true, place: { name: 'Portland', region: 'Oregon', country: 'United States', latitude: 45.5, longitude: -122.7 } };
const coded = { readAddress: () => '10.0.0.25', makeAddressCode: async () => ({ size: 116, stride: 464, pixels: Buffer.alloc(8) }) };
test('the strip over a page keeps the time', async () => {
  const b = liveBox([A], [{ url: S1, showSeconds: 600 }], coded);
  b.files[ROOT + '/overlay.json'] = JSON.stringify(PLACE);
  const over = [];
  const show = FakePage.prototype.show;
  for (const p of b.pages) p.show = () => { over.push(p.over); return show.call(p); };
  await b.until(LIVE);
  assert.ok(over.length && over.every((o) => o.code && o.strip), 'there from the moment it is up');
  const said = () => b.front().over.strip.lines[0][0].text;
  const before = said();
  await b.run(61);
  const { timeText } = require('../overlay.js');
  assert.notEqual(said(), before);
  assert.equal(said(), timeText(new Date(+b.now - 1000)));
  const { strip, code } = b.front().over;
  assert.deepEqual([strip.size, strip.margin, code.side, code.margin], [42, 24, 116, 24]);
  // On a 4K TV a page's pixels are twice its own.
  b.screen.panel = { width: 3840, height: 2160 };
  await b.run(2);
  assert.deepEqual([b.front().over.strip.size, b.front().over.code.side], [41.5, 58]);
});

test('a live page that hides the address code has none', async () => {
  const b = liveBox([], [{ url: S1, hideAddressCode: true }, { url: S2 }], coded);
  b.files[ROOT + '/overlay.json'] = JSON.stringify(PLACE);
  await b.until(LIVE);
  assert.ok(b.front().over.code === null && b.front().over.strip);
  await b.until('live ' + S2);
  assert.ok(b.front().over.code);
});

test('a box that plays no website runs no browser', async () => {
  const b = liveBox([A], [{ url: S1 }]);
  await b.until(LIVE);
  b.set([{ name: 'Videos', uploads_after: 0, schedule: b.day }]);
  await b.run(10);
  assert.deepEqual(b.pages.map((p) => p.running), [false, false]);
  assert.equal(b.onTv(), A);
});

test('a long round of pages uses two browsers', async () => {
  const sites = Array.from({ length: 10 }, (_, i) => ({ url: 'https://s' + i + '.example/', refreshMinutes: 60 }));
  const b = liveBox([], sites);
  b.loadSeconds = 4;
  await b.run(60); // a picture of each, once
  const up = {};
  await b.run(220, (on) => { up[on] = (up[on] || 0) + 1; });
  assert.equal(b.most, 2);
  for (const { url } of sites) assert.ok(up['live ' + url] >= 10, url + ': ' + JSON.stringify(up));
});

test('a browser is replaced after a day', async () => {
  const b = liveBox([A], [{ url: S1, refreshMinutes: 1440, showSeconds: 30 }]);
  await b.until(LIVE);
  const page = b.front();
  page.startedAt -= 24 * 60 * 60 * 1000;
  const loads = b.loads.length;
  await b.run(5);
  assert.ok(page.running && b.onTv() === LIVE, 'not while it is on the TV');
  await b.until(A);
  await b.run(2);
  assert.ok(!page.running || page.age < 10000);
  await b.until(LIVE);
  assert.ok(b.loads.length > loads && b.front().age < 60 * 1000);
});

test('a page in a long round is loaded in time for its turn', async () => {
  const photos = Array.from({ length: 30 }, (_, i) => String(i + 1).padStart(5, '0') + '-p.jpg');
  const b = liveBox(photos, [{ url: S1, refreshMinutes: 1 }]);
  await b.run(330);
  const from = b.loads.length;
  const turns = [];
  await b.run(930, () => { const on = b.mpv.playing(); if (turns[turns.length - 1] !== on) { turns.push(on); } });
  assert.equal(b.loads.length - from, 3, 'once a round');
  for (const l of b.loads.slice(from)) assert.equal(l.front, 1);
  assert.equal(b.pages.filter((p) => p.at === S1).length, 1, 'the load before it is let go');
  const shown = b.logs.filter((l) => l === 'Morning: showing ' + S1).length;
  assert.ok(shown >= 4, String(shown));
});

test('the player comes back to the front though the screen failed once', async () => {
  const b = liveBox([A], [{ url: S1, showSeconds: 60 }]);
  await b.until(LIVE);
  b.wontStart = true;
  b.screen.frontErrors = 1;
  b.front().crash();
  await b.settle();
  assert.notEqual(b.screen.inFront, 1);
  await b.run(2);
  assert.equal(b.screen.inFront, 1);
});

test('a page that stops as soon as it has loaded is loaded once a minute', async () => {
  const b = liveBox([A], [{ url: S1, refreshMinutes: 60 }]);
  const load = FakePage.prototype.load;
  for (const p of b.pages) p.load = async (...args) => { const r = await load.apply(p, args); p.crash(); return r; };
  await b.run(300);
  assert.ok(b.loads.length >= 4 && b.loads.length <= 6, String(b.loads.length));
  assert.equal(b.logs.filter((l) => /^WARNING: The page/.test(l)).length, 1, b.logs.join('\n'));
});

test('a page on its way to the front is not loaded over', async () => {
  const S3 = 'https://s3.example/';
  const b = liveBox([], [{ url: S1, refreshMinutes: 60 }, { url: S2, refreshMinutes: 60 }, { url: S3, refreshMinutes: 60 }]);
  await b.run(60);
  await b.until('live ' + S1);
  while (!b.pages.some((p) => p.at === S2)) await b.run(1);
  const page = b.pages.find((p) => p.at === S2);
  let go;
  const held = new Promise((r) => { go = r; });
  page.draw = async () => { await held; };
  b.mpv.finish();
  const loads = b.loads.length;
  const nap = () => new Promise((r) => setTimeout(r, 20));
  await b.tick(); await nap(); await b.tick(); await nap();
  assert.ok(b.loads.slice(loads).every((l) => l.workspace !== page.workspace), JSON.stringify(b.loads.slice(loads)));
  go();
  await b.settle();
  assert.equal(b.onTv(), 'live ' + S2);
});

test("a page that hangs before its turn shows its picture, not the page before it", async () => {
  const b = liveBox([], [{ url: S1, refreshMinutes: 60 }, { url: S2, refreshMinutes: 60 }]);
  await b.until('live ' + S2);
  await b.until(LIVE);
  b.pages.find((p) => p.at === S2).hung = true;
  const seen = [];
  await b.run(14, (on) => seen.push(on));
  const from = seen.findIndex((on) => on !== LIVE);
  assert.ok(from >= 0 && from <= 10 && /^page-/.test(seen[from]), seen.join(' '));
});

test('no page is loaded while there is no TV', async () => {
  const b = liveBox([A], [{ url: S1 }]);
  await b.until(LIVE);
  await b.until(A);
  b.screen.there = false;
  const loads = b.loads.length;
  await b.run(100);
  assert.equal(b.loads.length, loads);
  b.screen.there = true;
  await b.run(100);
  assert.ok(b.loads.length > loads);
});

test('a page shown by two playlists in turn is let go with the first', async () => {
  const b = liveBox([A], [{ url: S1 }]);
  await b.until(LIVE);
  b.set([{ name: 'Evening', websites: [{ url: S1 }, { url: S2 }], schedule: b.day }]);
  await b.until('live ' + S2);
  await b.until(LIVE);
});

(async () => {
  for (const [name, fn] of tests) {
    try { await fn(); passed++; } catch (e) { console.error('FAIL: ' + name + '\n  ' + e.message); process.exitCode = 1; }
  }
  console.log(passed + ' passed' + (process.exitCode ? ', some FAILED' : ''));
})();
