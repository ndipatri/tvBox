// Tests for the box's website (scheduler/website.js), run with Node:
//   node scheduler/tests/website.test.js
// The handler is called directly, with fake files and a fixed time.
'use strict';
const assert = require('assert');
const config = require('../config.js');
const { createWebsite } = require('../website.js');
const { withBox } = require('./hosted_page.js');

const ROOT = '/home/test/video-scheduler';
const OVERRIDE = ROOT + '/override.json';
const SIX_PM = new Date(2026, 9, 20, 18, 0);

let passed = 0;
const tests = [];
function test(name, fn) { tests.push([name, fn]); }

// A website with fake files. `dirs` maps folder paths (relative to the
// video folder) to the names in them.
const STARTING = require('fs').readFileSync(require('path').join(__dirname, '..', '..', 'playlists', 'filters.json'), 'utf8');
const TAGS = ROOT + '/tags.json';
const FILTERS = ROOT + '/filters.json';
const GITHUB = ROOT + '/github-filters.json';

// A website with fake files. `dirs` maps folder paths (relative to the
// video folder) to the names in them. `extra`: filters (default: the starting
// set), tags, files, now, log, filtersChanged.
function site(dirs = {}, extra = {}) {
  const files = Object.assign({}, extra.files || {});
  // Custom filters if given; the GitHub filters (by default the repo's) unless only custom ones are given.
  if (extra.filters) files[FILTERS] = JSON.stringify({ filters: extra.filters });
  if (extra.github) files[GITHUB] = JSON.stringify({ filters: extra.github });
  else if (!extra.filters) files[GITHUB] = STARTING;
  if (extra.tags) files[TAGS] = JSON.stringify({ tags: extra.tags });
  const folders = { [ROOT]: [] };
  for (const [k, v] of Object.entries(dirs)) {
    folders[ROOT + '/' + k] = folders[ROOT + '/' + k] || [];
    for (const n of v) if (!folders[ROOT + '/' + k].includes(n)) folders[ROOT + '/' + k].push(n);
    const parts = k.split('/');
    for (let i = 0; i < parts.length; i++) {
      const parent = [ROOT].concat(parts.slice(0, i)).join('/');
      folders[parent] = folders[parent] || [];
      if (!folders[parent].includes(parts[i])) folders[parent].push(parts[i]);
    }
  }
  const sync = { running: false, started: 0 };
  const w = createWebsite({
    config,
    videoRoot: ROOT,
    now: () => extra.now || SIX_PM,
    readText: (p) => (p in files ? files[p] : null),
    readTail: (p, bytes) => (p in files ? files[p].slice(-bytes) : null),
    startSync: () => {
      if (sync.running) return false;
      sync.running = true;
      sync.started++;
      return true;
    },
    writeText: (p, text) => { if (extra.cantWrite && extra.cantWrite(p)) throw new Error('ENOSPC'); files[p] = text; },
    removeFile: (p) => { delete files[p]; },
    listFolder: (p) => (p in folders ? folders[p].slice() : null),
    // Uploads are portrait unless named otherwise, as in player.test.js.
    mediaSize: (p) => {
      const n = p.split('/').pop();
      if (n.includes('broken')) return null;
      if (n.includes('wide')) return { width: 160, height: 96 };
      if (n.includes('square')) return { width: 100, height: 100 };
      return { width: 96, height: 160 };
    },
    // As on the box, but in `files`: whole or not at all, and never over one.
    keepCopy: (at, paths) => {
      if (Object.keys(files).some((p) => p.startsWith(at + '/'))) return;
      if (extra.cantWrite && extra.cantWrite(at)) throw new Error('ENOSPC');
      for (const p of paths) if (p in files) files[at + p.slice(ROOT.length)] = files[p];
    },
    log: extra.log,
    filtersChanged: extra.filtersChanged,
    beforeRemove: extra.beforeRemove,
    readAddress: 'address' in extra ? () => extra.address : () => '10.0.0.25',
    snapshot: extra.snapshot,
    powerReading: extra.powerReading,
    geocode: extra.geocode,
    pages: extra.pages,
    hostname: 'tvbox',
  });
  const call = async (method, path, body, headers = {}) => {
    const r = await w.handle({ method, path, headers, body: body === undefined ? '' : JSON.stringify(body) });
    return Object.assign({}, r, { json: r.type === 'application/json' ? JSON.parse(r.body) : null });
  };
  const override = () => (OVERRIDE in files ? JSON.parse(files[OVERRIDE]) : null);
  return { files, folders, call, override, sync };
}

const show = (s, body) => s.call('POST', '/api/show', body);
// Saves filters as a page just opened does: with the version that came with the list.
const save = async (s, filters) => s.call('POST', '/api/filters', { filters, version: (await s.call('GET', '/api/filters')).json.version });

// The page's own script must compile, or none of its buttons work.
function assertScriptCompiles(page) {
  for (const part of page.split('<script>').slice(1)) new (require('vm').Script)(part.split('</script>')[0]);
}

// ---- Shows what is on screen ----

test('the website shows what is on screen now', async () => {
  const s = site();
  s.files[ROOT + '/status'] = 'Halloween kid (scheduled until 7:30 PM)\n';
  const r = await s.call('GET', '/api/status');
  assert.equal(r.status, 200);
  assert.equal(r.json.status, 'Halloween kid (scheduled until 7:30 PM)');
});

test('the website says when the box has not started yet', async () => {
  const s = site();
  const r = await s.call('GET', '/api/status');
  assert.equal(r.status, 200);
  assert.equal(r.json.status, null);
});

// ---- Shows filters for a while ----

// A box with something for each starting filter, and for Family.
const FULL = { halloween: ['fuzzy.mp4'], 'halloween/grownup': ['jump.mp4'], thanksgiving: ['dusk.mp4'], photos: ['00001-a.jpg'] };
const FAMILY = { name: 'Family', items: ['photos/00001-a.jpg'], schedule: [] };
const fullSite = (extra) => site(FULL, Object.assign({ filters: [FAMILY], github: JSON.parse(STARTING).filters }, extra));

test('the website shows a playlist until the schedule changes', async () => {
  const s = fullSite();
  const r = await show(s, { filters: ['Halloween grownup'], until: 'schedule' });
  assert.equal(r.status, 200, r.body);
  assert.deepEqual(s.override(), { filters: ['Halloween grownup'], setAt: +SIX_PM, expires: null, untilCleared: false });
  assert.equal(r.json.message, 'Showing Halloween grownup until the schedule next changes.');
});

test('the website shows playlists for a number of minutes', async () => {
  const s = fullSite();
  const r = await show(s, { filters: ['Halloween kid', 'Thanksgiving', 'Halloween kid'], until: 30 });
  assert.equal(r.status, 200, r.body);
  assert.deepEqual([s.override().filters, s.override().expires], [['Halloween kid', 'Thanksgiving'], +SIX_PM + 30 * 60 * 1000]);
  assert.equal(r.json.message, 'Showing Halloween kid + Thanksgiving until 6:30 PM, then back to the schedule.');
});

test('the website turns the screen black', async () => {
  const s = fullSite();
  const r = await show(s, { target: 'black', until: 'schedule' });
  assert.equal(s.override().black, true);
  assert.equal(r.json.message, 'Showing black until the schedule next changes.');
});

// ---- Back to the schedule ----

test('the website goes back to the schedule', async () => {
  const s = fullSite();
  s.files[OVERRIDE] = JSON.stringify({ filters: ['Family'], setAt: +SIX_PM, expires: null, untilCleared: true });
  const r = await s.call('POST', '/api/schedule');
  assert.equal(s.override(), null);
  assert.equal(r.json.message, 'Override cancelled. Following the schedule.');
});

// ---- Refuses bad choices ----

test("the website refuses a playlist it doesn't have", async () => {
  const s = fullSite();
  const r = await show(s, { filters: ['Easter'] });
  assert.equal(r.status, 400, r.body);
  assert.equal(r.json.error, 'No playlist called Easter on the box.');
  assert.equal(s.override(), null);
});

test('the website refuses to show nothing', async () => {
  const s = fullSite();
  for (const body of [{ filters: [] }, { filters: [], items: [] }, {}, { tags: ['halloween'] }]) {
    const r = await show(s, body);
    assert.deepEqual([r.status, r.json.error], [400, 'Pick one or more playlists, photos or videos to play.'], JSON.stringify(body));
  }
  // A tag beside a playlist isn't passed over in silence.
  assert.match((await show(s, { tags: ['halloween'], filters: ['Family'] })).json.error, /^The box has no tags now/);
  assert.equal(s.override(), null);
});

test("the website refuses minutes that aren't a whole number above zero", async () => {
  const s = fullSite();
  for (const until of [0, -5, 2.5, 'soon']) {
    const r = await show(s, { filters: ['Halloween kid'], until });
    assert.equal(r.status, 400, String(until));
    assert.ok(r.json.error.startsWith('Not a number of minutes'), r.json.error);
  }
  assert.equal(s.override(), null);
});

// ---- Lists what can be played ----

test('the website lists the playlists as choices', async () => {
  const r = await fullSite().call('GET', '/api/choices');
  assert.deepEqual(r.json, { filters: ['Family', 'Halloween kid', 'Halloween grownup', 'Thanksgiving', 'New Year', 'Christmas'] });
});

// ---- A picture of the TV ----

test('the website answers with a picture of the TV', async () => {
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
  const s = site({}, { snapshot: async () => ({ jpeg, turned: 270 }) });
  const r = await s.call('GET', '/api/tv');
  assert.equal(r.status, 200);
  assert.equal(r.type, 'image/jpeg');
  assert.ok(Buffer.isBuffer(r.body) && r.body.equals(jpeg));
  assert.deepEqual(r.headers, { 'X-Turned': '270' });
});

test("the website says when it can't see the TV", async () => {
  for (const s of [site({}, { snapshot: async () => null }), site()]) {
    const r = await s.call('GET', '/api/tv');
    assert.equal(r.status, 503);
    assert.deepEqual(r.json, { error: "Can't see the TV right now." });
  }
});

test('the website says when the TV is black', async () => {
  const s = site({}, { snapshot: async () => ({ black: 'The TV is black: nothing is on now.' }) });
  const r = await s.call('GET', '/api/tv');
  assert.equal(r.status, 503);
  assert.deepEqual(r.json, { error: 'The TV is black: nothing is on now.', black: true });
});

// ---- Which way the TV faces ----

test('the website saves which way the TV faces', async () => {
  const logs = [];
  const s = site({}, { log: (m) => logs.push(m) });
  assert.equal((await s.call('GET', '/api/screen')).json.orientation, 'portrait');
  const r = await s.call('POST', '/api/screen', { orientation: 'landscape' });
  assert.equal(r.status, 200, r.body);
  assert.match(r.json.message, /landscape TV/);
  assert.equal(JSON.parse(s.files[ROOT + '/screen.json']).orientation, 'landscape');
  assert.ok(logs.includes('Screen: landscape.'), logs.join('\n'));
  assert.equal((await s.call('GET', '/api/screen')).json.orientation, 'landscape');
});

test('the website refuses an unknown orientation', async () => {
  const s = site();
  const r = await s.call('POST', '/api/screen', { orientation: 'sideways' });
  assert.equal(r.status, 400);
  assert.ok(!((ROOT + '/screen.json') in s.files));
});

test('the website saves a flip for the way the TV faces', async () => {
  const logs = [];
  const s = site({}, { log: (m) => logs.push(m) });
  assert.deepEqual((await s.call('GET', '/api/flip')).json, { portrait: false, landscape: false });
  const r = await s.call('POST', '/api/flip', { orientation: 'portrait', flipped: true });
  assert.equal(r.status, 200, r.body);
  assert.equal(r.json.message, 'The picture is turned over for a portrait TV.');
  assert.ok(logs.includes('Picture: turned over for a portrait TV.'), logs.join('\n'));
  assert.deepEqual((await s.call('GET', '/api/flip')).json, { portrait: true, landscape: false });
  await s.call('POST', '/api/flip', { orientation: 'landscape', flipped: true });
  assert.deepEqual(JSON.parse(s.files[ROOT + '/flip.json']), { portrait: true, landscape: true }, 'portrait kept');
  const back = await s.call('POST', '/api/flip', { orientation: 'portrait', flipped: false });
  assert.equal(back.json.message, 'The picture is the usual way up for a portrait TV.');
  assert.ok(logs.includes('Picture: the usual way up for a portrait TV.'), logs.join('\n'));
  assert.deepEqual((await s.call('GET', '/api/flip')).json, { portrait: false, landscape: true });
  assert.ok(!((ROOT + '/screen.json') in s.files), "which way the TV faces isn't touched");
});

test("the website refuses a flip it doesn't understand", async () => {
  const s = site();
  for (const body of [{ orientation: 'sideways', flipped: true }, { orientation: 'portrait', flipped: 'yes' }, {}]) {
    const r = await s.call('POST', '/api/flip', body);
    assert.equal(r.status, 400, JSON.stringify(body));
  }
  assert.ok(!((ROOT + '/flip.json') in s.files));
});

test('the website switches the tilt switch on and off', async () => {
  const logs = [];
  const s = site({}, { log: (m) => logs.push(m) });
  assert.deepEqual((await s.call('GET', '/api/tilt')).json, { on: false, closed: 'portrait' }, 'off as shipped');
  const r = await s.call('POST', '/api/tilt', { on: true });
  assert.equal(r.status, 200, r.body);
  assert.equal(r.json.message, 'The box follows the tilt switch on the TV.');
  assert.ok(logs.includes('Tilt switch: on, closed while portrait.'), logs.join('\n'));
  assert.deepEqual(JSON.parse(s.files[ROOT + '/tilt.json']), { on: true, closed: 'portrait' });
  await s.call('POST', '/api/tilt', { on: true, closed: 'landscape' });
  assert.deepEqual((await s.call('GET', '/api/tilt')).json, { on: true, closed: 'landscape' });
  const off = await s.call('POST', '/api/tilt', { on: false });
  assert.equal(off.json.message, "The box doesn't read a tilt switch. Say which way the TV faces when you turn it.");
  assert.ok(logs.includes('Tilt switch: off.'), logs.join('\n'));
  assert.deepEqual((await s.call('GET', '/api/tilt')).json, { on: false, closed: 'landscape' }, 'which way round is kept');
});

test("the website refuses a tilt setting it doesn't understand", async () => {
  const s = site();
  for (const body of [{}, { on: 'yes' }, { on: true, closed: 'sideways' }]) {
    const r = await s.call('POST', '/api/tilt', body);
    assert.equal(r.status, 400, JSON.stringify(body));
  }
  assert.ok(!((ROOT + '/tilt.json') in s.files));
});

// ---- roboPower ----

const POWER = ROOT + '/power.json';

test('the website switches roboPower on and sets its threshold', async () => {
  const logs = [];
  const s = site({}, { log: (m) => logs.push(m) });
  const before = (await s.call('GET', '/api/power')).json;
  assert.ok(before, 'GET /api/power answers JSON');
  assert.equal(before.on, false, 'off as shipped');
  assert.equal(before.threshold, 1000);
  const r = await s.call('POST', '/api/power', { on: true });
  assert.equal(r.status, 200, r.body);
  assert.equal(r.json.message, 'The TV turns on while the device reads more than 1000, and off 5 seconds after it stops.');
  assert.deepEqual(JSON.parse(s.files[POWER]), { on: true, threshold: 1000 });
  assert.ok(logs.includes('roboPower: on, threshold 1000.'), logs.join('\n'));
  const set = await s.call('POST', '/api/power', { threshold: 900 });
  assert.equal(set.json.message, 'The TV turns on while the device reads more than 900, and off 5 seconds after it stops.');
  assert.deepEqual(JSON.parse(s.files[POWER]), { on: true, threshold: 900 });
  const off = await s.call('POST', '/api/power', { on: false });
  assert.equal(off.json.message, 'The TV turns on and off with the shows again.');
  assert.ok(logs.includes('roboPower: off.'), logs.join('\n'));
  assert.deepEqual(JSON.parse(s.files[POWER]), { on: false, threshold: 900 }, 'the threshold is kept');
  // Set while off: kept for when it is switched on.
  const later = await s.call('POST', '/api/power', { threshold: 4095 });
  assert.equal(later.json.message, "Saved. It's used once you switch this on.");
  assert.ok(logs.includes('roboPower: off, threshold 4095.'), logs.join('\n'));
  assert.deepEqual(JSON.parse(s.files[POWER]), { on: false, threshold: 4095 });
});

test("the website refuses a roboPower setting it doesn't understand", async () => {
  const s = site();
  const bad = [{}, null, { on: 'yes' }, { threshold: 0 }, { threshold: 4096 }, { threshold: 12.5 }, { threshold: '300' }, { on: true, threshold: 0 }];
  for (const body of bad) {
    const r = await s.call('POST', '/api/power', body);
    assert.equal(r.status, 400, JSON.stringify(body));
  }
  assert.ok(!(POWER in s.files));
});

test("the website shows roboPower's reading", async () => {
  const get = async (reading, files) => (await site({}, { powerReading: () => reading, files }).call('GET', '/api/power')).json;
  assert.deepEqual(await get({ power: 1712, secondsAgo: 3 }),
    { on: false, threshold: 1000, reading: { power: 1712, secondsAgo: 3 }, above: true });
  assert.equal((await get({ power: 1000, secondsAgo: 0 })).above, false, 'at the threshold is not above it');
  assert.equal((await get({ power: 1712, secondsAgo: 3 }, { [POWER]: '{"on":true,"threshold":2000}' })).above, false);
  const none = await get(null);
  assert.equal(none.reading, null);
  assert.equal(none.above, false);
});

// ---- GitHub filters turned off on a box ----

test('the website turns a GitHub playlist off and on', async () => {
  const logs = [];
  const s = site({}, { log: (m) => logs.push(m) });
  assert.deepEqual((await s.call('GET', '/api/filters')).json.off, [], 'none off as shipped');
  const r = await s.call('POST', '/api/github-filters', { name: 'Christmas', on: false });
  assert.equal(r.status, 200, r.body);
  assert.equal(r.json.message, "Christmas won't play on its schedule on this box. It can still be picked by hand.");
  assert.ok(logs.includes('GitHub playlist Christmas: off on this box.'), logs.join('\n'));
  assert.deepEqual(JSON.parse(s.files[ROOT + '/github-filters-off.json']), { off: ['Christmas'] });
  assert.deepEqual((await s.call('GET', '/api/filters')).json.off, ['Christmas']);
  const on = await s.call('POST', '/api/github-filters', { name: 'Christmas', on: true });
  assert.equal(on.json.message, 'Christmas plays on its schedule again.');
  assert.ok(logs.includes('GitHub playlist Christmas: on.'), logs.join('\n'));
  assert.deepEqual((await s.call('GET', '/api/filters')).json.off, []);
});

const allYear = [{ from: '01-01', to: '12-31', times: [{ start: '17:00', stop: '23:00' }] }];
const ownFilter = (name, more = {}) => Object.assign({ name, folders: ['halloween'], schedule: allYear }, more);
const savedOn = (s) => JSON.parse(s.files[FILTERS]).filters;

test("the website turns one of the box's own playlists off and on", async () => {
  const logs = [];
  const broken = { name: 'Broken', folders: 'x', extra: 1 };
  const s = site({}, { filters: [broken, ownFilter('Party')], github: JSON.parse(STARTING).filters, log: (m) => logs.push(m) });
  const off = await s.call('POST', '/api/github-filters', { name: 'Party', on: false });
  assert.equal(off.status, 200, off.body);
  assert.equal(off.json.message, "Party won't play on its schedule on this box. It can still be picked by hand.");
  assert.deepEqual(savedOn(s), [broken, ownFilter('Party', { off: true })], 'the rest is as it was');
  assert.ok(logs.includes('Playlist Party: off on this box.'), logs.join('\n'));
  const on = await s.call('POST', '/api/github-filters', { name: 'Party', on: true });
  assert.equal(on.json.message, 'Party plays on its schedule again.');
  assert.deepEqual(savedOn(s), [broken, ownFilter('Party')]);
  assert.ok(logs.includes('Playlist Party: on.'), logs.join('\n'));
});

test('turning on a playlist with no days and times says so', async () => {
  const s = site({}, { filters: [ownFilter('Party', { schedule: [], off: true })] });
  const r = await s.call('POST', '/api/github-filters', { name: 'Party', on: true });
  assert.equal(r.json.message, 'Party is on, but it has no days and times, so it only plays when picked by hand.');
});

test("the website refuses to turn off a playlist it doesn't have", async () => {
  const s = site({}, { filters: [ownFilter('Party')], github: JSON.parse(STARTING).filters });
  const before = s.files[FILTERS];
  for (const body of [{ name: 'Easter', on: false }, { on: false }, { name: 'Christmas', on: 'no' }, { name: 'Party', on: 'no' }]) {
    const r = await s.call('POST', '/api/github-filters', body);
    assert.equal(r.status, 400, JSON.stringify(body));
  }
  assert.equal((await s.call('POST', '/api/github-filters', { name: 'Easter', on: false })).json.error, 'There is no playlist called Easter on this box.');
  assert.ok(!((ROOT + '/github-filters-off.json') in s.files));
  assert.equal(s.files[FILTERS], before);
});

// ---- Only one plays all the time ----

const ALWAYS = [{ from: '01-01', to: '12-31' }];
const always = (name, more = {}) => ownFilter(name, Object.assign({ schedule: ALWAYS }, more));
const EVERY_DAY = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
// The names of those that play on their schedules.
const onIn = async (s) => {
  const { filters, off } = (await s.call('GET', '/api/filters')).json;
  return filters.filter((f) => (f.github === undefined ? f.off !== true : !off.includes(f.name))).map((f) => f.name);
};

test('saving a playlist to play all the time turns off the one that did', async () => {
  const logs = [];
  const s = site({ halloween: ['fuzzy.mp4'], christmas: ['tree.mp4'] }, { filters: [always('Cafe'), ownFilter('Party'), ownFilter('Snow')], log: (m) => logs.push(m) });
  const r = await save(s, [always('Cafe'), ownFilter('Party'), always('Snow')]);
  assert.equal(r.status, 200, r.body);
  assert.deepEqual(await onIn(s), ['Party', 'Snow'], 'the one with hours stays on');
  assert.deepEqual(savedOn(s), [always('Cafe', { off: true }), ownFilter('Party'), always('Snow')], 'and Cafe keeps its schedule');
  assert.equal(r.json.message, 'Saved 3 playlists. Only one playlist plays all the time, so Cafe is off now.');
  assert.ok(logs.includes('Playlist Cafe: off on this box.'), logs.join('\n'));
  assert.equal(r.json.filters[0].off, true, 'the answer has it too');
});

test('a new playlist that plays all the time turns off the others that do', async () => {
  const s = site({ halloween: ['fuzzy.mp4'], christmas: ['tree.mp4'] }, { filters: [always('Cafe')], github: [{ name: 'Village', folders: ['christmas'], schedule: ALWAYS }] });
  const r = await save(s, [always('Snow'), always('Cafe'), { github: 'Village' }]);
  assert.deepEqual(await onIn(s), ['Snow']);
  assert.deepEqual(JSON.parse(s.files[ROOT + '/github-filters-off.json']), { off: ['Village'] });
  assert.equal(r.json.message, 'Saved 3 playlists. Only one playlist plays all the time, so Cafe and Village are off now.');
  // Added off, it leaves the one that is on alone.
  await save(s, [always('Late', { off: true }), always('Snow'), always('Cafe'), { github: 'Village' }]);
  assert.deepEqual(await onIn(s), ['Snow']);
});

test('of several made to play all the time at once, the highest stays on', async () => {
  const s = site({}, { filters: [ownFilter('Party'), ownFilter('Snow')] });
  await save(s, [always('Snow'), always('Party')]);
  assert.deepEqual(await onIn(s), ['Snow']);
});

test('turning on a playlist that plays all the time turns off the one that did', async () => {
  const s = site({}, { filters: [always('Cafe'), always('Snow', { off: true }), ownFilter('Party')], github: [{ name: 'Village', folders: ['christmas'], schedule: ALWAYS }] });
  await s.call('POST', '/api/github-filters', { name: 'Village', on: false });
  assert.deepEqual(await onIn(s), ['Cafe', 'Party']);
  const r = await s.call('POST', '/api/github-filters', { name: 'Snow', on: true });
  assert.equal(r.json.message, 'Snow plays on its schedule again. Only one playlist plays all the time, so Cafe is off now.');
  assert.deepEqual(await onIn(s), ['Snow', 'Party']);
  await s.call('POST', '/api/github-filters', { name: 'Village', on: true });
  assert.deepEqual(await onIn(s), ['Party', 'Village'], "one of GitHub's does the same");
  await s.call('POST', '/api/github-filters', { name: 'Cafe', on: true });
  assert.deepEqual(await onIn(s), ['Cafe', 'Party'], 'and the other way round');
});

test("a change to another playlist doesn't turn off any that play all the time", async () => {
  // Two that did before this rule, as a box may have.
  const s = site({ halloween: ['fuzzy.mp4'], christmas: ['tree.mp4'] }, { filters: [always('Cafe'), always('Snow'), ownFilter('Party')] });
  const r = await save(s, [ownFilter('Party', { folders: ['christmas'] }), always('Snow'), Object.assign(always('Nick'), { was: 'Cafe' })]);
  assert.equal(r.json.message, 'Saved 3 playlists.');
  assert.deepEqual(await onIn(s), ['Party', 'Snow', 'Nick'], 'moved, renamed and changed, and all still on');
  await s.call('POST', '/api/github-filters', { name: 'Party', on: true });
  assert.deepEqual(await onIn(s), ['Party', 'Snow', 'Nick']);
});

test('what counts as all the time', async () => {
  const turnsOff = async (schedule) => {
    const s = site({}, { filters: [always('Cafe')] });
    const r = await save(s, [ownFilter('Snow', { schedule }), always('Cafe')]);
    assert.equal(r.status, 200, r.body);
    return !(await onIn(s)).includes('Cafe');
  };
  const year = (more) => [Object.assign({ from: '01-01', to: '12-31' }, more)];
  for (const s of [year(), year({ times: [] }), year({ weekdays: [] }), year({ weekdays: EVERY_DAY }), year({ times: [{ start: '00:00', stop: '23:59' }] }),
    [{ from: '07-01', to: '06-30' }], [{ from: '12-01', to: '12-31', times: [{ start: '17:00', stop: '23:00' }] }].concat(year())]) {
    assert.equal(await turnsOff(s), true, JSON.stringify(s));
  }
  for (const s of [[], year({ weekdays: EVERY_DAY.slice(1) }), year({ times: [{ start: '00:00', stop: '12:00' }] }), year({ times: [{ start: '06:00', stop: '23:59' }] }),
    [{ from: '01-01', to: '12-30' }], [{ from: '01-02', to: '12-31' }], [{ from: '07-01', to: '06-29' }], [{ also: ['12-25'] }]]) {
    assert.equal(await turnsOff(s), false, JSON.stringify(s));
  }
});

// ---- A save keeps the switches ----

test('a save from before a playlist was switched keeps the switch', async () => {
  const s = site({}, { filters: [ownFilter('Late', { off: true })] });
  const page = (await s.call('GET', '/api/filters')).json;
  assert.deepEqual(page.filters, [whole(ownFilter('Late', { off: true }))]);
  await s.call('POST', '/api/github-filters', { name: 'Late', on: true });
  const r = await s.call('POST', '/api/filters', { filters: page.filters.concat([ownFilter('Party')]), version: page.version });
  assert.equal(r.status, 200, r.body);
  assert.deepEqual(savedOn(s), [ownFilter('Late'), ownFilter('Party')], 'on, and was is not saved');
});

test('a playlist renamed while off stays off', async () => {
  const s = site({}, { filters: [ownFilter('Late')] });
  const page = (await s.call('GET', '/api/filters')).json;
  await s.call('POST', '/api/github-filters', { name: 'Late', on: false });
  const renamed = { filters: [Object.assign({}, page.filters[0], { name: 'Later' })], version: page.version };
  assert.equal((await s.call('POST', '/api/filters', renamed)).status, 200);
  assert.deepEqual(savedOn(s), [ownFilter('Later', { off: true })]);
  // The same again, its answer lost: taken, and still off.
  assert.equal((await s.call('POST', '/api/filters', renamed)).status, 200);
  assert.deepEqual(savedOn(s), [ownFilter('Later', { off: true })]);
});

test('a playlist renamed to one just deleted keeps its own switch', async () => {
  const s = site({}, { filters: [ownFilter('Cafe'), ownFilter('Cafe page', { off: true })] });
  const page = (await s.call('GET', '/api/filters')).json;
  await s.call('POST', '/api/filters', { filters: [Object.assign({}, page.filters[1], { name: 'Cafe' })], version: page.version });
  assert.deepEqual(savedOn(s), [ownFilter('Cafe', { off: true })]);
});

test('a new playlist with the name another just left is not off with it', async () => {
  const s = site({}, { filters: [ownFilter('Late', { off: true })] });
  const page = (await s.call('GET', '/api/filters')).json;
  await s.call('POST', '/api/filters', { filters: [Object.assign({}, page.filters[0], { name: 'Later' }), ownFilter('Late')], version: page.version });
  assert.deepEqual(savedOn(s), [ownFilter('Later', { off: true }), ownFilter('Late')]);
});

test("an off that isn't true or false is refused", async () => {
  const s = site({}, { filters: [] });
  const r = await save(s, [ownFilter('Late', { off: 'yes' })]);
  assert.deepEqual([r.status, r.json.error], [400, 'Late: "off" is true or false.']);
  assert.deepEqual(savedOn(s), []);
  await save(s, [ownFilter('Late', { off: true }), ownFilter('Party', { off: false })]);
  assert.deepEqual(savedOn(s), [ownFilter('Late', { off: true }), ownFilter('Party')], 'a new one is as it was sent');
});

// ---- The address code ----

test('the address code is on until switched off', async () => {
  const s = site();
  assert.deepEqual((await s.call('GET', '/api/address-code')).json, { show: true, onDark: false, url: 'http://10.0.0.25/' });
  assert.deepEqual((await site({}, { address: null }).call('GET', '/api/address-code')).json, { show: true, onDark: false, url: null });
  // Unreadable counts as on.
  assert.equal((await site({}, { files: { [ROOT + '/address-code.json']: 'nonsense' } }).call('GET', '/api/address-code')).json.show, true);
});

test('the address code is switched off and on with no PIN', async () => {
  const logs = [];
  const s = site({}, { log: (m) => logs.push(m) });
  let r = await s.call('POST', '/api/address-code', { show: false });
  assert.equal(r.status, 200, r.body);
  assert.deepEqual(JSON.parse(s.files[ROOT + '/address-code.json']), { show: false, onDark: false });
  assert.equal((await s.call('GET', '/api/address-code')).json.show, false);
  assert.ok(logs.includes('Address code on the TV: off.'), logs.join('\n'));
  r = await s.call('POST', '/api/address-code', { show: true });
  assert.equal(r.status, 200);
  assert.equal((await s.call('GET', '/api/address-code')).json.show, true);
  for (const bad of [{ show: 'no' }, {}, { show: 1 }, { onDark: 'yes' }]) {
    r = await s.call('POST', '/api/address-code', bad);
    assert.equal(r.status, 400, JSON.stringify(bad));
  }
  assert.deepEqual(JSON.parse(s.files[ROOT + '/address-code.json']), { show: true, onDark: false });
});

test('the address code is kept up on a dark screen when switched so', async () => {
  const logs = [];
  const s = site({}, { log: (m) => logs.push(m), files: { [ROOT + '/address-code.json']: JSON.stringify({ show: false }) } });
  let r = await s.call('POST', '/api/address-code', { onDark: true });
  assert.equal(r.status, 200, r.body);
  assert.deepEqual(JSON.parse(s.files[ROOT + '/address-code.json']), { show: false, onDark: true }, 'the code\'s own switch is kept');
  assert.equal((await s.call('GET', '/api/address-code')).json.onDark, true);
  assert.ok(logs.includes('Address code on a dark screen: on.'), logs.join('\n'));
  r = await s.call('POST', '/api/address-code', { onDark: false });
  assert.equal(r.status, 200);
  assert.equal((await s.call('GET', '/api/address-code')).json.onDark, false);
  for (const bad of [{ onDark: 'yes' }, { onDark: 1 }, { onDark: null }]) {
    r = await s.call('POST', '/api/address-code', bad);
    assert.equal(r.status, 400, JSON.stringify(bad));
  }
  assert.deepEqual(JSON.parse(s.files[ROOT + '/address-code.json']), { show: false, onDark: false });
  // Unreadable or never set: off.
  assert.equal((await site({}, { files: { [ROOT + '/address-code.json']: 'nonsense' } }).call('GET', '/api/address-code')).json.onDark, false);
});

// ---- The time and weather overlay ----

const PORTLAND_OR = { name: 'Portland', admin1: 'Oregon', country: 'United States', country_code: 'US', latitude: 45.52, longitude: -122.68 };
const PORTLAND_ME = { name: 'Portland', admin1: 'Maine', country: 'United States', country_code: 'US', latitude: 43.66, longitude: -70.26 };
const OVERLAY = ROOT + '/overlay.json';

test('the overlay is off with no place until set', async () => {
  const s = site();
  const r = await s.call('GET', '/api/overlay');
  assert.deepEqual(r.json, { show: false, place: null });
});

test('the overlay is switched on and off with no PIN', async () => {
  const logs = [];
  const s = site({}, { log: (m) => logs.push(m) });
  s.files[OVERLAY] = JSON.stringify({ show: false, place: { name: 'Portland', region: 'Oregon', country: 'United States', latitude: 45.52, longitude: -122.68 } });
  let r = await s.call('POST', '/api/overlay', { show: true });
  assert.equal(r.status, 200, r.body);
  assert.deepEqual((await s.call('GET', '/api/overlay')).json, { show: true, place: 'Portland, Oregon' }, 'the place is kept');
  assert.ok(logs.includes('Time and weather: on.'), logs.join('\n'));
  r = await s.call('POST', '/api/overlay', { show: false });
  assert.equal(r.status, 200);
  assert.equal((await s.call('GET', '/api/overlay')).json.show, false);
  for (const bad of [{ show: 'yes' }, {}, { show: 1 }, { place: 3 }]) {
    r = await s.call('POST', '/api/overlay', bad);
    assert.equal(r.status, 400, JSON.stringify(bad));
  }
  assert.equal(JSON.parse(s.files[OVERLAY]).show, false);
});

test('a place is looked up and saved', async () => {
  const logs = [];
  const asked = [];
  const s = site({}, { log: (m) => logs.push(m), geocode: async (name) => { asked.push(name); return [PORTLAND_OR]; } });
  s.files[OVERLAY] = JSON.stringify({ show: true, place: null });
  const r = await s.call('POST', '/api/overlay', { place: 'Portland, OR' });
  assert.equal(r.status, 200, r.body);
  assert.deepEqual(r.json, { message: 'Weather for Portland, Oregon.' });
  assert.deepEqual(asked, ['Portland'], 'the town is looked up, the state picks the match');
  assert.deepEqual(JSON.parse(s.files[OVERLAY]), {
    show: true,
    place: { name: 'Portland', region: 'Oregon', country: 'United States', latitude: 45.52, longitude: -122.68 },
  });
  assert.deepEqual((await s.call('GET', '/api/overlay')).json, { show: true, place: 'Portland, Oregon' });
  assert.ok(logs.includes('Time and weather place: Portland, Oregon.'), logs.join('\n'));
  assert.ok(!logs.some((l) => /40\.02|75\.32/.test(l)), 'the log names the town only');
});

test('the state after the comma picks the match', async () => {
  const s = site({}, { geocode: async () => [PORTLAND_ME, PORTLAND_OR] });
  const r = await s.call('POST', '/api/overlay', { place: 'Portland, OR' });
  assert.equal(r.status, 200, r.body);
  assert.equal(JSON.parse(s.files[OVERLAY]).place.region, 'Oregon');
});

test('an empty place clears it', async () => {
  const s = site({}, { geocode: async () => [PORTLAND_OR] });
  await s.call('POST', '/api/overlay', { show: true });
  await s.call('POST', '/api/overlay', { place: 'Portland, OR' });
  const r = await s.call('POST', '/api/overlay', { place: '' });
  assert.equal(r.status, 200, r.body);
  assert.deepEqual((await s.call('GET', '/api/overlay')).json, { show: true, place: null });
});

test('a place that can\'t be found is refused', async () => {
  const s = site({}, { geocode: async (name) => (name === 'Nowheresville' ? [] : [PORTLAND_OR]) });
  await s.call('POST', '/api/overlay', { place: 'Portland' });
  const before = s.files[OVERLAY];
  let r = await s.call('POST', '/api/overlay', { place: 'Nowheresville' });
  assert.equal(r.status, 400);
  assert.equal(r.json.error, "Couldn't find that place.");
  assert.equal(s.files[OVERLAY], before, 'the place it had is kept');
  // Nor when the lookup can't be reached.
  const down = site({}, { geocode: async () => { throw new Error('fetch failed'); } });
  r = await down.call('POST', '/api/overlay', { place: 'Portland' });
  assert.equal(r.status, 400);
  assert.equal(r.json.error, "Couldn't find that place.");
  assert.equal(down.files[OVERLAY], undefined);
});

// ---- Filters ----

const christmas = { name: 'Christmas', folders: ['christmas'],
  schedule: [{ from: '12-01', to: '12-31', times: [{ start: '17:00', stop: '23:00' }] }] };
const late = { name: 'Late', folders: ['halloween'],
  schedule: [{ from: '01-01', to: '12-31', weekdays: ['fri'], times: [{ start: '22:00', stop: '01:00' }] }] };
const filterSite = (extra = {}) => site({ halloween: ['fuzzy.mp4'], christmas: ['tree.mp4'] }, Object.assign({ filters: [late] }, extra));
const saved = (s) => JSON.parse(s.files[FILTERS]).filters;
// A filter as the website gives it: with everything it can have, empty or not.
const whole = (f) => Object.assign({ items: [], folders: [], uploads_after: null, leave_out: [], websites: [], schedule: [] }, f, f.github === undefined ? { was: f.name } : {});

test('the website lists the playlists', async () => {
  const late = { name: 'Late', folders: ['halloween'], schedule: [{ from: '12-01', to: '12-31' }] };
  const party = { name: 'Party', folders: ['halloween'], schedule: [{ from: '12-01', to: '12-31' }] };
  const kid = { name: 'Halloween kid', folders: ['halloween', 'halloween-kid'],
    schedule: [{ from: '10-01', to: '10-31', times: [{ start: '05:00', stop: '07:00' }] }] };
  const thanks = { name: 'Thanksgiving', folders: ['thanksgiving'], schedule: [{ from: '11-01', to: '11-30' }] };
  const s = site({}, { filters: [late, { github: 'Thanksgiving' }, party], github: [kid, thanks] });
  const r = await s.call('GET', '/api/filters');
  const gh = (f) => Object.assign({}, f, { github: f.name, edited: false });
  assert.deepEqual(r.json.filters, [late, gh(thanks), party, gh(kid)].map(whole));
  assert.deepEqual(r.json.github, [kid, thanks]);
});

test('the website saves the playlists with no PIN', async () => {
  const logs = [];
  let changed = 0;
  const s = filterSite({ log: (m) => logs.push(m), filtersChanged: async () => { changed++; } });
  const r = await save(s, [christmas, late]);
  assert.equal(r.status, 200, r.body);
  assert.deepEqual(saved(s).map((f) => f.name), ['Christmas', 'Late']);
  assert.equal(r.json.message, 'Saved 2 playlists.');
  assert.ok(logs.includes('Playlists changed: Christmas, Late.'), logs.join('\n'));
  assert.equal(changed, 1);
});

test('a GitHub playlist GitHub no longer has is left out', async () => {
  const s = filterSite({ github: [christmas] });
  const r = await save(s, [late, { github: 'Easter' }]);
  assert.equal(r.status, 200, r.body);
  assert.deepEqual(saved(s).filter((f) => !f.github).map((f) => f.name), ['Late']);
  assert.ok(!s.files[FILTERS].includes('Easter'), s.files[FILTERS]);
});

test('a list of playlists that is too long is refused', () => withBox(async (box) => {
  const ask = (body) => fetch(box.site + '/api/filters', { method: 'POST', body });
  const r = await ask(JSON.stringify({ filters: [late], pad: 'x'.repeat(200000) }));
  assert.equal(r.status, 413);
  assert.deepEqual(await r.json(), { error: 'That list of playlists is too long.' });
  // One just under the limit is read, and refused for its missing version only.
  assert.equal((await ask(JSON.stringify({ filters: [], pad: 'x'.repeat(199900) }))).status, 409);
}, { files: { 'filters.json': JSON.stringify({ filters: [late] }) } }));

test("the website refuses a playlist it can't use", async () => {
  const s = filterSite({ github: [{ name: 'Halloween kid', folders: ['halloween'], schedule: [{ from: '10-01', to: '10-31' }] }] });
  const f = (o) => Object.assign({}, christmas, o);
  const bad = [
    [[f({ name: '' })], 'Playlist 1'],
    [[f({ name: 'Black' })], 'Black'],
    [[f({ name: 'Kid' }), f({ name: 'kid' })], 'kid'],
    [[f({ name: 'halloween KID' })], 'halloween KID'],
    [[{ name: 'Kid', github: 'Halloween kid', folders: ['halloween'], schedule: [{ from: '10-01', to: '10-31' }] }], 'Kid'],
    [[f({ name: 'Kid (old)' })], 'Kid (old)'],
    [[f({ items: ['../status'] })], 'Christmas'],
    [[f({ schedule: [{ times: [{ start: '17:00', stop: '23:00' }] }] })], 'Christmas'], // an entry still needs days
    [[f({ folders: ['Fav Orites'] })], 'Christmas'],
    [[f({ schedule: [{ from: '13-01', to: '12-31' }] })], 'Christmas'],
    [[f({ schedule: [{ from: '12-01', to: '12-31', times: [{ start: '25:00', stop: '23:00' }] }] })], 'Christmas'],
  ];
  for (const [filters, named] of bad) {
    const r = await save(s, filters);
    assert.equal(r.status, 400, JSON.stringify(filters) + ' ' + r.body);
    assert.ok(r.json.error.startsWith(named + ':') && r.json.error.length > named.length + 3, r.json.error);
  }
  assert.deepEqual(saved(s).map((x) => x.name), ['Late']);
});

test("the website saves a GitHub playlist as GitHub's or the box's", async () => {
  const logs = [];
  const s = site({}, { log: (m) => logs.push(m), filters: [late], github: JSON.parse(STARTING).filters });
  const githubBefore = s.files[GITHUB];
  const theirs = JSON.parse(STARTING).filters.find((f) => f.name === 'Christmas');
  const asGithub = (await s.call('GET', '/api/filters')).json.filters.find((f) => f.name === 'Christmas');
  let r = await save(s, [late, asGithub]);
  assert.equal(r.status, 200, r.body);
  assert.deepEqual(saved(s)[1], { github: 'Christmas' }, 'a marker: it follows GitHub');
  const fridays = Object.assign({}, asGithub, { edited: true, schedule: [{ from: '12-01', to: '12-31', weekdays: ['fri'], times: [{ start: '17:00', stop: '23:00' }] }] });
  r = await save(s, [fridays, late]);
  assert.equal(r.status, 200, r.body);
  assert.deepEqual(saved(s)[0], { name: 'Christmas', folders: theirs.anyOf, schedule: fridays.schedule, github: 'Christmas' });
  assert.equal(saved(s)[1].name, 'Late');
  assert.ok(logs.includes('Playlists changed: Christmas, Late.'), logs.join('\n'));
  assert.equal(s.files[GITHUB], githubBefore, 'github-filters.json unchanged');
});

const OUT_OF_DATE = 'The playlists have changed since you read them, so nothing was saved. Read them again, and make your change to what they are now.';
const OUT_OF_DATE_LOG = 'Playlists not saved: they had changed since they were read.';

test('the website refuses an out-of-date list of playlists', async () => {
  const logs = [];
  const dayless = Object.assign({}, late, { schedule: [] });
  const s = filterSite({ log: (m) => logs.push(m), filters: [dayless], github: [] });
  const open = async () => (await s.call('GET', '/api/filters')).json;
  const first = await open();
  const second = await open();
  assert.equal((await s.call('POST', '/api/filters', { filters: [late], version: first.version })).status, 200);
  const before = s.files[FILTERS];
  const party = Object.assign({}, christmas, { name: 'Party' });
  let r = await s.call('POST', '/api/filters', { filters: second.filters.concat([party]), version: second.version });
  assert.equal(r.status, 409, r.body);
  assert.equal(r.json.error, OUT_OF_DATE);
  assert.equal(s.files[FILTERS], before, 'nothing saved');
  assert.deepEqual(saved(s).map((f) => [f.name, f.schedule]), [['Late', late.schedule]], 'Late keeps its days and times');
  assert.equal(logs.filter((m) => m === OUT_OF_DATE_LOG).length, 1, logs.join('\n'));
  // With no version.
  r = await s.call('POST', '/api/filters', { filters: [party] });
  assert.equal(r.status, 409, r.body);
  assert.equal(r.json.error, OUT_OF_DATE);
  assert.equal(s.files[FILTERS], before, 'nothing saved');
  // Someone else saves while the box is still acting on the first: its
  // answer has the version of what it saved, not of the other's.
  const both = filterSite({ filters: [], github: [], filtersChanged: async () => {
    if (saved(both).length === 1) await save(both, [late, party]);
  } });
  const answered = (await save(both, [late])).json.version;
  assert.deepEqual(saved(both).map((f) => f.name), ['Late', 'Party']);
  assert.equal((await both.call('POST', '/api/filters', { filters: [christmas], version: answered })).status, 409);
  // Reloaded.
  const again = await open();
  assert.equal((await s.call('POST', '/api/filters', { filters: again.filters.concat([party]), version: again.version })).status, 200);
  assert.deepEqual(saved(s).map((f) => [f.name, f.schedule]), [['Late', late.schedule], ['Party', christmas.schedule]]);
});

test("the website refuses playlists from before GitHub's changed", async () => {
  const github = JSON.parse(STARTING).filters;
  const fridays = github.map((f) => (f.name === 'Christmas' ? Object.assign({}, f, { schedule: [{ from: '12-01', to: '12-31', weekdays: ['fri'] }] }) : f));
  const s = site({}, { filters: [], github });
  const page = (await s.call('GET', '/api/filters')).json;
  s.files[GITHUB] = JSON.stringify({ filters: fridays });
  const r = await s.call('POST', '/api/filters', { filters: page.filters, version: page.version });
  assert.equal(r.status, 409, r.body);
  assert.deepEqual(saved(s), [], "Christmas isn't the box's own");
  // The box's own Christmas hides GitHub's in the list, but the page still has GitHub's to go back to.
  const mine = Object.assign({}, github.find((f) => f.name === 'Christmas'), { github: 'Christmas', schedule: [] });
  const b = site({}, { filters: [mine], github });
  const edited = (await b.call('GET', '/api/filters')).json;
  b.files[GITHUB] = JSON.stringify({ filters: fridays });
  const later = (await b.call('GET', '/api/filters')).json;
  assert.deepEqual(later.filters, edited.filters);
  assert.notEqual(later.version, edited.version);
});

test('saving the same playlists again is not refused', async () => {
  const s = filterSite({ filters: [Object.assign({}, late, { schedule: [] })], github: [] });
  const page = (await s.call('GET', '/api/filters')).json;
  const request = { filters: [late], version: page.version };
  assert.equal((await s.call('POST', '/api/filters', request)).status, 200);
  const r = await s.call('POST', '/api/filters', request);
  assert.equal(r.status, 200, r.body);
  assert.equal(r.json.message, 'Saved 1 playlist.');
  assert.equal(typeof r.json.version, 'string', 'the version to go on from');
  assert.equal(r.json.version, (await s.call('GET', '/api/filters')).json.version);
});

test('turning a GitHub playlist off does not make a list out of date', async () => {
  const s = site({}, { filters: [], github: JSON.parse(STARTING).filters });
  const page = (await s.call('GET', '/api/filters')).json;
  assert.equal((await s.call('POST', '/api/github-filters', { name: 'Christmas', on: false })).status, 200);
  const r = await s.call('POST', '/api/filters', { filters: page.filters.concat([late]), version: page.version });
  assert.equal(r.status, 200, r.body);
});

// ---- Syncs on request ----

test('the website starts a sync when asked', async () => {
  const s = site();
  const r = await s.call('POST', '/api/sync');
  assert.equal(r.status, 200);
  assert.equal(s.sync.started, 1);
  assert.equal(r.json.message, 'Checking GitHub for new videos. New ones play within a minute or two.');
});

test("the website doesn't start a second sync while one is running", async () => {
  const s = site();
  s.sync.running = true;
  const r = await s.call('POST', '/api/sync');
  assert.equal(r.status, 200);
  assert.equal(s.sync.started, 0);
  assert.equal(r.json.message, 'Already checking for new videos.');
});

// ---- Shows recent activity ----

test('the website shows the last lines of the log', async () => {
  const s = site();
  const lines = Array.from({ length: 30 }, (_, i) => 'line ' + (i + 1));
  s.files[ROOT + '/scheduler.log'] = lines.join('\n') + '\n';
  const r = await s.call('GET', '/api/log');
  assert.equal(r.status, 200);
  assert.deepEqual(r.json.lines, lines.slice(10));
});

test('the website shows no log lines when there is no log yet', async () => {
  const s = site();
  const r = await s.call('GET', '/api/log');
  assert.equal(r.status, 200);
  assert.deepEqual(r.json.lines, []);
});

// ---- Uploads ----
// Against a real temporary video folder, as uploads are streamed to disk.

const fs = require('fs');
const os = require('os');
const path = require('path');
const { Readable } = require('stream');
const { realIo } = require('../player.js');

const MB = 1024 * 1024;
const GB = 1024 * MB;

function uploads({ free = 20 * GB } = {}) {
  const root = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'uploads-test-')), 'video-scheduler');
  fs.mkdirSync(root);
  const u = { root, logs: [], removed: [], now: new Date(2026, 10, 4, 18, 0), free };
  u.w = createWebsite(Object.assign(realIo(), {
    config,
    videoRoot: root,
    now: () => u.now,
    freeBytes: () => u.free,
    log: (m) => u.logs.push(m),
    // Taken off mpv while the file is still there.
    beforeRemove: async (p) => { assert.ok(fs.existsSync(p), 'removed before mpv let go'); u.removed.push(p); },
    filtersChanged: async () => { u.filtersChanged = (u.filtersChanged || 0) + 1; },
    startSync: () => true,
  }));
  const answer = (r) => Object.assign({}, r, { json: r.type === 'application/json' ? JSON.parse(r.body) : null });
  // Sends `name` with `bytes` (a number of bytes, or a Buffer).
  u.upload = async (name, bytes = 1000) => {
    const data = Buffer.isBuffer(bytes) ? bytes : Buffer.alloc(bytes, 7);
    return answer(await u.w.receiveUpload({ name, length: data.length, stream: Readable.from([data]) }));
  };
  // Declares `length` bytes, but a body that must never be read.
  u.declare = async (name, length) => {
    u.bodyRead = false;
    const stream = new Readable({ read() { u.bodyRead = true; this.push(null); } });
    return answer(await u.w.receiveUpload({ name, length, stream }));
  };
  u.call = async (method, p, body) => answer(await u.w.handle({
    method, path: p, headers: {},
    body: body === undefined ? '' : JSON.stringify(body),
  }));
  u.setFilters = (filters) => fs.writeFileSync(root + '/filters.json', JSON.stringify({ without_tags: true, filters }));
  u.filters = () => (fs.existsSync(root + '/filters.json') ? JSON.parse(fs.readFileSync(root + '/filters.json', 'utf8')).filters : []);
  u.pick = () => { const o = JSON.parse(fs.readFileSync(root + '/override.json', 'utf8')); return [o.filters, o.untilCleared]; };
  // Everything in photos/, hidden part files included, but not the counter.
  u.photos = () => (fs.existsSync(root + '/photos')
    ? fs.readdirSync(root + '/photos').filter((n) => n !== '.last-number').sort() : []);
  u.put = (name, bytes) => {
    fs.mkdirSync(root + '/photos', { recursive: true });
    fs.writeFileSync(root + '/photos/' + name, Buffer.alloc(bytes || 1, 1));
  };
  return u;
}

test('the website adds a photo with no PIN', async () => {
  const u = uploads();
  const data = Buffer.alloc(2 * MB, 9);
  const r = await u.upload('IMG_1234.JPG', data);
  assert.equal(r.status, 200, r.body);
  assert.deepEqual(u.photos(), ['00001-img_1234.jpg']);
  assert.ok(fs.readFileSync(u.root + '/photos/00001-img_1234.jpg').equals(data));
  assert.equal(r.json.message, 'Added IMG_1234.JPG.');
  assert.ok(u.logs.includes('Uploaded photos/00001-img_1234.jpg (2.0 MB)'), u.logs.join('\n'));
});

test('uploads are numbered in the order they arrived', async () => {
  const u = uploads();
  await u.upload('IMG_1.JPG');
  await u.upload('IMG_1.JPG');
  await u.upload('Beach Day!!.mov');
  assert.deepEqual(u.photos(), ['00001-img_1.jpg', '00002-img_1.jpg', '00003-beach-day.mov']);
  const r = await u.call('GET', '/api/uploads');
  assert.deepEqual(r.json.uploads.map((x) => x.name), ['00001-img_1.jpg', '00002-img_1.jpg', '00003-beach-day.mov']);
});

test('numbering carries on after the highest upload', async () => {
  const u = uploads();
  u.put('00002-a.jpg');
  u.put('00007-b.jpg');
  const r = await u.upload('c.jpg');
  assert.equal(r.status, 200, r.body);
  assert.ok(u.photos().includes('00008-c.jpg'), u.photos().join(' '));
});

test('a name with nothing usable left is called upload', async () => {
  const u = uploads();
  await u.upload('写真.jpg');
  assert.deepEqual(u.photos(), ['00001-upload.jpg']);
});

test("the website refuses a file that isn't a photo or video it can show", async () => {
  const u = uploads();
  for (const name of ['notes.txt', 'IMG_1.HEIC', 'noextension']) {
    const r = await u.upload(name);
    assert.equal(r.json && r.json.error, 'Only JPEG or PNG photos and MP4, MOV or M4V videos can be added.', name);
  }
  assert.deepEqual(u.photos(), []);
});

test('the website refuses a file over 1 GB', async () => {
  const u = uploads();
  const r = await u.declare('long.mov', GB + 1);
  assert.equal(r.json && r.json.error, 'Too big: one file can be at most 1 GB.');
  assert.deepEqual(u.photos(), []);
  assert.equal(u.bodyRead, false);
});

test('the website refuses an upload that would leave under 2 GB free', async () => {
  const u = uploads({ free: 2.5 * GB });
  const r = await u.declare('clip.mov', 600 * MB);
  assert.equal(r.json && r.json.error, 'Not enough room on the box for clip.mov: 2 GB must stay free.');
  assert.deepEqual(u.photos(), []);
  assert.equal(u.bodyRead, false);
});

test('an upload that stops partway leaves nothing behind', async () => {
  const u = uploads();
  const stream = new Readable({ read() {} });
  const done = u.w.receiveUpload({ name: 'clip.mov', length: 10 * MB, stream });
  stream.push(Buffer.alloc(5 * MB, 3));
  stream.push(null);
  await done;
  assert.deepEqual(u.photos(), []);
  assert.ok(u.logs.includes('Upload of clip.mov stopped partway; nothing kept.'), u.logs.join('\n'));
});

test('the website clears a batch before it is sent', async () => {
  const u = uploads();
  const r = await u.call('POST', '/api/uploads/check',
    { files: [{ name: 'a.jpg', bytes: 3 * MB }, { name: 'b.mov', bytes: 200 * MB }, { name: 'c.png', bytes: MB }] });
  assert.equal(r.status, 200, r.body);
  assert.equal(r.json.message, 'Ready to add 3 files.');
  assert.deepEqual(u.photos(), []);
});

test("the website refuses a batch that wouldn't fit before it is sent", async () => {
  const u = uploads({ free: 3 * GB });
  const r = await u.call('POST', '/api/uploads/check',
    { files: [{ name: 'a.mov', bytes: 600 * MB }, { name: 'b.mov', bytes: 600 * MB }] });
  assert.equal(r.json && r.json.error, 'Not enough room on the box for these 2 files: 2 GB must stay free.');
});

test('the website lists the uploads in the order they play', async () => {
  const u = uploads();
  u.put('00002-b.mp4', 20);
  u.put('00001-a.jpg', 10);
  u.put('.upload-123');
  u.put('notes.txt');
  const r = await u.call('GET', '/api/uploads');
  assert.deepEqual(r.json, {
    uploads: [{ name: '00001-a.jpg', kind: 'photo', bytes: 10 }, { name: '00002-b.mp4', kind: 'video', bytes: 20 }],
  });
});

test('the website lists no uploads when there are none', async () => {
  const u = uploads();
  const r = await u.call('GET', '/api/uploads');
  assert.deepEqual(r.json, { uploads: [] });
});

const bytesOf = (r) => {
  const all = fs.readFileSync(r.path);
  return all.subarray(r.start, r.end + 1);
};

test('the website sends an upload', async () => {
  const u = uploads();
  u.put('00001-a.jpg', 50);
  const r = u.w.fileResponse('/photos/00001-a.jpg');
  assert.equal(r.status, 200);
  assert.equal(r.headers['Content-Type'], 'image/jpeg');
  assert.ok(/max-age=31536000/.test(r.headers['Cache-Control']), r.headers['Cache-Control']);
  assert.ok(bytesOf(r).equals(fs.readFileSync(u.root + '/photos/00001-a.jpg')));
});

test('the website sends part of a video when asked for a range', async () => {
  const u = uploads();
  u.put('00002-b.mp4', 1000);
  const r = u.w.fileResponse('/photos/00002-b.mp4', 'bytes=0-1');
  assert.equal(r.status, 206);
  assert.equal(r.headers['Content-Type'], 'video/mp4');
  assert.equal(r.headers['Content-Range'], 'bytes 0-1/1000');
  assert.equal(bytesOf(r).length, 2);
});

test('the website sends the rest of a video from a byte onwards', async () => {
  const u = uploads();
  u.put('00002-b.mp4', 1000);
  const r = u.w.fileResponse('/photos/00002-b.mp4', 'bytes=900-');
  assert.equal(r.status, 206);
  assert.equal(r.headers['Content-Range'], 'bytes 900-999/1000');
  assert.equal(bytesOf(r).length, 100);
});

test('the website refuses a range past the end of an upload', async () => {
  const u = uploads();
  u.put('00002-b.mp4', 1000);
  const r = u.w.fileResponse('/photos/00002-b.mp4', 'bytes=1000-');
  assert.equal(r.status, 416);
  assert.equal(r.headers['Content-Range'], 'bytes */1000');
});

test('the website sends nothing outside the uploads', async () => {
  const u = uploads();
  u.put('.upload-123');
  fs.writeFileSync(u.root + '/override.json', '{}');
  for (const p of ['/photos/../override.json', '/photos/.upload-123', '/photos/missing.jpg']) {
    const r = u.w.fileResponse(p);
    assert.equal(r.status, 404, p);
    assert.equal(JSON.parse(r.body).error, 'Not found.');
  }
});

test('the website removes an upload with no PIN', async () => {
  const u = uploads();
  u.put('00001-a.jpg');
  const r = await u.call('POST', '/api/uploads/remove', { name: '00001-a.jpg' });
  assert.equal(r.status, 200, r.body);
  assert.deepEqual(u.photos(), []);
  assert.equal(r.json.message, 'Removed 00001-a.jpg.');
  assert.ok(u.logs.includes('Removed photos/00001-a.jpg'), u.logs.join('\n'));
  assert.deepEqual(u.removed, [u.root + '/photos/00001-a.jpg']);
});

test('removing an upload takes it out of the playlists', async () => {
  const u = uploads();
  u.put('00001-a.jpg');
  const party = { name: 'Party', uploads_after: 0, schedule: [] };
  u.setFilters([{ name: 'Family', items: ['photos/00001-a.jpg'], schedule: [] }, Object.assign({ leave_out: ['photos/00001-a.jpg'] }, party)]);
  const r = await u.call('POST', '/api/uploads/remove', { name: '00001-a.jpg' });
  assert.equal(r.status, 200, r.body);
  assert.ok(!JSON.stringify(u.filters()).includes('00001'), JSON.stringify(u.filters()));
  assert.deepEqual((await u.call('GET', '/api/filters')).json.filters.map((f) => [f.name, f.items]), [['Family', []], ['Party', []]]);
  assert.equal(u.filtersChanged, 1, 'the player is told');
});

test("the website refuses to remove something that isn't an upload", async () => {
  const u = uploads();
  u.put('.upload-123');
  fs.writeFileSync(u.root + '/status', 'x\n');
  for (const name of ['../status', '.upload-123', 'missing.jpg']) {
    const r = await u.call('POST', '/api/uploads/remove', { name });
    assert.ok(r.json && r.json.error && r.json.error.startsWith('No upload named ' + name), name + ': ' + r.body);
  }
  assert.ok(fs.existsSync(u.root + '/status'));
  assert.deepEqual(u.photos(), ['.upload-123']);
  assert.deepEqual(u.removed, [], 'nothing taken off the TV');
});

// ---- Review fixes: numbers, leftovers, errors ----

test("a removed upload's number is never given again", async () => {
  const u = uploads();
  await u.upload('a.jpg');
  await u.upload('b.jpg');
  await u.call('POST', '/api/uploads/remove', { name: '00002-b.jpg' });
  const r = await u.upload('b.jpg');
  assert.equal(r.status, 200, r.body);
  assert.deepEqual(u.photos(), ['00001-a.jpg', '00003-b.jpg']);
});

test('part files left from before the box restarted are removed', async () => {
  const u = uploads();
  u.put('.upload-abc123');
  u.put('00001-a.jpg');
  createWebsite(Object.assign(realIo(), { config, videoRoot: u.root, now: () => u.now, freeBytes: () => u.free, startSync: () => true }));
  assert.deepEqual(u.photos(), ['00001-a.jpg']);
});

test('an upload the box fails to write is logged as an error', async () => {
  const u = uploads();
  const { Writable } = require('stream');
  const real = fs.createWriteStream;
  fs.createWriteStream = (p, o) => {
    real(p, o).destroy(); // the part file exists, as on the box
    return new Writable({ write(chunk, enc, done) { done(Object.assign(new Error('no space left on device'), { code: 'ENOSPC' })); } });
  };
  let r;
  try { r = await u.upload('clip.mov', 1000); } finally { fs.createWriteStream = real; }
  assert.equal(r.status, 400);
  assert.deepEqual(u.photos(), []);
  assert.ok(u.logs.includes('ERROR: Upload of clip.mov failed on the box: no space left on device'), u.logs.join('\n'));
  assert.ok(u.logs.includes('Upload of clip.mov stopped partway; nothing kept.'));
});

test('a phone dropping off mid-upload is not logged as an error', async () => {
  const u = uploads();
  const stream = new Readable({
    read() {
      this.push(Buffer.alloc(100, 1));
      this.destroy(Object.assign(new Error('read ETIMEDOUT'), { code: 'ETIMEDOUT' }));
    },
  });
  const r = await u.w.receiveUpload({ name: 'clip.mov', length: 1000, stream });
  assert.equal(r.status, 400);
  assert.deepEqual(u.photos(), []);
  assert.ok(!u.logs.some((l) => l.startsWith('ERROR')), u.logs.join('\n'));
  assert.ok(u.logs.includes('Upload of clip.mov stopped partway; nothing kept.'));
});

test('a range sends exactly those bytes', async () => {
  const u = uploads();
  fs.mkdirSync(u.root + '/photos');
  const data = Buffer.from(Array.from({ length: 1000 }, (_, i) => i % 251));
  fs.writeFileSync(u.root + '/photos/00001-v.mp4', data);
  for (const [range, start, end] of [['bytes=5-9', 5, 9], ['bytes=-10', 990, 999], ['bytes=995-5000', 995, 999]]) {
    const r = u.w.fileResponse('/photos/00001-v.mp4', range);
    assert.equal(r.status, 206, range);
    assert.deepEqual([r.start, r.end], [start, end], range);
    assert.equal(r.headers['Content-Length'], end - start + 1, range);
  }
});

test("the website won't show a folder inside photos", async () => {
  const u = uploads();
  fs.mkdirSync(u.root + '/photos/x', { recursive: true });
  const r = await u.call('POST', '/api/show', { target: 'photos/x' });
  assert.equal(r.status, 400, r.body);
  assert.ok(!fs.existsSync(u.root + '/override.json'));
});

// ---- Filters on odd boxes ----

test('with no uploads the website lists no items', async () => {
  assert.deepEqual((await site({ halloween: ['fuzzy.mp4'], upload: ['x.mp4'] }).call('GET', '/api/items')).json.items, [], 'nor a GitHub folder named upload');
});

test('custom copies of the GitHub playlists are dropped when the website starts', async () => {
  const logs = [];
  const raw = JSON.parse(STARTING).filters;
  const party = { name: 'Party', folders: ['halloween'], schedule: [{ from: '12-01', to: '12-31' }] };
  const edited = ({ name: 'Christmas', folders: ['christmas'], github: 'Christmas', schedule: [{ from: '12-01', to: '12-31', weekdays: ['fri'] }] });
  const s = site({}, { log: (m) => logs.push(m), github: raw, filters: [raw[0], party, raw[2], edited] });
  assert.deepEqual(JSON.parse(s.files[FILTERS]).filters, [party, edited], 'Party and the edited Christmas stay');
  for (const name of ['Halloween kid', 'Thanksgiving']) {
    assert.ok(logs.includes('Dropping the custom playlist ' + name + ': GitHub has a playlist of that name.'), logs.join('\n'));
  }
});

test('the website saves a playlist without days and times', async () => {
  const logs = [];
  const s = site({}, { log: (m) => logs.push(m), github: JSON.parse(STARTING).filters, filters: [] });
  const r = await save(s, [{ name: 'Party', folders: ['halloween'] }]);
  assert.equal(r.status, 200, JSON.stringify(r.json));
  const saved = () => JSON.parse(s.files[FILTERS]).filters.find((f) => f.name === 'Party');
  assert.deepEqual(saved().schedule, []);
  // Started again: still there.
  const again = site({}, { log: (m) => logs.push(m), files: s.files });
  assert.deepEqual(JSON.parse(again.files[FILTERS]).filters.find((f) => f.name === 'Party').schedule, []);
  assert.ok(!logs.some((l) => l.startsWith('Dropping')), logs.join('\n'));
});

test('custom copies are only dropped once, so a later clash keeps the custom playlist', async () => {
  const party = { name: 'Party', folders: ['halloween'], schedule: [{ from: '12-01', to: '12-31' }] };
  const s = site({}, { github: [{ name: 'Halloween kid', folders: ['halloween'] }], filters: [party],
    files: { [ROOT + '/.custom-copies-dropped']: 'done\n' } });
  // GitHub now has a Party too: the custom one is kept in the file (skipped, not deleted).
  const s2 = site({}, { github: [{ name: 'Party', folders: ['x'] }], filters: [party],
    files: { [ROOT + '/.custom-copies-dropped']: 'done\n' } });
  assert.deepEqual(JSON.parse(s.files[FILTERS]).filters.map((f) => f.name), ['Party']);
  assert.deepEqual(JSON.parse(s2.files[FILTERS]).filters.map((f) => f.name), ['Party']);
});

// ---- What a filter holds ----

const upload = (n, name = 'a') => 'photos/' + String(n).padStart(5, '0') + '-' + name + '.jpg';
const listOf = async (s) => (await s.call('GET', '/api/filters')).json;
// What each filter plays with the TV facing the way given, by name.
async function playsFacing(s, facing) {
  s.files[ROOT + '/screen.json'] = JSON.stringify({ orientation: facing });
  return (await listOf(s)).plays_now;
}
const change = (s, name, body) => s.call('POST', '/api/filters/items', Object.assign({ name }, body));
// Saves the filter `name` with `more`, and leaves the others.
const saveOne = async (s, name, more) => {
  const { filters, version } = await listOf(s);
  return s.call('POST', '/api/filters', { version, filters: filters.map((f) => Object.assign({ name: f.name, github: f.github }, f.name === name ? more : {})) });
};
const FAMILY_OF = (...items) => ({ name: 'Family', items, schedule: [] });

test('one photo is in two playlists', async () => {
  const s = site({ photos: ['00001-a.jpg'] }, { filters: [FAMILY_OF(upload(1)), { name: 'Party', items: [upload(1)], schedule: [] }] });
  assert.equal((await change(s, 'Party', { remove: [upload(1)] })).status, 200);
  assert.deepEqual((await listOf(s)).plays_now, { Family: [upload(1)], Party: [] });
});

test('what people add joins a playlist that takes it', async () => {
  const s = site({ photos: ['00001-a.jpg'] }, { filters: [FAMILY_OF(), { name: 'Party', items: [], schedule: [] }] });
  assert.equal((await saveOne(s, 'Family', { uploads_after: true })).status, 200);
  assert.deepEqual((await listOf(s)).plays_now.Family, [], 'not those there already');
  s.folders[ROOT + '/photos'].push('00002-b.jpg');
  assert.deepEqual((await listOf(s)).plays_now, { Family: [upload(2, 'b')], Party: [] });
  await saveOne(s, 'Family', { uploads_after: true });
  assert.deepEqual((await listOf(s)).plays_now.Family, [upload(2, 'b')], 'asked again, it goes on from where it did');
});

test('turning off what joins keeps what had joined', async () => {
  const s = site({ photos: ['00001-a.jpg', '00002-a.jpg', '00003-a.jpg'], christmas: ['tree.mp4'] },
    { filters: [Object.assign(FAMILY_OF(), { uploads_after: 0, folders: ['christmas'], leave_out: [upload(2)] })] });
  const before = (await listOf(s)).plays_now.Family;
  assert.deepEqual(before, [upload(1), upload(3), 'christmas/tree.mp4']);
  assert.equal((await saveOne(s, 'Family', { uploads_after: null, folders: [] })).status, 200);
  s.folders[ROOT + '/photos'].push('00004-a.jpg');
  s.folders[ROOT + '/christmas'].push('new.mp4');
  assert.deepEqual((await listOf(s)).plays_now.Family, before);
});

test('items are put in and taken out in one save', async () => {
  const names = Array.from({ length: 101 }, (_, i) => upload(i + 1).slice(7));
  let saves = 0;
  const s = site({ photos: names, christmas: ['sleigh.mp4', 'tree.mp4'] }, {
    filters: [Object.assign(FAMILY_OF(upload(1)), { folders: ['christmas'] })], cantWrite: (p) => { if (p === FILTERS) saves++; },
  });
  const hundred = names.slice(1).map((n) => 'photos/' + n);
  const r = await change(s, 'Family', { add: hundred, remove: [upload(1), 'christmas/tree.mp4'] });
  assert.equal(r.status, 200, r.body);
  assert.equal(r.json.message, 'Family has 101 photos and videos now.');
  assert.equal(saves, 1);
  assert.deepEqual((await listOf(s)).plays_now.Family, hundred.concat('christmas/sleigh.mp4'));
  await change(s, 'Family', { add: ['christmas/tree.mp4'] });
  s.folders[ROOT + '/christmas'].push('zebra.mp4');
  assert.deepEqual((await listOf(s)).plays_now.Family.slice(100), ['christmas/sleigh.mp4', 'christmas/tree.mp4', 'christmas/zebra.mp4']);
  assert.equal((await change(s, 'Family', { add: hundred.concat(upload(1)) })).status, 400, 'at most 100');
});

test('a wrong name changes nothing in a playlist', async () => {
  const s = site({ photos: ['00001-a.jpg'] }, { filters: [FAMILY_OF()] });
  const before = s.files[FILTERS];
  for (const [name, body, says] of [['Family', { add: [upload(1), upload(9)] }, upload(9)], ['Family', { add: [upload(1)], remove: [upload(9)] }, upload(9)],
    ['Family', { add: [upload(1), 5] }, 'Not on the box'], ['Easter', { add: [upload(1)] }, 'No playlist called Easter on the box.'],
    ['Family', { add: [upload(1)], remove: [upload(1)] }, upload(1)], ['Family', {}, 'Name something'], ['Family', { add: 'x' }, 'at most 100']]) {
    const r = await change(s, name, body);
    assert.ok(r.status >= 400 && r.json.error.includes(says), r.body);
  }
  assert.equal(s.files[FILTERS], before);
});

test('a change to a GitHub playlist is kept on this box', async () => {
  const s = site({ photos: ['00001-a.jpg'], christmas: ['tree.mp4'] }, { filters: [], github: JSON.parse(STARTING).filters });
  assert.equal((await change(s, 'Christmas', { add: [upload(1)] })).status, 200);
  s.folders[ROOT + '/christmas'].push('sleigh.mp4');
  const { filters, plays_now: plays } = await listOf(s);
  assert.deepEqual(plays.Christmas, [upload(1), 'christmas/sleigh.mp4', 'christmas/tree.mp4']);
  assert.deepEqual(filters.map((f) => [f.name, f.edited]), [['Halloween kid', false], ['Halloween grownup', false], ['Thanksgiving', false], ['New Year', false], ['Christmas', true]], 'and in its place');
  await change(s, 'Christmas', { remove: [upload(1)] });
  assert.deepEqual(saved(s)[4], { github: 'Christmas' }, "GitHub's again once it is the same");
});

test('a GitHub playlist emptied on the box stays empty', async () => {
  const s = site({ christmas: ['tree.mp4'] }, { filters: [], github: JSON.parse(STARTING).filters });
  const r = await saveOne(s, 'Christmas', { items: [], folders: [] });
  assert.equal(r.status, 200, r.body);
  assert.match(r.json.black, /^Christmas has nothing in it, so the TV is black when it is on\.$/);
  s.folders[ROOT + '/christmas'].push('sleigh.mp4');
  assert.deepEqual((await listOf(s)).plays_now.Christmas, []);
  await saveOne(s, 'Christmas', { use_github: true });
  assert.deepEqual((await listOf(s)).plays_now.Christmas, ['christmas/sleigh.mp4', 'christmas/tree.mp4']);
});

test('an empty playlist is kept', async () => {
  const s = site({}, { filters: [] });
  const r = await save(s, [FAMILY_OF()]);
  assert.deepEqual([r.status, r.json.message, r.json.black], [200, 'Saved 1 playlist.', undefined]);
  const logs = [];
  const logic = require('../logic.js').createScheduler({ config, videoRoot: ROOT, readText: (p) => (p in s.files ? s.files[p] : null), listFolder: () => null, log: (m) => logs.push(m) });
  assert.deepEqual(logic.readFilters().map((f) => f.name), ['Family']);
  assert.ok(!logs.some((l) => l.startsWith('ERROR')), logs.join('\n'));
  const timed = await saveOne(s, 'Family', { schedule: allYear });
  assert.equal(timed.json.black, 'Family has nothing in it, so the TV is black when it is on.');
});

test('what is given back undoes what was done since', async () => {
  const s = site({ photos: ['00001-a.jpg', '00002-a.jpg'], christmas: ['tree.mp4'] }, { filters: [Object.assign(FAMILY_OF(upload(1)), { folders: ['christmas'] })] });
  const before = (await listOf(s)).filters[0];
  await change(s, 'Family', { add: [upload(2)], remove: ['christmas/tree.mp4'] });
  await saveOne(s, 'Family', { uploads_after: true });
  await saveOne(s, 'Family', before);
  assert.deepEqual((await listOf(s)).filters[0], before);
});

test('a photo put in meanwhile is not lost by a save of something else', async () => {
  const s = site({ photos: ['00001-a.jpg'] }, { filters: [FAMILY_OF()] });
  const { version } = await listOf(s);
  await change(s, 'Family', { add: [upload(1)] });
  const r = await s.call('POST', '/api/filters', { version, filters: [{ name: 'Family', schedule: allYear }] });
  assert.equal(r.status, 200, r.body);
  assert.deepEqual([saved(s)[0].items, saved(s)[0].schedule], [[upload(1)], allYear]);
});

test("a guest's playlist made meanwhile is not lost by a save", async () => {
  const s = site({ photos: ['00001-a.jpg'] }, { filters: [FAMILY_OF()] });
  const { version } = await listOf(s);
  const sue = { name: 'Aunt Sue', items: [upload(1)], schedule: [], guest: { id: 'aunt-sue', sent: [upload(1)] } };
  s.files[FILTERS] = JSON.stringify({ filters: [FAMILY_OF(), sue] });
  assert.equal((await s.call('POST', '/api/filters', { version, filters: [{ name: 'Family', schedule: allYear }] })).status, 200);
  assert.deepEqual(saved(s)[1], sue);
});

test('the website lists the uploads and their playlists', async () => {
  const s = site({ halloween: ['fuzzy.mp4'], photos: ['00001-tall.jpg', '00002-wide.mp4', '00003-broken.jpg'] },
    { filters: [FAMILY_OF('photos/00001-tall.jpg'), { name: 'Party', items: ['photos/00001-tall.jpg'], schedule: [] }] });
  const item = (path, kind, shape, playlists) => ({ path: 'photos/' + path, kind, shape, orientation: 'automatic', playlists });
  assert.deepEqual((await s.call('GET', '/api/items')).json, { items: [
    item('00001-tall.jpg', 'photo', 'portrait', ['Family', 'Party']), item('00002-wide.mp4', 'video', 'landscape', []), item('00003-broken.jpg', 'photo', null, []),
  ] });
});

test('deleting a playlist deletes only uploads ticked in it', async () => {
  const s = site({ photos: ['00001-a.jpg', '00002-a.jpg', '00003-a.jpg'], christmas: ['tree.mp4'] },
    { filters: [{ name: 'Party', items: [upload(1), upload(2), 'christmas/tree.mp4'], uploads_after: 0, schedule: [] }, FAMILY_OF(upload(1))], github: JSON.parse(STARTING).filters });
  const removes = (name, uploads) => s.call('POST', '/api/filters/remove', { name, uploads });
  assert.match((await removes('Christmas', [])).json.error, /comes from GitHub/);
  assert.equal((await removes('Easter', [])).status, 404);
  const r = await removes('Party', [upload(1), upload(3), 'christmas/tree.mp4']);
  assert.equal(r.status, 200, r.body);
  assert.deepEqual(r.json.removed, [upload(1)], 'not one that only joined, nor a video from GitHub');
  assert.ok(!s.files[FILTERS].includes('00001') && !s.files[FILTERS].includes('Party'), s.files[FILTERS]);
});

// ---- Orientations ----

const ORIENTATION = ROOT + '/orientation.json';
const orient = (s, names, orientation) => s.call('POST', '/api/orientations', { names, orientation });
const WIDE = 'photos/00001-wide.jpg';

test('an orientation is set and taken back', async () => {
  let changed = 0;
  const s = site({ photos: ['00001-wide.jpg'] }, { filters: [FAMILY_OF(WIDE), { name: 'Party', items: [WIDE], schedule: [] }], filtersChanged: async () => { changed++; } });
  assert.deepEqual((await listOf(s)).plays_now, { Family: [], Party: [] });
  const r = await orient(s, [WIDE], 'portrait');
  assert.equal(r.json.message, WIDE + ' is portrait now. It shows while the TV is portrait, as it is now.');
  assert.deepEqual([(await listOf(s)).plays_now, changed], [{ Family: [WIDE], Party: [WIDE] }, 1]);
  assert.equal((await s.call('GET', '/api/items')).json.items[0].orientation, 'portrait');
  const back = await orient(s, [WIDE], 'automatic');
  assert.equal(back.json.message, WIDE + " is automatic now. It doesn't show while the TV is portrait, as it is now.");
  assert.deepEqual([(await listOf(s)).plays_now, JSON.parse(s.files[ORIENTATION])], [{ Family: [], Party: [] }, {}]);
});

test('a wrong name or orientation sets nothing', async () => {
  const s = site({ photos: ['00001-wide.jpg'], christmas: ['tree.mp4'] }, { filters: [] });
  for (const [names, way] of [[[WIDE, upload(9)], 'portrait'], [[WIDE, 'christmas/tree.mp4'], 'portrait'], [[WIDE], 'sideways'], [[], 'portrait'], [WIDE, 'portrait']]) {
    const r = await orient(s, names, way);
    assert.ok(r.status >= 400 && r.json.error, r.body);
  }
  assert.ok(!(ORIENTATION in s.files));
});

test('an orientation goes with its upload', async () => {
  const u = uploads();
  u.put('00001-a.jpg');
  await u.call('POST', '/api/orientations', { names: [upload(1)], orientation: 'portrait' });
  const read = () => JSON.parse(fs.readFileSync(u.root + '/orientation.json', 'utf8'));
  assert.deepEqual(read(), { [upload(1)]: 'portrait' });
  await u.call('POST', '/api/uploads/remove', { name: '00001-a.jpg' });
  assert.deepEqual(read(), {});
});

test('a damaged orientation file is not written over', async () => {
  const s = site({ photos: ['00001-wide.jpg', '00002-tall.jpg'] }, { filters: [{ name: 'Ours', uploads_after: 0, schedule: [] }], files: { [ORIENTATION]: '{"photos/00001-wi' } });
  const r = await orient(s, [WIDE], 'portrait');
  assert.deepEqual([r.status, s.files[ORIENTATION]], [500, '{"photos/00001-wi']);
  assert.deepEqual((await listOf(s)).plays_now.Ours, ['photos/00002-tall.jpg']);
});

// ---- A box with tags changes over ----

const KEPT = ROOT + '/.before-playlists-without-tags';
const MARK = '"without_tags": true';
// A box from then. Its uploads: 1 family, 2 scary, 3 halloween, 4 thanksgiving, 5 nothing,
// 6 a wide one tagged portrait, 7 a tall one tagged landscape, 8 a wide one tagged both, 9 family and scary.
const OLD_DIRS = { christmas: ['mochi.mp4', 'wide.mp4'], 'christmas/village': ['snow.mp4'], halloween: ['fuzzy.mp4'], thanksgiving: ['dusk.mp4'],
  photos: ['00001-a.jpg', '00002-a.jpg', '00003-wide.jpg', '00004-a.jpg', '00005-a.jpg', '00006-wide.jpg', '00007-a.jpg', '00008-wide.jpg', '00009-a.jpg'] };
const OLD_TAGS = { [upload(1)]: ['family'], [upload(2)]: ['scary'], [upload(3, 'wide')]: ['halloween'], [upload(4)]: ['thanksgiving'], [upload(6, 'wide')]: ['portrait', 'family'],
  [upload(7)]: ['landscape'], [upload(8, 'wide')]: ['portrait', 'landscape'], [upload(9)]: ['family', 'scary'] };
const OLD = [
  { name: 'Mochi Cafe', anyOf: ['christmas-village'], except: [], websites: [{ url: 'http://tvbox.local:8090/mochi-cafe/', refreshMinutes: 60 }], schedule: [{ from: '01-01', to: '12-31' }], off: true },
  { name: 'Christmas no village', anyOf: ['christmas'], except: ['christmas-village'], schedule: [{ from: '12-01', to: '12-31' }] },
  { name: 'Ours', anyOf: ['upload'], except: ['scary'], schedule: [] },
  { name: 'Mixed', anyOf: ['family', 'halloween'], except: [], schedule: [{ from: '06-01', to: '06-30', weekdays: ['fri'], times: [{ start: '17:00', stop: '23:00' }] }] },
  { name: 'Later', anyOf: ['easter'], schedule: [] },
  { name: 'Bad', anyOf: ['family'], schedule: [{ from: '01-01', to: '12-31', times: [{ start: '5pm', stop: '23:00' }] }] },
  { name: 'Christmas', github: 'Christmas', anyOf: ['christmas', 'family'], except: [], schedule: [{ from: '12-20', to: '12-26' }] },
];
const oldSite = (extra = {}, dirs = OLD_DIRS) => site(dirs, Object.assign({ filters: OLD, tags: OLD_TAGS, github: JSON.parse(STARTING).filters }, extra));
// What a box with tags played: the items with any of the tags and none of the others, that suit the TV.
function playedWithTags(f, facing, dirs = OLD_DIRS, tags = OLD_TAGS) {
  const out = [];
  for (const [dir, names] of Object.entries(dirs)) {
    for (const n of names) {
      const path = dir + '/' + n;
      const has = dir === 'photos' ? ['upload'].concat(tags[path] || []) : [dir.replace('/', '-')];
      const shapes = ['portrait', 'landscape'].filter((o) => has.includes(o));
      const shape = shapes.length === 1 ? shapes[0] : n.includes('wide') ? 'landscape' : 'portrait';
      if (f.anyOf.some((t) => has.includes(t)) && !(f.except || []).some((t) => has.includes(t)) && shape === facing) out.push(path);
    }
  }
  return out.sort();
}
const GOOD_OLD = OLD.filter((f) => f.name !== 'Bad').concat(JSON.parse(STARTING).filters.filter((f) => f.name !== 'Christmas'));
async function playsAsBefore(s, why) {
  for (const facing of ['portrait', 'landscape']) {
    const plays = await playsFacing(s, facing);
    for (const f of GOOD_OLD) assert.deepEqual((plays[f.name] || ['(gone)']).slice().sort(), playedWithTags(f, facing), [why, f.name, facing].join(' '));
  }
}

test("a box's playlists play the same without tags", async () => {
  const logs = [];
  const s = oldSite({ log: (m) => logs.push(m) });
  assert.ok(s.files[FILTERS].includes(MARK) && !(TAGS in s.files), 'changed over');
  assert.ok(logs.some((l) => l.startsWith('Playlists: they hold their photos and videos themselves now')), logs.join('\n'));
  await playsAsBefore(s, 'after');
  const { filters } = await listOf(s);
  assert.deepEqual(filters.map((f) => f.name), ['Mochi Cafe', 'Christmas no village', 'Ours', 'Mixed', 'Later', 'Bad', 'Christmas', 'Halloween kid', 'Halloween grownup', 'Thanksgiving', 'New Year']);
  for (const f of OLD) {
    const now = filters.find((x) => x.name === f.name);
    assert.deepEqual([now.schedule, now.off, now.websites.length], [f.schedule, f.off, (f.websites || []).length], f.name);
  }
  s.folders[ROOT + '/christmas'].push('new.mp4');
  s.folders[ROOT].push('easter');
  s.folders[ROOT + '/easter'] = ['egg.mp4'];
  s.folders[ROOT + '/photos'].push('00010-a.jpg');
  const plays = await playsFacing(s, 'portrait');
  assert.ok(plays['Christmas no village'].includes('christmas/new.mp4'));
  assert.ok(plays.Ours.includes(upload(10)) && !plays.Mixed.includes(upload(10)));
  assert.deepEqual(plays.Later, ['easter/egg.mp4']);
});

test('a tag no playlist uses becomes a playlist', async () => {
  const thirty = 'a'.repeat(30);
  const s = site({ photos: ['00001-a.jpg', '00002-a.jpg'] }, {
    filters: [{ name: 'Late', anyOf: ['x'], schedule: [] }, { name: thirty.toUpperCase(), anyOf: ['x'], schedule: [] }], github: JSON.parse(STARTING).filters,
    tags: { [upload(1)]: ['babies', 'black', 'portrait'], [upload(2)]: ['babies', thirty] },
  });
  const { filters } = await listOf(s);
  const made = filters.filter((f) => f.items.length);
  assert.deepEqual(made.map((f) => [f.name, f.items, f.schedule]), [
    ['a'.repeat(23) + ' photos', [upload(2)], []], ['babies', [upload(1), upload(2)], []], ['black photos', [upload(1)], []],
  ]);
  assert.deepEqual(filters.slice(0, 2).map((f) => f.name), ['Late', thirty.toUpperCase()], "below the box's own");
});

test('changing over minds what GitHub\'s playlists name', async () => {
  const github = (...filters) => filters.map((f) => ({ schedule: allYear, ...f }));
  // Its folder is empty yet, and an upload has the tag.
  const easter = site({ photos: ['00001-a.jpg'] }, { filters: [], github: github({ name: 'Easter', anyOf: ['easter'] }), tags: { [upload(1)]: ['easter'] } });
  easter.folders[ROOT].push('easter');
  easter.folders[ROOT + '/easter'] = ['egg.mp4'];
  assert.deepEqual((await listOf(easter)).plays_now.Easter.sort(), ['easter/egg.mp4', upload(1)]);
  // Only GitHub's version names the tag, and this box has its own.
  const own = site({ photos: ['00001-a.jpg'] }, { filters: [{ name: 'Christmas', github: 'Christmas', anyOf: ['christmas-village'], schedule: [] }],
    github: github({ name: 'Christmas', anyOf: ['christmas'] }), tags: { [upload(1)]: ['christmas'] } });
  assert.deepEqual((await listOf(own)).filters.map((f) => [f.name, f.items]), [['Christmas', []], ['christmas photos', [upload(1)]]]);
  // An upload left out by its tag.
  const but = site({ photos: ['00001-a.jpg', '00002-a.jpg'] }, { filters: [], github: github({ name: 'All', anyOf: ['upload'], except: ['scary'] }), tags: { [upload(1)]: ['scary'] } });
  assert.deepEqual((await listOf(but)).plays_now.All, [upload(2)]);
  // A mistake in the box's version: GitHub's plays, in GitHub's place.
  const broken = site({ photos: ['00001-a.jpg'], christmas: ['tree.mp4'] }, {
    filters: [{ name: 'Christmas', github: 'Christmas', anyOf: ['christmas'], schedule: [{ from: '13-01', to: '12-31' }] }],
    github: github({ name: 'Christmas', anyOf: ['christmas'] }, { name: 'Halloween', anyOf: ['scary'] }), tags: { [upload(1)]: ['scary'] } });
  const logic = require('../logic.js').createScheduler({ config, videoRoot: ROOT, readText: (p) => (p in broken.files ? broken.files[p] : null), listFolder: (p) => broken.folders[p] || null, log: () => {} });
  assert.deepEqual(logic.readFilters().map((f) => f.name), ['Christmas', 'Halloween']);
});

test('a playlist with a mistake in it doesn\'t stop the others being saved', async () => {
  const bad = { name: 'Old', anyOf: ['Fav Orites'], schedule: allYear };
  const s = site({ photos: ['00001-a.jpg'] }, { files: { [FILTERS]: JSON.stringify({ filters: [bad, FAMILY_OF()] }) } });
  const order = await save(s, [{ name: 'Family', was: 'Family' }, { name: 'Old', was: 'Old' }]);
  assert.equal(order.status, 200, order.body);
  assert.deepEqual(JSON.parse(s.files[FILTERS]).filters.map((f) => [f.name, f.anyOf]), [['Family', undefined], ['Old', bad.anyOf]]);
  const mended = await save(s, [{ name: 'Family', was: 'Family' }, { name: 'Old', was: 'Old', items: [upload(1)] }]);
  assert.equal(mended.status, 200, mended.body);
  assert.deepEqual((await listOf(s)).plays_now.Old, [upload(1)]);
});

test('items go in the playlist that plays, not one it hides', async () => {
  const s = site({ photos: ['00001-a.jpg'] }, { files: { [ROOT + '/.custom-copies-dropped']: 'done\n' }, filters: [{ name: 'Easter', items: [], schedule: [] }], github: [{ name: 'Easter', anyOf: ['easter'], schedule: allYear }] });
  assert.equal((await change(s, 'Easter', { add: [upload(1)] })).status, 200);
  assert.deepEqual((await listOf(s)).plays_now.Easter, [upload(1)]);
});

test('a save can\'t take the place of a visitor\'s playlist', async () => {
  const sue = { name: 'Aunt Sue', items: [upload(1)], schedule: [], guest: { id: 'aunt-sue', sent: [upload(1)] } };
  const s = site({ photos: ['00001-a.jpg'] }, { filters: [FAMILY_OF(), sue] });
  const before = s.files[FILTERS];
  const r = await save(s, [{ name: 'Aunt Sue', was: 'Family' }]);
  assert.deepEqual([r.status, r.json.error], [400, 'Aunt Sue: a visitor\'s playlist is called that; pick another name.']);
  assert.equal(s.files[FILTERS], before);
});

test('a photo put in a playlist while a visitor\'s are replaced stays', async () => {
  const sent = [upload(1), upload(2), upload(3)];
  const s = site({ photos: ['00001-a.jpg', '00002-a.jpg', '00003-a.jpg'] }, {
    filters: [FAMILY_OF(), { name: 'Aunt Sue', items: sent, schedule: [], guest: { id: 'aunt-sue', sent } }],
    beforeRemove: async (file) => { if (file.endsWith(upload(1))) await change(s, 'Family', { add: [upload(2)] }); },
  });
  assert.equal((await s.call('POST', '/api/visitor/play', { guest: 'Aunt Sue', keep: ['00003-a.jpg'] })).status, 200);
  assert.deepEqual((await listOf(s)).filters.map((f) => f.items), [[upload(2)], [upload(3)]]);
});

test('a pick that names a tag ends', async () => {
  const pick = (o) => JSON.stringify(Object.assign({ setAt: +SIX_PM, expires: null, untilCleared: true }, o));
  const after = (o) => {
    const logs = [];
    const s = oldSite({ files: { [OVERRIDE]: pick(o) } });
    const logic = require('../logic.js').createScheduler({ config, videoRoot: ROOT, readText: (p) => (p in s.files ? s.files[p] : null),
      writeText: () => {}, removeFile: (p) => { delete s.files[p]; }, listFolder: (p) => s.folders[p] || null, log: (m) => logs.push(m) });
    const { status } = logic.whatToShow(logic.readFilters(), SIX_PM, { warnedText: null });
    return [status, OVERRIDE in s.files, logs.filter((l) => l.startsWith('Ending')).length];
  };
  assert.deepEqual(after({ tags: ['babies'], filters: [] }), ['Halloween kid (scheduled until 7:30 PM)', false, 1]);
  assert.deepEqual(after({ tags: null, filters: [] }), ['black (override until cleared)', true, 0]);
  assert.deepEqual(after({ tags: [], filters: ['Mixed'] }), ['Mixed (override until cleared)', true, 0]);
});

test('the box keeps a copy of its tags', async () => {
  const s = oldSite();
  assert.deepEqual([JSON.parse(s.files[KEPT + '/filters.json']), JSON.parse(s.files[KEPT + '/tags.json'])], [{ filters: OLD }, { tags: OLD_TAGS }]);
  assert.ok(!(TAGS in s.files));
  const before = JSON.stringify(s.files);
  const again = site(OLD_DIRS, { files: Object.assign({}, s.files) });
  again.files[GITHUB] = s.files[GITHUB];
  assert.equal(JSON.stringify(again.files), before);
  const none = site(OLD_DIRS, { filters: [FAMILY_OF()] });
  assert.ok(!Object.keys(none.files).some((p) => p.startsWith(KEPT)), 'no copy on a box with no tags');
});

test("a full card doesn't turn the TV black", async () => {
  for (const at of [KEPT, FILTERS, ORIENTATION]) {
    const logs = [];
    const s = oldSite({ cantWrite: (p) => p === at, log: (m) => logs.push(m) });
    await playsAsBefore(s, at);
    assert.deepEqual([JSON.parse(s.files[FILTERS]), JSON.parse(s.files[TAGS])], [{ filters: OLD }, { tags: OLD_TAGS }], at);
    assert.ok(logs.some((l) => l.startsWith("ERROR: Couldn't change the playlists over from tags")), logs.join('\n'));
    for (const r of [await change(s, 'Ours', { remove: [upload(1)] }), await saveOne(s, 'Ours', { items: [] }), await orient(s, [upload(1)], 'landscape'),
      await s.call('POST', '/api/github-filters', { name: 'Ours', on: false }), await s.call('POST', '/api/filters/remove', { name: 'Ours' })]) {
      assert.equal(r.status, 500, r.body);
      assert.match(r.json.error, /couldn't change its playlists over from tags yet/);
    }
    assert.equal((await show(s, { filters: ['Ours'] })).status, 200, 'it can still be played');
  }
});

test('a change that is cut off starts over', async () => {
  // On a real folder: cut off in the middle of the copy, before tags.json went, or before the save.
  for (const cut of ['copy', 'tags', 'save']) {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tvbox-over-')) + '/v';
    for (const [dir, names] of Object.entries(OLD_DIRS)) {
      fs.mkdirSync(root + '/' + dir, { recursive: true });
      for (const n of names) fs.writeFileSync(root + '/' + dir + '/' + n, 'x');
    }
    const put = (name, value) => fs.writeFileSync(root + '/' + name, JSON.stringify(value));
    put('filters.json', { filters: OLD }); put('tags.json', { tags: OLD_TAGS }); fs.writeFileSync(root + '/github-filters.json', STARTING);
    const mediaSize = (p) => (p.includes('wide') ? { width: 160, height: 96 } : { width: 96, height: 160 });
    const start = (more = {}) => createWebsite(Object.assign(realIo(), { config, videoRoot: root, now: () => SIX_PM, startSync: () => true, log() {}, mediaSize }, more));
    const kept = root + '/.before-playlists-without-tags';
    if (cut === 'copy') {
      fs.mkdirSync(kept + '.part');
      fs.writeFileSync(kept + '.part/filters.json', '{"filt');
    } else {
      const io = realIo();
      start(cut === 'tags' ? { removeFile: () => { throw new Error('power cut'); } } : { writeText: (p, t) => { if (p === root + '/filters.json') throw new Error('power cut'); io.writeText(p, t); } });
      assert.ok(fs.existsSync(root + '/tags.json') && fs.existsSync(kept));
    }
    const w = start();
    const get = async (p) => JSON.parse((await w.handle({ method: 'GET', path: p, headers: {}, body: '' })).body);
    for (const facing of ['portrait', 'landscape']) {
      put('screen.json', { orientation: facing });
      const { plays_now: plays, filters } = await get('/api/filters');
      for (const f of GOOD_OLD) assert.deepEqual(plays[f.name].slice().sort(), playedWithTags(f, facing), cut + ' ' + f.name);
      assert.equal(new Set(filters.map((f) => f.name)).size, filters.length);
    }
    assert.deepEqual(['filters.json', 'tags.json'].map((n) => JSON.parse(fs.readFileSync(kept + '/' + n, 'utf8'))), [{ filters: OLD }, { tags: OLD_TAGS }], cut);
    assert.ok(!fs.existsSync(kept + '.part') && !fs.existsSync(root + '/tags.json'), cut);
  }
});

test('a photo tagged with a shape plays as it did', async () => {
  const s = oldSite();
  assert.deepEqual(JSON.parse(s.files[ORIENTATION]), { [upload(6, 'wide')]: 'portrait', [upload(7)]: 'landscape' });
  const { items } = (await s.call('GET', '/api/items')).json;
  assert.deepEqual([6, 7, 8].map((n) => items[n - 1].orientation), ['portrait', 'landscape', 'automatic']);
  assert.ok((await playsFacing(s, 'portrait')).Ours.includes(upload(6, 'wide')));
  assert.ok((await playsFacing(s, 'landscape')).Ours.includes(upload(7)));
});

test('a damaged playlists file is not written over', async () => {
  const cut = '{"filters": [{"name": "Family", "items": ["photos/000';
  const u = uploads();
  u.put('00001-a.jpg');
  const file = u.root + '/filters.json';
  fs.writeFileSync(file, cut);
  const guest = await u.w.receiveUpload({ name: 'b.jpg', length: 1, stream: Readable.from([Buffer.from('x')]), guest: 'Aunt Sue' });
  for (const r of [guest, await u.call('POST', '/api/uploads/check', { name: 'Aunt Sue', files: [{ name: 'b.jpg', bytes: 1 }] }),
    await u.call('POST', '/api/uploads/remove', { name: '00001-a.jpg' }), await u.call('POST', '/api/filters', { filters: [FAMILY_OF()], version: 'x' }),
    await u.call('POST', '/api/filters/items', { name: 'Family', add: [upload(1)] }), await u.call('POST', '/api/filters/remove', { name: 'Family' })]) {
    assert.equal(r.status, 500, r.body);
    assert.match(JSON.parse(r.body).error, /can't read its file of playlists/);
  }
  assert.deepEqual([fs.readFileSync(file, 'utf8'), u.photos()], [cut, ['00001-a.jpg']]);
  assert.ok(u.logs.some((l) => l.includes(file + " can't be read")), u.logs.join('\n'));
  const s = oldSite({ filters: undefined, files: { [FILTERS]: cut } });
  assert.deepEqual([s.files[FILTERS], TAGS in s.files], [cut, true], 'nor when the website starts');
});

// ---- The easy page ----

// An uploads box where Christmas is GitHub's, and Family the owner's.
function visitorBox() {
  const u = uploads();
  fs.writeFileSync(u.root + '/github-filters.json', JSON.stringify({ filters: [{ name: 'Christmas', anyOf: ['christmas'], schedule: [] }] }));
  u.setFilters([{ name: 'Family', items: [], schedule: [] }]);
  // What a guest's filter holds, and what the box knows they sent.
  u.of = (name) => { const f = u.filters().find((x) => x.name === name); return f && [f.items, f.guest && f.guest.sent]; };
  u.check = (name, files = [{ name: 'a.jpg', bytes: 10 }]) => u.call('POST', '/api/uploads/check', { name, files });
  u.sendFor = async (name, guest, bytes = 1000) => {
    const data = Buffer.isBuffer(bytes) ? bytes : Buffer.alloc(bytes, 7);
    const r = await u.w.receiveUpload({ name, length: data.length, stream: Readable.from([data]), guest });
    return Object.assign({}, r, { json: JSON.parse(r.body) });
  };
  return u;
}

// The easy page's flow, run on its own with a fake box and page.
async function visitFlow(form, answers = {}) {
  const page = (await site().call('GET', '/')).body;
  const code = page.split('<script>').map((p) => p.split('</script>')[0]).find((p) => p.includes('function sendVisit'));
  assert.ok(code, 'the easy page has sendVisit');
  const context = {};
  require('vm').runInNewContext(code + '\nthis.sendVisit = sendVisit;', context);
  const calls = [];
  const said = [];
  const api = {
    check: async (files, name) => { calls.push(['check', files.map((f) => f.name), name]); return answers.check || { ok: true, guest: 'Aunt Sue' }; },
    upload: async (file, guest, onProgress) => { calls.push(['upload', file.name, guest]); onProgress(100); return (answers.upload && answers.upload(file)) || { ok: true, saved: '0000' + (calls.length) + '-' + file.name }; },
    play: async (guest, keep) => { calls.push(['play', guest, keep]); return { ok: true }; },
  };
  const ui = {
    say: (text, error) => said.push([text, Boolean(error)]),
    progress: () => {},
    remember: (name) => calls.push(['remember', name]),
  };
  const result = await context.sendVisit(form, api, ui);
  return { result, calls, said };
}

test('the easy page is at the box\'s address', async () => {
  const r = await site().call('GET', '/');
  assert.equal(r.status, 200);
  assert.equal(r.type, 'text/html');
  assert.ok(!r.body.includes('id="pin"') && !r.body.includes('X-Upload-Pin'), 'no PIN field');
  for (const text of ['<title>tvBox</title>', 'id="name"', 'type="file"', 'accept="image/*,video/*"', 'multiple',
    '>Put them on the TV<', '>Back to the schedule<']) {
    assert.ok(r.body.includes(text), 'easy page has ' + text);
  }
  assertScriptCompiles(r.body);
});

test('the visitor page is the only one', async () => {
  const s = site();
  assert.ok(!(await s.call('GET', '/')).body.includes('/advanced'), 'and links to no other');
  const r = await s.call('GET', '/advanced');
  assert.equal(r.status, 404);
  assert.deepEqual(r.json, { error: 'Not found.' });
});

test('the address code opens the easy page', async () => {
  const { addressUrl } = require('../address_code.js');
  const url = addressUrl('10.0.0.25', 80);
  assert.equal(url, 'http://10.0.0.25/');
  const r = await site().call('GET', new URL(url).pathname);
  assert.ok(r.body.includes('>Put them on the TV<'));
});

test("a guest's name becomes their playlist", async () => {
  const u = visitorBox();
  const called = async (name) => { const r = await u.check(name); assert.equal(r.status, 200, r.body); return r.json.guest; };
  assert.deepEqual([await called(' Aunt  Sue '), await called('José María'), await called("Bob  O'Brien!!")], ['Aunt Sue', 'Jose Maria', 'Bob O Brien']);
  const long = 'abcdefghijklmnopqrstuvwxyzabcdefghijklmn';
  assert.equal(await called(long), long.slice(0, 30));
  assert.equal((await u.call('POST', '/api/uploads/check', { files: [{ name: 'a.jpg', bytes: 10 }] })).json.guest, undefined, 'with no name');
  assert.equal(u.filters().length, 1, 'nothing is made by asking');

  assert.equal((await u.sendFor('Beach.JPG', 'Aunt Sue', 2 * MB)).status, 200);
  assert.equal((await u.sendFor('Lake.JPG', 'aunt  sue')).status, 200);
  await u.sendFor('Sea.jpg', 'José María');
  assert.deepEqual((await u.call('GET', '/api/filters')).json.filters.map((f) => [f.name, f.items, f.schedule]), [
    ['Family', [], []], ['Aunt Sue', ['photos/00001-beach.jpg', 'photos/00002-lake.jpg'], []], ['Jose Maria', ['photos/00003-sea.jpg'], []], ['Christmas', [], []],
  ]);
  assert.ok(u.logs.includes('Uploaded photos/00001-beach.jpg (2.0 MB) for Aunt Sue'), u.logs.join('\n'));
  assert.equal(u.filtersChanged, 3, 'the player is told');
});

test("a guest can't take the name of a playlist", async () => {
  const u = visitorBox();
  const before = JSON.stringify(u.filters());
  for (const name of ['christmas', 'family', 'Black']) {
    for (const r of [await u.check(name), await u.sendFor('Beach.JPG', name)]) {
      assert.deepEqual([r.status, r.json.error], [400, 'That name is taken by the box. Try adding your last name.'], name);
    }
  }
  assert.deepEqual([u.photos(), JSON.stringify(u.filters())], [[], before]);
});

test("a guest's playlist renamed by the owner is the owner's", async () => {
  const u = visitorBox();
  await u.sendFor('a.jpg', 'Aunt Sue');
  const { filters, version } = (await u.call('GET', '/api/filters')).json;
  const r = await u.call('POST', '/api/filters', { version, filters: filters.map((f) => (f.name === 'Aunt Sue' ? Object.assign(f, { name: 'Beach trip' }) : f)) });
  assert.equal(r.status, 200, r.body);
  const b = (await u.sendFor('b.jpg', 'Aunt Sue')).json.saved;
  assert.equal((await u.call('POST', '/api/visitor/play', { guest: 'Aunt Sue', keep: [b] })).status, 200);
  assert.deepEqual([u.of('Beach trip'), u.of('Aunt Sue')], [[['photos/00001-a.jpg'], undefined], [['photos/00002-b.jpg'], ['photos/00002-b.jpg']]]);
  assert.deepEqual(u.photos(), ['00001-a.jpg', '00002-b.jpg']);
});

test('a name with no letters or numbers is refused', async () => {
  const u = visitorBox();
  assert.equal((await u.check('   ')).json.error, 'Type your name first.');
  assert.equal((await u.check('!!!')).json.error, 'Use some letters or numbers in your name.');
  assert.equal((await u.sendFor('a.jpg', '!!!')).json.error, 'Use some letters or numbers in your name.');
});

test('the visitor\'s pictures play until changed', async () => {
  const f = await visitFlow({ name: ' Aunt Sue ', files: [{ name: 'a.jpg', size: 5 }, { name: 'b.mp4', size: 9 }] });
  assert.equal(f.result, true);
  assert.deepEqual(f.calls, [
    ['check', ['a.jpg', 'b.mp4'], 'Aunt Sue'],
    ['remember', 'Aunt Sue'],
    ['upload', 'a.jpg', 'Aunt Sue'],
    ['upload', 'b.mp4', 'Aunt Sue'],
    ['play', 'Aunt Sue', ['00003-a.jpg', '00004-b.mp4']],
  ]);
  assert.deepEqual(f.said.pop(), ['Done! Your pictures are on the TV now.', false]);
  // The box keeps just those two in Aunt Sue's playlist and plays it until cleared.
  const u = visitorBox();
  const a = await u.sendFor('a.jpg', 'Aunt Sue');
  const b = await u.sendFor('b.mp4', 'Aunt Sue');
  assert.deepEqual([a.json.saved, b.json.saved], ['00001-a.jpg', '00002-b.mp4']);
  const played = await u.call('POST', '/api/visitor/play', { guest: 'Aunt Sue', keep: [a.json.saved, b.json.saved] });
  assert.equal(played.status, 200, played.body);
  assert.deepEqual(u.pick(), [['Aunt Sue'], true]);
});

test('nothing plays when an upload is refused', async () => {
  const form = { name: 'Halloween', files: [{ name: 'a.jpg', size: 5 }] };
  const taken = 'That name is taken by the box. Try adding your last name.';
  const f = await visitFlow(form, { check: { ok: false, error: taken } });
  assert.equal(f.result, false);
  assert.deepEqual(f.said, [[taken, true]]);
  assert.ok(!f.calls.some((c) => c[0] === 'play' || c[0] === 'upload'));
  // Refused partway: stops there, plays nothing.
  const g = await visitFlow({ name: 'Aunt Sue', files: [{ name: 'a.jpg' }, { name: 'b.jpg' }] },
    { upload: (file) => (file.name === 'a.jpg' ? { ok: false, error: 'Too big: one file can be at most 4 GB.' } : null) });
  assert.equal(g.result, false);
  assert.deepEqual(g.said, [['Too big: one file can be at most 4 GB.', true]]);
  assert.ok(!g.calls.some((c) => c[0] === 'play' || (c[0] === 'upload' && c[1] === 'b.jpg')), 'nothing played, so nothing old deleted');
});

test('the easy page needs a name and a file', async () => {
  const files = [{ name: 'a.jpg', size: 5 }];
  for (const [form, text] of [
    [{ name: ' ', files }, 'Type your name first.'],
    [{ name: 'Aunt Sue', files: [] }, 'Choose some photos or videos first.'],
  ]) {
    const f = await visitFlow(form);
    assert.equal(f.result, false);
    assert.deepEqual(f.said, [[text, true]]);
    assert.deepEqual(f.calls, [], 'nothing sent');
  }
});

test('a returning visitor\'s old pictures are replaced', async () => {
  const u = visitorBox();
  const [old, kept, mine] = ['photos/00001-old.jpg', 'photos/00002-kept.jpg', 'photos/00003-mine.jpg'];
  for (const p of [old, kept, mine]) u.put(p.slice(7), 5);
  u.setFilters([{ name: 'Family', items: [kept], schedule: [] }, { name: 'Ours', uploads_after: 0, schedule: [] },
    { name: 'Aunt Sue', items: [old, kept, mine], schedule: [], guest: { id: 'aunt-sue', sent: [old, kept] } }]);
  const n1 = (await u.sendFor('new.jpg', 'Aunt Sue')).json.saved;
  assert.equal(n1, '00004-new.jpg');
  assert.ok(u.photos().includes('00001-old.jpg'), 'nothing old goes until the batch is done');
  const r = await u.call('POST', '/api/visitor/play', { guest: 'Aunt Sue', keep: [n1] });
  assert.equal(r.status, 200, r.body);
  assert.deepEqual(u.photos(), ['00002-kept.jpg', '00003-mine.jpg', '00004-new.jpg']);
  assert.deepEqual([u.of('Aunt Sue'), u.of('Family')], [[[mine, 'photos/00004-new.jpg'], ['photos/00004-new.jpg']], [[kept], undefined]]);
  assert.ok(u.logs.includes('Removed photos/00001-old.jpg (Aunt Sue added new pictures)'), u.logs.join('\n'));
  assert.deepEqual(u.removed, [u.root + '/photos/00001-old.jpg'], 'taken off mpv first');
  assert.deepEqual(u.pick(), [['Aunt Sue'], true]);
});

test('the box keeps only a visitor\'s own new pictures', async () => {
  const u = visitorBox();
  await u.sendFor('a.jpg', 'Aunt Sue');
  await u.sendFor('b.jpg', 'Bob');
  const before = JSON.stringify(u.filters());
  for (const body of [{ guest: 'Aunt Sue', keep: ['00002-b.jpg'] }, { guest: 'Aunt Sue', keep: [] }, { guest: 'Aunt Sue' },
    { guest: 'Aunt Sue', keep: ['missing.jpg'] }, { guest: 'Christmas', keep: ['00001-a.jpg'] }, { keep: ['00001-a.jpg'] }]) {
    const r = await u.call('POST', '/api/visitor/play', body);
    assert.equal(r.status, 400, JSON.stringify(body));
  }
  assert.deepEqual([u.photos(), JSON.stringify(u.filters())], [['00001-a.jpg', '00002-b.jpg'], before]);
  assert.ok(!fs.existsSync(u.root + '/override.json'), 'nothing played');
});

// The easy page's page-code-free script (shapeOf, fitNote, sendVisit), run on its own.
async function easyScript() {
  const page = (await site().call('GET', '/')).body;
  const code = page.split('<script>').map((p) => p.split('</script>')[0]).find((p) => p.includes('function sendVisit'));
  const context = {};
  require('vm').runInNewContext(code + '\nthis.shapeOf = shapeOf; this.fitNote = fitNote;', context);
  return { page, shapeOf: context.shapeOf, fitNote: context.fitNote };
}

test('the easy page shows each picked file with its shape', async () => {
  const { page, shapeOf } = await easyScript();
  assert.deepEqual([shapeOf(3000, 4000), shapeOf(4080, 3072), shapeOf(1080, 1080), shapeOf(0, 0)],
    ['portrait', 'landscape', 'square', null]);
  for (const text of ['id="thumbs"', 'URL.createObjectURL(file)', 'naturalWidth', 'videoWidth', "preload = 'metadata'",
    "portrait: 'Portrait', landscape: 'Landscape', square: 'Square'", "label.textContent = shape ? LABELS[shape] : ''"]) {
    assert.ok(page.includes(text), 'easy page has ' + text);
  }
  assertScriptCompiles(page);
});

test('the easy page warns when no picked file fits the TV', async () => {
  const { page, fitNote } = await easyScript();
  assert.equal(fitNote(['landscape', 'landscape'], 'portrait'), "The TV is portrait, so landscape pictures won't show until it's turned.");
  assert.equal(fitNote(['portrait'], 'landscape'), "The TV is landscape, so portrait pictures won't show until it's turned.");
  for (const [shapes, way] of [[['landscape', 'portrait'], 'portrait'], [['landscape', 'square'], 'portrait'],
    [['portrait'], 'portrait'], [[null], 'portrait'], [[], 'landscape'], [['landscape', null], 'landscape']]) {
    assert.equal(fitNote(shapes, way), '', JSON.stringify([shapes, way]));
  }
  // An unmeasured file doesn't stop the warning for the rest.
  assert.ok(fitNote(['landscape', null], 'portrait'));
  for (const text of ['id="fit"', "fetch('/api/screen')", "$('fit').textContent = fitNote(shapes, tvWay)"]) {
    assert.ok(page.includes(text), 'easy page has ' + text);
  }
});

test('done says the pictures won\'t show until the TV is turned', async () => {
  const note = "The TV is portrait, so landscape pictures won't show until it's turned.";
  const f = await visitFlow({ name: 'Aunt Sue', files: [{ name: 'wide.jpg', size: 5 }], note });
  assert.equal(f.result, true);
  assert.deepEqual(f.said.pop(), ["Done! They're on the box, but the TV is portrait, so they won't show until it's turned.", false]);
  assert.ok(f.calls.some((c) => c[0] === 'play'), 'still sent and played');
  const g = await visitFlow({ name: 'Aunt Sue', files: [{ name: 'tall.jpg', size: 5 }], note: '' });
  assert.deepEqual(g.said.pop(), ['Done! Your pictures are on the TV now.', false]);
});

// ---- The easy page: back to the schedule ----

// Runs the page's goBack with a box that answers `answer`, and gives what it asked and said.
async function goBackWith(answer) {
  const page = (await site().call('GET', '/')).body;
  const code = page.split('<script>').map((p) => p.split('</script>')[0]).find((p) => p.includes('function sendVisit'));
  const context = {};
  require('vm').runInNewContext(code + "\nthis.goBack = typeof goBack === 'function' ? goBack : null;", context);
  assert.ok(context.goBack, 'the easy page can go back to the schedule');
  const asked = [];
  const said = [];
  await context.goBack({ schedule: async () => { asked.push('schedule'); return answer; } }, (text, error) => said.push([text, Boolean(error)]));
  return { asked, said };
}

test('the easy page has a way back to the schedule', async () => {
  const page = (await site().call('GET', '/')).body;
  const card = page.indexOf('id="progress"');
  const button = page.indexOf('>Back to the schedule</button>');
  assert.ok(button > card && card > 0, 'below the card');
  assert.match(page, /id="backsaid"[^>]*role="status"/);
  assertScriptCompiles(page);
});

test("a visitor's pictures are stopped from the easy page", async () => {
  const page = (await site().call('GET', '/')).body;
  assert.match(page, /schedule: \(\) => postJson\('\/api\/schedule'/);
  const { asked, said } = await goBackWith({ ok: true, message: 'Override cancelled. Following the schedule.' });
  assert.deepEqual([asked, said], [['schedule'], [['The TV is back to its schedule.', false]]]);
  // What it posts ends the pick and deletes no pictures.
  const u = visitorBox();
  const up = await u.sendFor('a.jpg', 'Aunt Sue');
  assert.equal((await u.call('POST', '/api/visitor/play', { guest: 'Aunt Sue', keep: [up.json.saved] })).status, 200);
  assert.ok(fs.existsSync(u.root + '/override.json'));
  assert.equal((await u.call('POST', '/api/schedule', {})).status, 200);
  assert.ok(!fs.existsSync(u.root + '/override.json'), 'nothing is picked');
  assert.ok(fs.existsSync(u.root + '/photos/' + up.json.saved), 'the picture is still there');
});

test('the way back waits while pictures are being sent', async () => {
  // Both of the page's scripts, with a fake page and a box that answers when told to.
  const page = (await site().call('GET', '/')).body;
  const scripts = page.split('<script>').slice(1).map((p) => p.split('</script>')[0]);
  const things = {};
  const thing = () => ({ textContent: '', className: '', value: '', files: [], disabled: false, children: [], appendChild() {} });
  const $ = (id) => (things[id] = things[id] || thing());
  const waiting = {};
  const context = {
    document: { getElementById: $, createElement: thing },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    fetch: (at) => new Promise((r) => { waiting[at] = (answer) => r({ ok: true, json: async () => answer }); }),
    XMLHttpRequest: function Xhr() {
      Object.assign(this, { upload: {}, open() {}, send() { waiting.upload = () => { this.status = 200; this.responseText = '{"saved":"00001-a.jpg"}'; this.onload(); }; } });
    },
  };
  require('vm').createContext(context);
  for (const code of scripts) require('vm').runInContext(code, context);
  const settle = () => new Promise((r) => setImmediate(r));
  $('name').value = 'Aunt Sue';
  $('files').files = [{ name: 'a.jpg', size: 5 }];

  const back = $('back').onclick(); // slow, and still out when the sending starts
  const sending = $('send').onclick();
  await settle();
  assert.equal($('back').disabled, true);
  waiting['/api/schedule']({ message: 'ok' });
  await back;
  assert.equal($('back').disabled, true, 'the slow one coming back leaves it off');
  waiting['/api/uploads/check']({ guest: 'Aunt Sue' });
  await settle();
  assert.equal($('back').disabled, true, 'while a file is sent');
  waiting.upload();
  await settle();
  waiting['/api/visitor/play']({ message: 'ok' });
  await sending;
  assert.equal($('back').disabled, false, 'on again once done');
  $('name').value = '';
  await $('send').onclick(); // refused at once
  assert.equal($('back').disabled, false, 'and once refused');
});

test("the easy page says when it couldn't go back", async () => {
  const { said } = await goBackWith({ ok: false, error: "Couldn't reach the box." });
  assert.deepEqual(said, [["Couldn't reach the box.", true]]);
});

// ---- Website filters ----

const WEATHER_URL = 'https://example.com/weather';
const ABC = 'https://abcnews.go.com/';
const DAILY = [{ from: '01-01', to: '12-31', times: [{ start: '07:00', stop: '09:00' }] }];
const WEATHER = { name: 'Weather', websites: [{ url: WEATHER_URL, refreshMinutes: 5 }, { url: ABC, refreshMinutes: 1 }], schedule: DAILY };
const MORNING = { name: 'Morning', uploads_after: 0, websites: WEATHER.websites, schedule: DAILY };

test('the website saves a website playlist', async () => {
  const s = site({}, { filters: [], github: [] });
  const r = await save(s, [WEATHER, MORNING]);
  assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.deepEqual(JSON.parse(s.files[FILTERS]).filters, [WEATHER, MORNING]);
  // As it is given, with nothing in it: saved without that.
  const fromEditor = Object.assign({ items: [], folders: [] }, WEATHER);
  assert.equal((await save(s, [fromEditor, MORNING])).status, 200);
  assert.deepEqual(JSON.parse(s.files[FILTERS]).filters, [WEATHER, MORNING]);
  // An old single website is saved as a list of one.
  const old = { name: 'CNN', website: { url: ABC }, schedule: [] };
  assert.equal((await save(s, [old])).status, 200);
  assert.deepEqual(JSON.parse(s.files[FILTERS]).filters, [{ name: 'CNN', websites: [{ url: ABC, refreshMinutes: 1 }], schedule: [] }]);
  assert.equal((await save(s, [WEATHER, MORNING])).status, 200);
  const bad = Object.assign({}, WEATHER, { websites: [{ url: 'example.com', refreshMinutes: 5 }] });
  const refused = await save(s, [bad]);
  assert.equal(refused.status, 400);
  assert.equal(refused.json.error, 'Weather: a website address starts with http:// or https://, not "example.com".');
  assert.deepEqual(JSON.parse(s.files[FILTERS]).filters, [WEATHER, MORNING], 'nothing changed');
});

const SIGN_SITE = { url: 'https://example.com/sign', refreshMinutes: 5, hideAddressCode: true };
const NEWS_SITE = { url: 'https://example.com/news', refreshMinutes: 1 };
const CAFE = { name: 'Cafe', websites: [SIGN_SITE, NEWS_SITE], schedule: [] };

test("a website's hide setting is true or left out", async () => {
  const s = site({}, { filters: [], github: [] });
  const r = await save(s, [{ name: 'Cafe', websites: [{ url: 'https://example.com/sign', hideAddressCode: 'yes' }], schedule: [] }]);
  assert.equal(r.status, 400);
  assert.equal(r.json.error, 'Cafe: a website\'s "hideAddressCode" is true or left out.');
});

test("the website saves a website's time", async () => {
  const s = site({}, { filters: [] });
  const sites = [{ url: WEATHER_URL, refreshMinutes: 5, showSeconds: 90 }, { url: ABC, refreshMinutes: 1 }];
  const r = await save(s, [Object.assign({}, WEATHER, { websites: sites })]);
  assert.equal(r.status, 200, r.body);
  assert.deepEqual(savedOn(s)[0].websites, sites);
  const given = (await s.call('GET', '/api/filters')).json;
  assert.deepEqual(given.filters[0].websites, sites);
  // Another time is another version, so an old copy can't undo it.
  const other = await save(s, [Object.assign({}, WEATHER, { websites: [Object.assign({}, sites[0], { showSeconds: 30 }), sites[1]] })]);
  assert.notEqual(other.json.version, given.version);
});

test("the website saves that a page shows its whole video", async () => {
  const s = site({}, { filters: [] });
  const sites = [{ url: WEATHER_URL, refreshMinutes: 5, wholeVideo: true }, { url: ABC, refreshMinutes: 1 }];
  const r = await save(s, [Object.assign({}, WEATHER, { websites: sites })]);
  assert.equal(r.status, 200, r.body);
  assert.deepEqual(savedOn(s)[0].websites, sites);
  const given = (await s.call('GET', '/api/filters')).json;
  assert.deepEqual(given.filters[0].websites, sites);
  const other = await save(s, [Object.assign({}, WEATHER, { websites: [{ url: WEATHER_URL, refreshMinutes: 5 }, sites[1]] })]);
  assert.notEqual(other.json.version, given.version);
});

test("a GitHub playlist edited to show only websites stays the box's edit", async () => {
  const s = site({}, { filters: [], github: JSON.parse(STARTING).filters });
  const theirs = JSON.parse(STARTING).filters.find((f) => f.name === 'Christmas');
  const edit = { name: 'Christmas', websites: [{ url: WEATHER_URL, refreshMinutes: 1 }], schedule: theirs.schedule, github: 'Christmas', edited: true, folders: [] };
  const r = await save(s, [edit]);
  assert.equal(r.status, 200, r.body);
  assert.deepEqual(JSON.parse(s.files[FILTERS]).filters[0],
    { name: 'Christmas', websites: [{ url: WEATHER_URL, refreshMinutes: 1 }], schedule: theirs.schedule, github: 'Christmas' });
  const listed = (await s.call('GET', '/api/filters')).json.filters.find((f) => f.name === 'Christmas');
  assert.deepEqual(listed.websites, [{ url: WEATHER_URL, refreshMinutes: 1 }], 'read as the box\'s edit, not GitHub\'s');
  assert.deepEqual([listed.items, listed.folders], [[], []]);
  // Saved again as the page does, from what it was given: still the box's edit.
  const all = (await s.call('GET', '/api/filters')).json.filters;
  assert.equal((await save(s, all)).status, 200);
  assert.deepEqual(JSON.parse(s.files[FILTERS]).filters.find((f) => f.name === 'Christmas'),
    { name: 'Christmas', websites: [{ url: WEATHER_URL, refreshMinutes: 1 }], schedule: theirs.schedule, github: 'Christmas' });
});

test('the website plays a playlist with websites together with other picks', async () => {
  const s = site({ photos: ['00001-a.jpg'] }, { filters: [WEATHER], github: JSON.parse(STARTING).filters });
  const r = await s.call('POST', '/api/show', { items: ['photos/00001-a.jpg'], filters: ['Weather'] });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.deepEqual([s.override().filters, s.override().items], [['Weather'], ['photos/00001-a.jpg']]);
});

test('the website saves a website that hides the address code', async () => {
  const s = site({}, { filters: [], github: [] });
  assert.equal((await save(s, [CAFE])).status, 200);
  assert.deepEqual(savedOn(s)[0].websites, CAFE.websites, 'on the first only');
  assert.deepEqual(CAFE.websites.map((w) => w.hideAddressCode), [true, undefined]);
});

// ---- Pages hosted on the box ----

const { createPages } = require('../pages.js');
const { startWebsite } = require('../website.js');
// Pages in a fresh folder, on a box named tvbox at `address`.
function hostedPages(address = '10.0.0.25') {
  const root = require('fs').mkdtempSync(require('path').join(require('os').tmpdir(), 'tvbox-site-pages-'));
  const logs = [];
  const pages = createPages({ root, config, hostname: 'tvbox', readAddress: () => address, freeBytes: () => 20 * 1024 ** 3, now: () => new Date(2026, 11, 22, 11, 1, 17), log: (m) => logs.push(m), changed: () => {} });
  return { root, logs, pages };
}
function pageSite(address) {
  const h = hostedPages(address);
  const logs = h.logs;
  const s = site({}, { pages: h.pages, log: (m) => logs.push(m), address, filters: [], github: [] });
  return Object.assign(s, h);
}
const pagesFs = require('fs');
const pagesPath = require('path');

test('making a page gives its addresses', async () => {
  const s = pageSite('10.0.0.25');
  const r = await s.call('POST', '/api/pages', { name: 'cafe' });
  assert.equal(r.status, 201, JSON.stringify(r.json));
  assert.deepEqual(r.json, { name: 'cafe', address: 'http://tvbox.local:8090/cafe/', ipAddress: 'http://10.0.0.25:8090/cafe/', filter: 'Cafe' });
  assert.deepEqual(pagesFs.readdirSync(s.root), ['cafe']);
  assert.deepEqual(pagesFs.readdirSync(pagesPath.join(s.root, 'cafe')), []);
  assert.ok(s.logs.includes('Pages: made cafe'), s.logs.join('\n'));
});

const pageFilter = (name, page, more = {}) => ({ name, websites: [{ url: 'http://tvbox.local:8090/' + page + '/', refreshMinutes: 60, wholeVideo: true }], schedule: [{ from: '01-01', to: '12-31' }], off: true, ...more });
const madePage = async (s, name, more = {}) => (await s.call('POST', '/api/pages', { name, ...more })).json;

test('making a page makes its playlist, turned off', async () => {
  const s = pageSite('10.0.0.25');
  const xmas = JSON.parse(STARTING).filters.filter((f) => f.name === 'Christmas');
  s.files[FILTERS] = JSON.stringify({ filters: [ownFilter('Late')] });
  s.files[GITHUB] = JSON.stringify({ filters: xmas });
  await madePage(s, 'mochi-cafe');
  assert.deepEqual(savedOn(s), [pageFilter('Mochi Cafe', 'mochi-cafe'), ownFilter('Late')]);
  assert.deepEqual((await s.call('GET', '/api/filters')).json.filters.map((f) => [f.name, f.off]), [['Mochi Cafe', true], ['Late', undefined], ['Christmas', undefined]]);
  assert.ok(s.logs.includes('Pages: made the playlist Mochi Cafe for mochi-cafe, off.'), s.logs.join('\n'));
});

test("a new page's playlist turned on plays all day", async () => {
  const s = pageSite('10.0.0.25');
  s.files[GITHUB] = STARTING;
  await madePage(s, 'mochi-cafe');
  const on = (year, month, day, hour) => {
    const logic = require('../logic.js').createScheduler({ config, videoRoot: ROOT, now: () => SIX_PM, readText: (p) => (p in s.files ? s.files[p] : null), listFolder: () => null, log: () => {} });
    const f = logic.scheduledFilter(logic.readFilters(), new Date(year, month - 1, day, hour));
    return f && f.name;
  };
  assert.deepEqual([on(2028, 2, 29, 3), on(2026, 12, 25, 20)], [null, 'Christmas']);
  await s.call('POST', '/api/github-filters', { name: 'Mochi Cafe', on: true });
  assert.deepEqual([on(2028, 2, 29, 3), on(2026, 12, 25, 20)], ['Mochi Cafe', 'Mochi Cafe']);
});

test("a page made to hide the box's QR code", async () => {
  const s = pageSite('10.0.0.25');
  const before = s.files[FILTERS];
  assert.equal((await s.call('POST', '/api/pages', { name: 'cafe', hideAddressCode: 'yes' })).status, 400);
  assert.deepEqual([pagesFs.existsSync(pagesPath.join(s.root, 'cafe')), s.files[FILTERS]], [false, before]);
  await madePage(s, 'cafe', { hideAddressCode: true });
  assert.equal(savedOn(s)[0].websites[0].hideAddressCode, true);
});

test("a page's playlist takes a name that is free", async () => {
  const s = pageSite('10.0.0.25');
  s.files[FILTERS] = JSON.stringify({ filters: [ownFilter('Cafe')] });
  s.files[GITHUB] = STARTING;
  const long = 'abcdefghi-abcdefghi-abcdefghi-abcdefghij';
  assert.equal(long.length, 40);
  const made = [];
  for (const name of ['cafe', 'christmas', 'black', long, 'cafe-', '4-kids']) made.push((await madePage(s, name)).filter);
  assert.deepEqual(made, ['Cafe page', 'Christmas page', 'Black page', 'Abcdefghi Abcdefghi Abcdefghi', 'Cafe page 2', '4 Kids']);
  const { filters, version } = (await s.call('GET', '/api/filters')).json;
  assert.equal((await s.call('POST', '/api/filters', { filters, version })).status, 200, 'all are usable');
});

test('a page made again keeps the playlist it had', async () => {
  const s = pageSite('10.0.0.25');
  await madePage(s, 'cafe');
  const { filters, version } = (await s.call('GET', '/api/filters')).json;
  Object.assign(filters[0], { name: 'Coffee', schedule: allYear });
  assert.equal((await s.call('POST', '/api/filters', { filters, version })).status, 200);
  await s.call('POST', '/api/pages/remove', { name: 'cafe' });
  const before = s.files[FILTERS];
  assert.equal((await madePage(s, 'cafe')).filter, 'Coffee');
  assert.equal(s.files[FILTERS], before);
  // By the box's number too, but not another page or another computer's.
  for (const [url, name] of [['http://10.0.0.25:8090/bar/', 'Site'], ['http://10.0.0.9:8090/bar/', 'Bar'], ['http://10.0.0.25:8090/bar2/', 'Bar']]) {
    s.files[FILTERS] = JSON.stringify({ filters: [{ name: 'Site', websites: [{ url }], schedule: [] }] });
    assert.equal((await madePage(s, 'bar')).filter, name, url);
    await s.call('POST', '/api/pages/remove', { name: 'bar' });
  }
});

test("a page is made while the playlists can't be read", async () => {
  for (const text of ['not json', '{"filters": 3}']) {
    const s = pageSite('10.0.0.25');
    s.files[FILTERS] = text;
    const r = await s.call('POST', '/api/pages', { name: 'cafe' });
    assert.deepEqual([r.status, r.json.filter, s.files[FILTERS]], [201, undefined, text]);
    assert.ok(s.logs.some((l) => l.startsWith("WARNING: Pages: couldn't make a playlist for cafe: ")), s.logs.join('\n'));
  }
});

test("a playlist the box can't use doesn't stop a page's playlist", async () => {
  const s = pageSite('10.0.0.25');
  const bad = ownFilter('Bad', { schedule: [{ from: '01-01', to: '12-31', times: [{ start: '5pm', stop: '23:00' }] }] });
  s.files[FILTERS] = JSON.stringify({ filters: [bad, ownFilter('Late')] });
  await madePage(s, 'cafe');
  assert.deepEqual(savedOn(s), [pageFilter('Cafe', 'cafe'), bad, ownFilter('Late')]);
});

test('a page name already in use is refused', async () => {
  const s = pageSite();
  await s.call('POST', '/api/pages', { name: 'cafe' });
  pagesFs.writeFileSync(pagesPath.join(s.root, 'cafe', 'index.html'), 'the sign');
  const r = await s.call('POST', '/api/pages', { name: 'cafe' });
  assert.equal(r.status, 409);
  assert.deepEqual(r.json, { error: "There's already a page called cafe." });
  assert.equal(pagesFs.readFileSync(pagesPath.join(s.root, 'cafe', 'index.html'), 'utf8'), 'the sign');
});

test('a bad page name is refused', async () => {
  const s = pageSite();
  const r = await s.call('POST', '/api/pages', { name: 'Cafe Sign!' });
  assert.equal(r.status, 400);
  assert.deepEqual(r.json, { error: 'A page name is 1 to 40 lowercase letters, digits and dashes.' });
  assert.deepEqual(pagesFs.existsSync(s.root) ? pagesFs.readdirSync(s.root) : [], []);
});

test("the website lists the box's pages", async () => {
  const s = pageSite('10.0.0.25');
  await s.call('POST', '/api/pages', { name: 'cafe' });
  await s.call('POST', '/api/pages', { name: 'bakery' });
  pagesFs.writeFileSync(pagesPath.join(s.root, 'cafe', 'index.html'), 'x'.repeat(300));
  pagesFs.mkdirSync(pagesPath.join(s.root, 'cafe', 'photos'));
  pagesFs.writeFileSync(pagesPath.join(s.root, 'cafe', 'photos', 'beans.jpg'), 'y'.repeat(1000));
  const r = await s.call('GET', '/api/pages');
  assert.equal(r.status, 200);
  assert.deepEqual(r.json, [
    { name: 'bakery', address: 'http://tvbox.local:8090/bakery/', ipAddress: 'http://10.0.0.25:8090/bakery/', bytes: 0 },
    { name: 'cafe', address: 'http://tvbox.local:8090/cafe/', ipAddress: 'http://10.0.0.25:8090/cafe/', bytes: 1300 },
  ]);
});

test('the website removes a page', async () => {
  const s = pageSite();
  await s.call('POST', '/api/pages', { name: 'cafe' });
  pagesFs.writeFileSync(pagesPath.join(s.root, 'cafe', 'index.html'), 'x');
  const r = await s.call('POST', '/api/pages/remove', { name: 'cafe' });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.ok(!pagesFs.existsSync(pagesPath.join(s.root, 'cafe')));
  assert.ok(s.logs.includes('Pages: removed cafe'), s.logs.join('\n'));
  const put = s.pages.route('PUT', '/cafe/index.html', { host: 'tvbox.local:8090', 'content-length': '1' });
  assert.equal(put.response && put.response.status, 404);
  assert.deepEqual(JSON.parse(put.response.body), { error: 'Not found.' });
  assert.deepEqual((await s.call('GET', '/api/pages')).json, []);
});

test('a removal that names no page is refused', async () => {
  const s = pageSite();
  await s.call('POST', '/api/pages', { name: 'cafe' });
  for (const route of ['/api/pages/remove', '/api/pages/restore']) {
    for (const body of [{}, null, { name: 5, version: 5 }]) {
      const r = await s.call('POST', route, body);
      assert.equal(r.status, 400, route + JSON.stringify(body));
      assert.deepEqual(r.json, { error: 'Bad request.' });
    }
  }
  assert.equal((await s.call('POST', '/api/pages/restore', { name: 'cafe' })).status, 400);
  assert.equal((await s.call('GET', '/api/pages/versions')).status, 400);
  assert.equal((await s.call('POST', '/api/pages/remove', { name: 'harbor' })).status, 404);
  assert.equal((await s.call('GET', '/api/pages')).json.length, 1);
});

test('the website lists versions, puts one back and lists removed pages', async () => {
  const s = pageSite();
  await s.call('POST', '/api/pages', { name: 'cafe' });
  pagesFs.writeFileSync(pagesPath.join(s.root, 'cafe', 'index.html'), 'the sign');
  await s.call('POST', '/api/pages/remove', { name: 'cafe' });
  const version = '2026-12-22-11-01-17';
  assert.deepEqual((await s.call('GET', '/api/pages/removed')).json, [{ name: 'cafe', version }]);
  assert.deepEqual((await s.call('GET', '/api/pages/versions?name=cafe')).json, [{ version, bytes: 8 }]);
  assert.equal((await s.call('POST', '/api/pages/restore', { name: 'cafe', version })).status, 200);
  assert.deepEqual((await s.call('GET', '/api/pages/removed')).json, []);
  assert.equal((await s.call('GET', '/api/pages')).json[0].name, 'cafe');
});

test("the box's website can't be framed", async () => {
  assert.equal(((await site().call('GET', '/')).headers || {})['X-Frame-Options'], 'DENY');
});

const REFUSED = { error: "Pages on the box can't change the box." };

test("a hosted page's request to the box is refused", async () => {
  const s = site({}, { filters: [], github: [] });
  const before = s.files[FILTERS];
  const { version } = (await s.call('GET', '/api/filters')).json;
  for (const origin of ['http://tvbox.local:8090', 'http://10.0.0.25:8090', 'null']) {
    const r = await s.call('POST', '/api/filters', { filters: [late], version }, { origin });
    assert.equal(r.status, 403, origin);
    assert.deepEqual(r.json, REFUSED, origin);
  }
  assert.equal(s.files[FILTERS], before, 'the playlists are unchanged');
});

test("the box's own page and curl still change the box", async () => {
  const s = site();
  for (const headers of [{ origin: 'http://tvbox.local' }, {}]) {
    const r = await s.call('POST', '/api/schedule', undefined, headers);
    assert.equal(r.status, 200, JSON.stringify(headers) + ' ' + r.body);
  }
  await withServer(async ({ ask }) => {
    for (const headers of [{ Host: 'tvbox.local', Origin: 'http://tvbox.local' }, { Host: 'tvbox.local' }]) {
      assert.equal((await ask('POST', '/api/schedule', headers)).status, 200, JSON.stringify(headers));
    }
  });
  const page = await s.call('POST', '/api/schedule', undefined, { origin: 'http://tvbox.local:8090' });
  assert.equal(page.status, 403, 'where a hosted page is refused');
});

// The real website and pages server in a fresh folder, listening. ask(method,
// path, headers, body) sends the website a request with any headers, Host too.
async function withServer(use, prepare = () => {}, freeBytes) {
  const logs = [];
  const changed = [];
  const home = pagesFs.mkdtempSync(pagesPath.join(require('os').tmpdir(), 'tvbox-upload-'));
  const root = pagesPath.join(home, 'video-scheduler');
  pagesFs.mkdirSync(pagesPath.join(root, 'photos'), { recursive: true });
  prepare(root);
  const local = JSON.parse(JSON.stringify(config));
  local.box.pagesPort = 0;
  if (!freeBytes) local.uploads.keepFreeBytes = local.pages.keepFreeBytes = 0; // however full this computer is
  const server = startWebsite(Object.assign({
    config: local, videoRoot: root, now: () => SIX_PM, log: (l) => logs.push(l),
    readText: (p) => { try { return pagesFs.readFileSync(p, 'utf8'); } catch (e) { return null; } },
    writeText: (p, t) => pagesFs.writeFileSync(p, t), removeFile: (p) => pagesFs.rmSync(p, { force: true }),
    listFolder: (p) => { try { return pagesFs.readdirSync(p); } catch (e) { return null; } },
    readTail: () => null, readAddress: () => '10.0.0.25', hostname: 'tvbox',
    pagesRoot: pagesPath.join(root, 'pages'),
    pageChanged: (name) => changed.push(name),
  }, freeBytes && { freeBytes }), 0);
  const ready = (x) => new Promise((r) => (x.listening ? r() : x.once('listening', r)));
  const ask = (method, path, headers = {}, body = '') => new Promise((done, failed) => {
    const q = require('http').request({ port: server.address().port, host: '127.0.0.1', method, path, headers: Object.assign({ 'Content-Length': Buffer.byteLength(body) }, headers) }, (res) => {
      let text = '';
      res.on('data', (c) => { text += c; });
      res.on('end', () => done({ status: res.statusCode, json: /json/.test(res.headers['content-type']) ? JSON.parse(text) : null }));
    });
    q.on('error', failed);
    q.end(body);
  });
  try {
    await ready(server);
    await ready(server.pagesServer);
    await use({ server, root, logs, changed, ask });
  } finally {
    server.close();
    server.pagesServer.close();
    pagesFs.rmSync(home, { recursive: true, force: true });
  }
}
const OWN_ADDRESS = { error: 'Open the box by its own address to change it.' };

test("another site can't change the box", async () => {
  await withServer(async ({ root, ask }) => {
    const from = { Host: '10.0.0.25', Origin: 'http://example.com' };
    const before = pagesFs.readdirSync(root);
    for (const [path, body] of [['/api/show', '{"show":"black","until":"cancelled"}'], ['/api/uploads?name=a.jpg', 'JPEG']]) {
      const r = await ask('POST', path, from, body);
      assert.equal(r.status, 403, path);
      assert.deepEqual(r.json, OWN_ADDRESS, path);
    }
    assert.deepEqual(pagesFs.readdirSync(root), before, 'nothing different is shown');
    assert.deepEqual(pagesFs.readdirSync(pagesPath.join(root, 'photos')), []);
    assert.equal((await ask('GET', '/api/status', from)).status, 200, 'looking is as before');
  });
});

test("a site made to look like the box can't change it", async () => {
  await withServer(async ({ root, ask }) => {
    const r = await ask('POST', '/api/pages/remove', { Host: 'evil.example.com', Origin: 'http://evil.example.com' }, '{"name":"cafe"}');
    assert.equal(r.status, 403);
    assert.deepEqual(r.json, OWN_ADDRESS);
    assert.ok(pagesFs.existsSync(pagesPath.join(root, 'pages/cafe')));
  }, (root) => pagesFs.mkdirSync(pagesPath.join(root, 'pages/cafe'), { recursive: true }));
});

test('the box is changed by any of its own addresses', async () => {
  await withServer(async ({ ask }) => {
    for (const host of ['tvbox.local', '10.0.0.25', 'tvbox', 'tvbox.lan', 'localhost']) {
      assert.equal((await ask('POST', '/api/schedule', { Host: host, Origin: 'http://' + host })).status, 200, host);
    }
    assert.equal((await ask('POST', '/api/schedule', { Host: '10.0.0.25' })).status, 200, 'an agent');
  });
});

// A page removed long ago, by the versions it left.
function longGone(pages) {
  const old = pagesPath.join(pages, '.versions/bakery');
  pagesFs.mkdirSync(pagesPath.join(old, '2026-01-01-09-00-00'), { recursive: true });
  pagesFs.writeFileSync(pagesPath.join(old, '2026-01-01-09-00-00/a.txt'), 'x');
  pagesFs.utimesSync(old, new Date(2026, 0, 1), new Date(2026, 0, 1));
}

test("an updated box forgets its pages' keys", async () => {
  const real = setInterval;
  const daily = []; // what the box does once a day, run by hand
  global.setInterval = (fn, ms, ...rest) => { if (ms >= 3600 * 1000) daily.push({ fn, ms }); return real(fn, ms, ...rest); };
  try { await withServer(async ({ server, root, changed }) => {
    const pages = pagesPath.join(root, 'pages');
    assert.deepEqual(pagesFs.readdirSync(pages), ['.versions', 'cafe']);
    assert.deepEqual(pagesFs.readdirSync(pagesPath.join(pages, '.versions')), [], 'the long gone page too');
    assert.equal(pagesFs.readFileSync(pagesPath.join(pages, 'cafe/index.html'), 'utf8'), 'the sign');
    const r = await fetch('http://127.0.0.1:' + server.pagesServer.address().port + '/cafe/a.txt', { method: 'PUT', body: 'x' });
    assert.equal(r.status, 200);
    assert.deepEqual(changed, ['cafe'], 'and the player hears of it');
    assert.deepEqual(pagesFs.readdirSync(pagesPath.join(pages, '.versions/cafe')), ['2026-10-20-18-00-00'], "kept by the box's clock");
    longGone(pages);
    assert.ok(daily.length && daily.every((d) => d.ms === 24 * 3600 * 1000));
    for (const d of daily) d.fn();
    assert.deepEqual(pagesFs.readdirSync(pagesPath.join(pages, '.versions')), ['cafe'], 'and each day after');
  }, (root) => {
    const pages = pagesPath.join(root, 'pages');
    pagesFs.mkdirSync(pagesPath.join(pages, 'cafe'), { recursive: true });
    pagesFs.writeFileSync(pagesPath.join(pages, 'cafe/index.html'), 'the sign');
    pagesFs.writeFileSync(pagesPath.join(pages, '.keys.json'), '{"cafe":"abc"}');
    longGone(pages);
  }); } finally { global.setInterval = real; }
});

// A 4 MB upload, with room for it only if a page's 5 MB version goes: asked about, and then sent.
async function uploadIntoVersion(send) {
  const held = (root) => (pagesFs.existsSync(pagesPath.join(root, 'pages/.versions/cafe/2026-01-01-09-00-00')) ? 5 * 1024 ** 2 : 0);
  let at;
  await withServer(async ({ root, ask }) => {
    const asked = await ask('POST', '/api/uploads/check', {}, JSON.stringify({ files: [{ name: 'a.jpg', bytes: 4 * 1024 ** 2 }] }));
    assert.deepEqual(asked.json, { message: 'Ready to add 1 file.' });
    assert.ok(held(root), 'the version is still there');
    if (!send) return;
    assert.equal((await ask('POST', '/api/uploads?name=a.jpg', {}, 'x'.repeat(4 * 1024 ** 2))).status, 200);
    assert.equal(held(root), 0, 'the version went');
  }, (root) => {
    at = root;
    pagesFs.mkdirSync(pagesPath.join(root, 'pages/cafe'), { recursive: true });
    pagesFs.mkdirSync(pagesPath.join(root, 'pages/.versions/cafe/2026-01-01-09-00-00'), { recursive: true });
    pagesFs.writeFileSync(pagesPath.join(root, 'pages/.versions/cafe/2026-01-01-09-00-00/a.jpg'), 'x'.repeat(5 * 1024 ** 2));
  }, () => 2 * 1024 ** 3 + 6 * 1024 ** 2 - held(at));
}
test('asking whether uploads fit removes nothing', () => uploadIntoVersion(false));
test('an earlier version makes way for an upload', () => uploadIntoVersion(true));

test("a hosted page's upload is refused", async () => {
  await withServer(async ({ server, root, logs }) => {
    const r = await fetch('http://127.0.0.1:' + server.address().port + '/api/uploads?name=a.jpg', {
      method: 'POST', headers: { Origin: 'http://10.0.0.25:8090', 'Content-Type': 'text/plain' }, body: 'JPEG',
    });
    assert.equal(r.status, 403);
    assert.deepEqual(await r.json(), REFUSED);
    assert.deepEqual(pagesFs.readdirSync(pagesPath.join(root, 'photos')), []);
  });
});

test('the pages server saves, serves and removes, and says when the card is full', async () => {
  await withServer(async ({ server, root, logs }) => {
    // The pages server itself, over HTTP.
    const at = 'http://127.0.0.1:' + server.address().port;
    await fetch(at + '/api/pages', { method: 'POST', body: '{"name":"cafe"}' });
    const file = 'http://127.0.0.1:' + server.pagesServer.address().port + '/cafe/a.txt';
    assert.equal((await fetch(file, { method: 'PUT', body: 'hello', headers: { Origin: 'http://example.com' } })).status, 403);
    assert.equal((await fetch(file, { method: 'PUT', body: 'hello' })).status, 200);
    const got = await fetch(file);
    assert.deepEqual([got.status, got.headers.get('content-type'), await got.text()], [200, 'text/plain; charset=utf-8', 'hello']);
    assert.equal((await fetch(file, { method: 'DELETE' })).status, 200);
    assert.equal((await fetch(file)).status, 404);
    // A full card: the box's fault, logged, and the sender is still told.
    const real = pagesFs.createWriteStream;
    // Linux's /dev/full fails every write as a full card does.
    pagesFs.createWriteStream = () => real('/dev/full', { flags: 'w' });
    let full;
    try {
      full = await fetch(file, { method: 'PUT', body: 'x'.repeat(2 * 1024 * 1024) });
    } finally { pagesFs.createWriteStream = real; }
    assert.equal(full.status, 500);
    assert.deepEqual(await full.json(), { error: "The box couldn't save a.txt." });
    assert.ok(logs.some((l) => l.startsWith("ERROR: Pages: couldn't save a.txt: ENOSPC")), logs.join('\n'));
    assert.deepEqual(pagesFs.readdirSync(pagesPath.join(root, 'pages', 'cafe')), [], 'nothing left');
  });
});

(async () => {
  for (const [name, fn] of tests) {
    try { await fn(); passed++; } catch (e) { console.error('FAIL: ' + name + '\n  ' + e.message); process.exitCode = 1; }
  }
  console.log(passed + ' passed' + (process.exitCode ? ', some FAILED' : ''));
})();
