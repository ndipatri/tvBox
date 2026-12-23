// Tests for the box's website (scheduler/website.js), run with Node:
//   node scheduler/tests/website.test.js
// The handler is called directly, with fake files and a fixed time.
'use strict';
const assert = require('assert');
const config = require('../config.js');
const { createWebsite } = require('../website.js');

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
    writeText: (p, text) => { files[p] = text; },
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
    log: extra.log,
    filtersChanged: extra.filtersChanged,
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
  return { files, call, override, sync };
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
  assert.ok((await s.call('GET', '/advanced')).body.includes("r.status || 'The box has not started yet.'"));
});

// ---- Shows tags for a while ----

// A box with something for each tag and starting filter.
const FULL = { halloween: ['fuzzy.mp4'], 'halloween/grownup': ['jump.mp4'], thanksgiving: ['dusk.mp4'], photos: ['00001-a.jpg'] };
const fullSite = (extra) => site(FULL, Object.assign({ tags: { 'photos/00001-a.jpg': ['favorites'] } }, extra));

test('the website shows tags until the schedule changes', async () => {
  const s = fullSite();
  const r = await show(s, { tags: ['halloween-grownup'], until: 'schedule' });
  assert.equal(r.status, 200, r.body);
  assert.deepEqual(s.override(), { tags: ['halloween-grownup'], filters: [], setAt: +SIX_PM, expires: null, untilCleared: false });
  assert.equal(r.json.message, 'Showing #halloween-grownup until the schedule next changes.');
});

test('the website shows tags for a number of minutes', async () => {
  const s = fullSite();
  const r = await show(s, { tags: ['favorites'], until: 30 });
  assert.equal(r.status, 200, r.body);
  assert.deepEqual(s.override().tags, ['favorites']);
  assert.equal(s.override().expires, +SIX_PM + 30 * 60 * 1000);
  assert.equal(r.json.message, 'Showing #favorites until 6:30 PM, then back to the schedule.');
});

test('the website shows several tags until switched back', async () => {
  const s = fullSite();
  const r = await show(s, { tags: ['halloween', 'thanksgiving'], until: 'cleared' });
  assert.equal(r.status, 200, r.body);
  assert.deepEqual(s.override().tags, ['halloween', 'thanksgiving']);
  assert.equal(s.override().untilCleared, true);
  assert.equal(r.json.message, 'Showing #halloween + #thanksgiving until you choose Back to schedule.');
});

test('the website shows a tag and a filter together', async () => {
  const s = fullSite();
  const r = await show(s, { tags: ['favorites', 'favorites'], filters: ['Halloween kid', 'Halloween kid'], until: 'cleared' });
  assert.equal(r.status, 200, r.body);
  assert.deepEqual([s.override().tags, s.override().filters, s.override().untilCleared], [['favorites'], ['Halloween kid'], true]);
  assert.equal(r.json.message, 'Showing #favorites + Halloween kid until you choose Back to schedule.');
});

test('the website turns the screen black', async () => {
  const s = fullSite();
  const r = await show(s, { target: 'black', until: 'schedule' });
  assert.equal(s.override().tags, null);
  assert.equal(r.json.message, 'Showing black until the schedule next changes.');
});

// ---- Back to the schedule ----

test('the website goes back to the schedule', async () => {
  const s = fullSite();
  s.files[OVERRIDE] = JSON.stringify({ tags: ['favorites'], filters: [], setAt: +SIX_PM, expires: null, untilCleared: true });
  const r = await s.call('POST', '/api/schedule');
  assert.equal(s.override(), null);
  assert.equal(r.json.message, 'Override cancelled. Following the schedule.');
});

// ---- Refuses bad choices of tags ----

test('the website refuses a tag no item has', async () => {
  const s = fullSite();
  for (const tags of [['halloween', 'easter'], ['../x']]) {
    const r = await show(s, { tags });
    assert.equal(r.status, 400, r.body);
    const bad = tags[tags.length - 1];
    assert.ok(r.json.error.startsWith('No tag called') && r.json.error.includes(bad), r.json.error);
  }
  assert.equal(s.override(), null);
});

test("the website refuses a filter it doesn't have", async () => {
  const s = fullSite();
  const r = await show(s, { filters: ['Easter'] });
  assert.equal(r.status, 400, r.body);
  assert.equal(r.json.error, 'No filter called Easter on the box.');
  assert.equal(s.override(), null);
});

test('the website refuses to show no tags', async () => {
  const s = fullSite();
  const r = await show(s, { tags: [], filters: [] });
  assert.equal(r.status, 400, r.body);
  assert.equal(r.json.error, 'Pick one or more tags or filters to play.');
  assert.equal(s.override(), null);
});

test("the website refuses minutes that aren't a whole number above zero", async () => {
  const s = fullSite();
  for (const until of [0, -5, 2.5, 'soon']) {
    const r = await show(s, { tags: ['halloween'], until });
    assert.equal(r.status, 400, String(until));
    assert.ok(r.json.error.startsWith('Not a number of minutes'), r.json.error);
  }
  assert.equal(s.override(), null);
});

// ---- Offers the tags under Play ----

test('the website lists the tags as choices', async () => {
  const s = site({ halloween: ['fuzzy.mp4'], 'halloween/grownup': ['jump.mp4'], thanksgiving: ['dusk.mp4'], christmas: ['tree.mp4'], photos: ['00001-a.jpg'] },
    { tags: { 'photos/00001-a.jpg': ['favorites'] }, github: JSON.parse(STARTING).filters });
  const r = await s.call('GET', '/api/choices');
  assert.deepEqual(r.json.tags, ['favorites', 'upload']);
  assert.deepEqual(r.json.filters, ['Halloween kid', 'Halloween grownup', 'Thanksgiving', 'Christmas']);
});

test('the page offers each tag under Play, to pick several and play', async () => {
  const page = (await site().call('GET', '/advanced')).body;
  const load = page.slice(page.indexOf('async function load()'), page.indexOf('let filterNames') > 0 ? page.length : page.length);
  assert.ok(/for \(const tag of c\.tags\)[\s\S]*?pickButton\(tagLabel\(tag\), '#' \+ tag\)/.test(load), 'a button per tag, labelled as words');
  assert.ok(/for \(const name of c\.filters\)[\s\S]*?pickButton\(name, name\)/.test(load), 'a button per filter');
  assert.ok(page.includes('id="tagpicks"') && page.includes('id="filterpicks"'), 'tags and filters in rows of their own');
  assert.ok(page.includes('id="play-picked"') && page.includes(">Play<"), 'a Play button');
  assert.ok(page.includes("$('play-picked').disabled = !picked.size"), 'Play is off while nothing is selected');
  assert.ok(/'\/api\/show', \{ tags[\s\S]*?filters[\s\S]*?until: \$\('until'\)\.value \}/.test(page), 'Play shows what is picked for the chosen duration');
  assertScriptCompiles(page);
});

test('the page labels tags as words', async () => {
  const tagLabel = await pageFunction('tagLabel');
  assert.deepEqual(['halloween-grownup', 'favorites', 'upload'].map(tagLabel), ['Halloween grownup', 'Favorites', 'Uploads']);
});

// ---- The page highlights the playing tags ----

test('the page shows the status under Play and outlines what is playing', async () => {
  const page = (await site().call('GET', '/advanced')).body;
  const body = page.slice(page.indexOf('<main>'));
  const play = body.indexOf('<h2>Play</h2>');
  assert.ok(play !== -1 && body.indexOf('id="status"') > play && body.indexOf('id="status"') < body.indexOf('id="tagpicks"'),
    'the status line is in the Play section, before its buttons');
  assert.ok(!body.slice(0, play).includes('class="card"'), 'no separate status card above Play');
  assert.ok(page.includes('data-choice="black"'), 'Black can be outlined');
  assert.ok(/button\.current \{[^}]*outline/.test(page), 'the playing buttons are outlined');
  assert.ok(page.includes("setAttribute('aria-current', 'true')"), 'and marked as current');
  const refresh = page.slice(page.indexOf('async function refresh()'), page.indexOf('let filterNames'));
  assert.ok(refresh.includes('const playing = playingChoices(r.status, filterNames);') && refresh.includes('outline(playing);'), 'the outline follows the status');
  assertScriptCompiles(page);
});

// Pulls a function out of the page's DOM-free script block.
async function pageFunction(name) {
  const page = (await site().call('GET', '/advanced')).body;
  const code = page.split('<script>').map((p) => p.split('</script>')[0]).find((p) => p.includes('function ' + name));
  assert.ok(code, 'the page has ' + name);
  const context = {};
  require('vm').runInNewContext(code + '\nthis.' + name + ' = ' + name + ';', context);
  return context[name];
}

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

test('the page offers See the TV', async () => {
  const page = (await site().call('GET', '/advanced')).body;
  const tv = page.slice(page.indexOf('<h2>TV</h2>'), page.indexOf('<h2>Photos and videos</h2>'));
  assert.ok(tv.includes('<button id="seetv">See the TV</button>'), 'the button is under TV');
  assert.ok(tv.includes('<canvas id="tvpicture" hidden>'), 'a place for the picture');
  assert.ok(/\$\('seetv'\)\.onclick[\s\S]*?fetch\('\/api\/tv'[\s\S]*?uprightTurn\(r\.headers\.get\('X-Turned'\)\)[\s\S]*?g\.rotate/.test(page), 'it fetches the picture and draws it upright');
  const uprightTurn = await pageFunction('uprightTurn');
  assert.deepEqual([270, 0, 90, 180, '270', null].map(uprightTurn), [90, 0, 270, 180, 90, 0]);
});

test('the page works out which tags are playing from the status', async () => {
  const playingChoices = await pageFunction('playingChoices');
  const filters = ['Halloween kid', 'Thanksgiving'];
  const cases = [
    ['#halloween + #thanksgiving (override until cleared)', ['#halloween', '#thanksgiving']],
    ['#favorites + Halloween kid (override until 6:30 PM)', ['#favorites', 'Halloween kid']],
    ['Thanksgiving (scheduled until 11:00 PM)', ['Thanksgiving']],
    ['black (nothing scheduled)', ['black']],
    ['black (waiting for the clock to be set)', ['black']],
    [null, []],
  ];
  for (const [status, choices] of cases) assert.deepEqual(Array.from(playingChoices(status, filters)), choices, String(status));
});

test('the page starts the Play picks as what is playing', async () => {
  const startingPicks = await pageFunction('startingPicks');
  assert.deepEqual(Array.from(startingPicks(['#nick', 'Halloween grownup'])), ['#nick', 'Halloween grownup']);
  assert.deepEqual(Array.from(startingPicks(['black'])), [], 'black is never picked');
  assert.deepEqual(Array.from(startingPicks([])), []);
  const page = (await site().call('GET', '/advanced')).body;
  const refresh = page.slice(page.indexOf('async function refresh()'), page.indexOf('let filterNames'));
  assert.ok(refresh.includes('pickPlaying(playing)'), 'the picks follow the status');
  const pickPlaying = page.slice(page.indexOf('function pickPlaying('), page.indexOf('function pickButton('));
  assert.ok(pickPlaying.includes('if (touched) return;') && pickPlaying.includes('startingPicks(playing)'), 'until a choice is tapped');
  const pickButton = page.slice(page.indexOf('function pickButton('), page.indexOf('async function load()'));
  assert.ok(pickButton.includes('touched = true;'), 'tapping a choice stops the following');
  const play = page.slice(page.indexOf("$('play-picked').onclick"), page.indexOf('// ---- Adding and removing photos'));
  assert.ok(play.includes('touched = false'), 'after Play the picks follow the box again');
  assert.ok(/\$\('black'\)\.onclick = [^\n]*touched = false/.test(page), 'and after Black');
  assert.ok(/\$\('schedule'\)\.onclick = [^\n]*touched = false/.test(page), 'and after Back to schedule');
  assertScriptCompiles(page);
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
  assert.ok(logs.includes('Screen: landscape (from the website).'), logs.join('\n'));
  assert.equal((await s.call('GET', '/api/screen')).json.orientation, 'landscape');
});

test('the website refuses an unknown orientation', async () => {
  const s = site();
  const r = await s.call('POST', '/api/screen', { orientation: 'sideways' });
  assert.equal(r.status, 400);
  assert.ok(!((ROOT + '/screen.json') in s.files));
});

test('the page offers Portrait and Landscape', async () => {
  const page = (await site().call('GET', '/advanced')).body;
  const body = page.slice(page.indexOf('<main>'));
  const tv = body.indexOf('<h2>TV</h2>');
  assert.ok(tv !== -1, 'a TV section');
  const section = body.slice(tv, body.indexOf('<h2>', tv + 1));
  assert.ok(section.includes('data-tv="portrait"') && section.includes('data-tv="landscape"'), section);
  const refresh = page.slice(page.indexOf('async function refresh()'), page.indexOf('let filterNames'));
  assert.ok(refresh.includes("fetch('/api/screen')") && refresh.includes('markScreen('), 'the saved way is marked');
  assert.ok(page.includes("post('/api/screen'"), 'the buttons save it');
  assertScriptCompiles(page);
});

test('the website saves a flip for the way the TV faces', async () => {
  const logs = [];
  const s = site({}, { log: (m) => logs.push(m) });
  assert.deepEqual((await s.call('GET', '/api/flip')).json, { portrait: false, landscape: false });
  const r = await s.call('POST', '/api/flip', { orientation: 'portrait', flipped: true });
  assert.equal(r.status, 200, r.body);
  assert.equal(r.json.message, 'The picture is turned over for a portrait TV.');
  assert.ok(logs.includes('Picture: turned over for a portrait TV (from the website).'), logs.join('\n'));
  assert.deepEqual((await s.call('GET', '/api/flip')).json, { portrait: true, landscape: false });
  await s.call('POST', '/api/flip', { orientation: 'landscape', flipped: true });
  assert.deepEqual(JSON.parse(s.files[ROOT + '/flip.json']), { portrait: true, landscape: true }, 'portrait kept');
  const back = await s.call('POST', '/api/flip', { orientation: 'portrait', flipped: false });
  assert.equal(back.json.message, 'The picture is the usual way up for a portrait TV.');
  assert.ok(logs.includes('Picture: the usual way up for a portrait TV (from the website).'), logs.join('\n'));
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

test('the page offers Flip the picture', async () => {
  const page = (await site().call('GET', '/advanced')).body;
  const body = page.slice(page.indexOf('<main>'));
  const tv = body.indexOf('<h2>TV</h2>');
  const section = body.slice(tv, body.indexOf('<h2>', tv + 1));
  assert.ok(/<button id="flip"[^>]*>Flip the picture<\/button>/.test(section), section);
  assert.ok(section.includes('upside down'), 'says what it is for');
  const refresh = page.slice(page.indexOf('async function refresh()'), page.indexOf('let filterNames'));
  assert.ok(refresh.includes("fetch('/api/flip')"), 'the saved flip is marked');
  assert.ok(page.includes("post('/api/flip', { orientation: tvFacing, flipped })"), 'Flip saves it for the way the TV faces');
  assertScriptCompiles(page);
});

test('the website switches the tilt switch on and off', async () => {
  const logs = [];
  const s = site({}, { log: (m) => logs.push(m) });
  assert.deepEqual((await s.call('GET', '/api/tilt')).json, { on: false, closed: 'portrait' }, 'off as shipped');
  const r = await s.call('POST', '/api/tilt', { on: true });
  assert.equal(r.status, 200, r.body);
  assert.equal(r.json.message, 'The box follows the tilt switch on the TV.');
  assert.ok(logs.includes('Tilt switch: on, closed while portrait (from the website).'), logs.join('\n'));
  assert.deepEqual(JSON.parse(s.files[ROOT + '/tilt.json']), { on: true, closed: 'portrait' });
  await s.call('POST', '/api/tilt', { on: true, closed: 'landscape' });
  assert.deepEqual((await s.call('GET', '/api/tilt')).json, { on: true, closed: 'landscape' });
  const off = await s.call('POST', '/api/tilt', { on: false });
  assert.equal(off.json.message, "The box doesn't read a tilt switch. Tap Portrait or Landscape when you turn the TV.");
  assert.ok(logs.includes('Tilt switch: off (from the website).'), logs.join('\n'));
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
  assert.ok(logs.includes('roboPower: on, threshold 1000 (from the website).'), logs.join('\n'));
  const set = await s.call('POST', '/api/power', { threshold: 900 });
  assert.equal(set.json.message, 'The TV turns on while the device reads more than 900, and off 5 seconds after it stops.');
  assert.deepEqual(JSON.parse(s.files[POWER]), { on: true, threshold: 900 });
  const off = await s.call('POST', '/api/power', { on: false });
  assert.equal(off.json.message, 'The TV turns on and off with the shows again.');
  assert.ok(logs.includes('roboPower: off (from the website).'), logs.join('\n'));
  assert.deepEqual(JSON.parse(s.files[POWER]), { on: false, threshold: 900 }, 'the threshold is kept');
  // Set while off: kept for when it is switched on.
  const later = await s.call('POST', '/api/power', { threshold: 4095 });
  assert.equal(later.json.message, "Saved. It's used once you switch this on.");
  assert.ok(logs.includes('roboPower: off, threshold 4095 (from the website).'), logs.join('\n'));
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

test('the page offers roboPower', async () => {
  const page = (await site().call('GET', '/advanced')).body;
  const body = page.slice(page.indexOf('<main>'));
  const tv = body.indexOf('<h2>TV</h2>');
  const section = body.slice(tv, body.indexOf('<h2>', tv + 1));
  assert.ok(section.includes('<input id="power" type="checkbox"> Turn the TV on and off with a device plugged into roboPower'), section);
  assert.ok(/<input id="powerthreshold" type="number"[^>]*>\s*<button id="powerset">Set<\/button>/.test(section), section);
  assert.ok(section.includes('id="powersays"'), 'a line for the reading');
  const refresh = page.slice(page.indexOf('async function refresh()'), page.indexOf('let filterNames'));
  assert.ok(refresh.includes("fetch('/api/power')") && refresh.includes('markPower('), 'the saved setting and the reading are shown');
  // What markPower does with an answer, run with stand-ins for the elements.
  const els = { power: {}, powerthreshold: {}, powersays: {} };
  const code = page.slice(page.indexOf('let typingThreshold'), page.indexOf("$('power').onchange"));
  const mark = new Function('$', 'setText', code + '; return { markPower, type() { typingThreshold = true; } };')(
    (id) => els[id], (el, text) => { el.textContent = text; });
  mark.markPower({ on: true, threshold: 300, reading: { power: 1712, secondsAgo: 0 }, above: true });
  assert.equal(els.power.checked, true);
  assert.equal(els.powerthreshold.value, 300);
  assert.equal(els.powersays.textContent, 'roboPower reads 1712 now, above the threshold.');
  mark.type();
  mark.markPower({ on: true, threshold: 200, reading: { power: 15, secondsAgo: 0 }, above: false });
  assert.equal(els.powerthreshold.value, 300, 'a threshold being typed is left alone');
  assert.equal(els.powersays.textContent, 'roboPower reads 15 now, not above the threshold.');
  mark.markPower({ on: true, threshold: 200, reading: null, above: false });
  assert.equal(els.powersays.textContent, 'No reading from roboPower. Is it plugged into the box by USB?');
  mark.markPower({ on: false, threshold: 200, reading: null, above: false });
  assert.equal(els.power.checked, false);
  assert.equal(els.powersays.textContent, 'No reading from a roboPower.');
  assert.ok(page.includes("post('/api/power', { on: $('power').checked })"), 'the switch saves it');
  assert.ok(page.includes("post('/api/power', { threshold: Number($('powerthreshold').value) })"), 'Set saves the threshold');
  assertScriptCompiles(page);
});

// ---- GitHub filters turned off on a box ----

test('the website turns a GitHub filter off and on', async () => {
  const logs = [];
  const s = site({}, { log: (m) => logs.push(m) });
  assert.deepEqual((await s.call('GET', '/api/filters')).json.off, [], 'none off as shipped');
  const r = await s.call('POST', '/api/github-filters', { name: 'Christmas', on: false });
  assert.equal(r.status, 200, r.body);
  assert.equal(r.json.message, "Christmas won't play on its schedule on this box. It still plays when picked under Play.");
  assert.ok(logs.includes('GitHub filter Christmas: off on this box (from the website).'), logs.join('\n'));
  assert.deepEqual(JSON.parse(s.files[ROOT + '/github-filters-off.json']), { off: ['Christmas'] });
  assert.deepEqual((await s.call('GET', '/api/filters')).json.off, ['Christmas']);
  const on = await s.call('POST', '/api/github-filters', { name: 'Christmas', on: true });
  assert.equal(on.json.message, 'Christmas plays on its schedule again.');
  assert.ok(logs.includes('GitHub filter Christmas: on (from the website).'), logs.join('\n'));
  assert.deepEqual((await s.call('GET', '/api/filters')).json.off, []);
});

const allYear = [{ from: '01-01', to: '12-31', times: [{ start: '17:00', stop: '23:00' }] }];
const ownFilter = (name, more = {}) => Object.assign({ name, anyOf: ['halloween'], except: [], schedule: allYear }, more);
const savedOn = (s) => JSON.parse(s.files[FILTERS]).filters;

test("the website turns one of the box's own filters off and on", async () => {
  const logs = [];
  const broken = { name: 'Broken', anyOf: [], extra: 1 };
  const s = site({}, { filters: [broken, ownFilter('Party')], github: JSON.parse(STARTING).filters, log: (m) => logs.push(m) });
  const off = await s.call('POST', '/api/github-filters', { name: 'Party', on: false });
  assert.equal(off.status, 200, off.body);
  assert.equal(off.json.message, "Party won't play on its schedule on this box. It still plays when picked under Play.");
  assert.deepEqual(savedOn(s), [broken, ownFilter('Party', { off: true })], 'the rest is as it was');
  assert.ok(logs.includes('Filter Party: off on this box (from the website).'), logs.join('\n'));
  const on = await s.call('POST', '/api/github-filters', { name: 'Party', on: true });
  assert.equal(on.json.message, 'Party plays on its schedule again.');
  assert.deepEqual(savedOn(s), [broken, ownFilter('Party')]);
  assert.ok(logs.includes('Filter Party: on (from the website).'), logs.join('\n'));
});

test('turning on a filter with no days and times says so', async () => {
  const s = site({}, { filters: [ownFilter('Party', { schedule: [], off: true })] });
  const r = await s.call('POST', '/api/github-filters', { name: 'Party', on: true });
  assert.equal(r.json.message, 'Party is on, but it has no days and times, so it only plays when picked under Play.');
});

test("the website refuses to turn off a filter it doesn't have", async () => {
  const s = site({}, { filters: [ownFilter('Party')], github: JSON.parse(STARTING).filters });
  const before = s.files[FILTERS];
  for (const body of [{ name: 'Easter', on: false }, { on: false }, { name: 'Christmas', on: 'no' }, { name: 'Party', on: 'no' }]) {
    const r = await s.call('POST', '/api/github-filters', body);
    assert.equal(r.status, 400, JSON.stringify(body));
  }
  assert.equal((await s.call('POST', '/api/github-filters', { name: 'Easter', on: false })).json.error, 'There is no filter called Easter on this box.');
  assert.ok(!((ROOT + '/github-filters-off.json') in s.files));
  assert.equal(s.files[FILTERS], before);
});

// The advanced page's list of filters, drawn by the page's own script with
// the real website `s` behind it. row(name) has the filter's switch, or null.
async function filterList(s, extra = {}) {
  const page = (await s.call('GET', '/advanced')).body;
  assertScriptCompiles(page);
  const cut = (from, to) => { const i = page.indexOf(from); assert.ok(i !== -1, from); return page.slice(i, page.indexOf(to, i)); };
  const code = cut('  let filters = [];', '  function ticks(') + cut('async function loadFilters() {', "$('black').onclick");
  // An element whose parts are found by class.
  const element = () => {
    const found = {};
    return { children: [], textContent: '', setAttribute() {}, appendChild(c) { this.children.push(c); }, querySelector: (sel) => found[sel] || (found[sel] = element()) };
  };
  const els = { filterlist: null, 'filter-editor': { hidden: true }, 'filter-save': {}, 'filter-new': {}, 'filter-note': {} };
  els.filterlist = { rows: [], appendChild(r) { this.rows.push(r); }, set textContent(t) { this.rows = []; } };
  const notes = [];
  const post = async (at, body) => { const r = await s.call('POST', at, body); return Object.assign({ ok: r.status === 200 }, r.json); };
  const fetch = async (at, req) => {
    const r = await s.call(req ? req.method : 'GET', at, req ? JSON.parse(req.body) : undefined);
    if (extra.answered && req) await extra.answered();
    return { ok: r.status === 200, json: async () => r.json };
  };
  const app = new Function('$', 'fetch', 'post', 'document', 'setText', 'button', 'describeFilter', 'moveFilter', 'githubVersion', 'keepEdit', 'load', 'openEditor',
    code + 'return { loadFilters, drawFilters, get: () => filters, set: (f) => { filters = f; changed(); } };')(
    (id) => els[id], fetch, post, { createElement: element }, (el, t) => notes.push(t), element, () => '', () => {}, () => {}, () => {}, () => {}, () => {});
  await app.loadFilters();
  return Object.assign(app, {
    notes,
    save: () => els['filter-save'].onclick(),
    row(name) {
      const row = els.filterlist.rows.find((r) => r.querySelector('.name').textContent === name);
      const sw = row.children.find((c) => c.className === 'switch');
      return sw ? sw.querySelector('.plays') : null;
    },
    async tick(name, on) { const sw = this.row(name); sw.checked = on; await sw.onchange(); return sw; },
  });
}

test('the page offers turning GitHub filters off', async () => {
  const s = site();
  assert.ok((await s.call('GET', '/advanced')).body.includes('<input type="checkbox" class="plays"> Plays on its schedule on this box'), 'a switch on each GitHub filter');
  await s.call('POST', '/api/github-filters', { name: 'Thanksgiving', on: false });
  const page = await filterList(s);
  assert.equal(page.row('Christmas').checked, true);
  assert.equal(page.row('Thanksgiving').checked, false, 'ticked unless turned off');
  await page.tick('Christmas', false);
  assert.deepEqual((await s.call('GET', '/api/filters')).json.off, ['Thanksgiving', 'Christmas'], 'changing it saves it');
  page.drawFilters();
  assert.equal(page.row('Christmas').checked, false);
});

test("the page offers turning the box's own filters off", async () => {
  const s = site({}, { filters: [ownFilter('Cafe', { off: true }), ownFilter('Late'), ownFilter('Party', { schedule: [] })] });
  const page = await filterList(s);
  assert.deepEqual([page.row('Cafe').checked, page.row('Late').checked, page.row('Party')], [false, true, null]);
  // A change not saved yet, then the switch, then Save.
  page.set(page.get().slice().reverse());
  await page.tick('Cafe', true);
  assert.ok(!savedOn(s)[0].off, 'at once');
  assert.deepEqual(page.get().map((f) => f.name), ['Party', 'Late', 'Cafe'], 'the change is still on the page');
  await page.save();
  assert.deepEqual(savedOn(s).map((f) => [f.name, f.off]), [['Party', undefined], ['Late', undefined], ['Cafe', undefined]]);
  // One the box doesn't have yet: the tick goes back.
  page.set(page.get().concat([ownFilter('New')]));
  assert.equal((await page.tick('New', false)).checked, true);
  assert.equal(page.notes.pop(), 'There is no filter called New on this box.');
});

test('the page keeps a filter off when it is edited', async () => {
  const applyEdit = await pageFunction('applyEdit');
  const cafe = ownFilter('Cafe', { off: true, was: 'Cafe' });
  const next = ownFilter('Coffee', { schedule: [{ from: '01-01', to: '12-31', times: [{ start: '08:00', stop: '18:00' }] }] });
  assert.deepEqual(applyEdit([cafe], 0, next, cafe), [Object.assign({}, next, { was: 'Cafe', off: true })]);
  assert.deepEqual(applyEdit([cafe], -1, next, null)[1], next, 'a new one has neither');
});

test('a switch changed during a save stays as it was left', async () => {
  let page;
  const s = site({}, { filters: [ownFilter('Late'), ownFilter('Cafe')] });
  page = await filterList(s, { answered: () => page.tick('Late', false) });
  page.set(page.get().slice().reverse());
  await page.save();
  assert.equal(savedOn(s).find((f) => f.name === 'Late').off, true, 'the box has it off');
  assert.deepEqual(page.get().map((f) => [f.name, !!f.off]), [['Cafe', false], ['Late', true]]);
  assert.equal(page.row('Late').checked, false);
  assert.equal(page.row('Cafe').checked, true);
});

test('a filter renamed in a save the page has moved on from keeps its switch', async () => {
  let page;
  const during = [() => page.set(page.get().slice().reverse())];
  const s = site({}, { filters: [ownFilter('Cafe'), ownFilter('Cafe page', { off: true })] });
  page = await filterList(s, { answered: () => { const f = during.shift(); if (f) f(); } });
  const [cafe, other] = page.get();
  page.set([Object.assign({}, cafe, { name: 'Old' }), Object.assign({}, other, { name: 'Cafe' }), ownFilter('New')]);
  await page.save(); // its list is turned round before the answer
  const isOff = () => Object.fromEntries(savedOn(s).map((f) => [f.name, f.off === true]));
  assert.deepEqual(isOff(), { Old: false, Cafe: true, New: false });
  await page.tick('New', false);
  await page.tick('Old', false);
  await page.tick('Old', true);
  await page.save();
  assert.deepEqual(savedOn(s).map((f) => f.name), ['New', 'Cafe', 'Old']);
  assert.deepEqual(isOff(), { Old: false, Cafe: true, New: true });
});

// ---- A save keeps the switches ----

test('a save from before a filter was switched keeps the switch', async () => {
  const s = site({}, { filters: [ownFilter('Late', { off: true })] });
  const page = (await s.call('GET', '/api/filters')).json;
  assert.deepEqual(page.filters, [ownFilter('Late', { off: true, was: 'Late' })]);
  await s.call('POST', '/api/github-filters', { name: 'Late', on: true });
  const r = await s.call('POST', '/api/filters', { filters: page.filters.concat([ownFilter('Party')]), version: page.version });
  assert.equal(r.status, 200, r.body);
  assert.deepEqual(savedOn(s), [ownFilter('Late'), ownFilter('Party')], 'on, and was is not saved');
});

test('a filter renamed while off stays off', async () => {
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

test('a filter renamed to one just deleted keeps its own switch', async () => {
  const s = site({}, { filters: [ownFilter('Cafe'), ownFilter('Cafe page', { off: true })] });
  const page = (await s.call('GET', '/api/filters')).json;
  await s.call('POST', '/api/filters', { filters: [Object.assign({}, page.filters[1], { name: 'Cafe' })], version: page.version });
  assert.deepEqual(savedOn(s), [ownFilter('Cafe', { off: true })]);
});

test('a new filter with the name another just left is not off with it', async () => {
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

test('the page offers the tilt switch', async () => {
  const page = (await site().call('GET', '/advanced')).body;
  const body = page.slice(page.indexOf('<main>'));
  const tv = body.indexOf('<h2>TV</h2>');
  const section = body.slice(tv, body.indexOf('<h2>', tv + 1));
  assert.ok(section.includes('<input id="tilt" type="checkbox"> This TV has a tilt switch'), section);
  assert.ok(section.includes('<input id="tiltwrong" type="checkbox"> The tilt switch gets it the wrong way round'), section);
  const refresh = page.slice(page.indexOf('async function refresh()'), page.indexOf('let filterNames'));
  assert.ok(refresh.includes("fetch('/api/tilt')") && refresh.includes('markTilt('), 'the saved setting is shown');
  assert.ok(page.includes("post('/api/tilt', { on: $('tilt').checked, closed: $('tiltwrong').checked ? 'landscape' : 'portrait' })"), 'the switches save it');
  assertScriptCompiles(page);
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
  assert.ok(logs.includes('Address code on the TV: off (from the website).'), logs.join('\n'));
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
  assert.ok(logs.includes('Address code on a dark screen: on (from the website).'), logs.join('\n'));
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
  assert.ok(logs.includes('Time and weather: on (from the website).'), logs.join('\n'));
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
  assert.ok(logs.includes('Time and weather place: Portland, Oregon (from the website).'), logs.join('\n'));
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

test('the page has the time and weather switch under TV', async () => {
  const page = (await site().call('GET', '/advanced')).body;
  const body = page.slice(page.indexOf('<main>'));
  const tv = body.indexOf('<h2>TV</h2>');
  const section = body.slice(tv, body.indexOf('<h2>', tv + 1));
  assert.ok(section.includes('<input id="overlay" type="checkbox"> Show the time and weather on the TV'), section);
  assert.ok(section.includes('<input id="overlayplace" type="text"') && section.includes('<button id="overlayset">Set</button>'), section);
  assert.ok(section.includes('<div class="hint" id="overlaysays">No place set</div>'), section);
  const refresh = page.slice(page.indexOf('async function refresh()'), page.indexOf('let filterNames'));
  assert.ok(refresh.includes("fetch('/api/overlay')") && refresh.includes("$('overlay').checked = o.show"), 'ticked as the box has it');
  assert.ok(refresh.includes("o.place ? 'Weather for ' + o.place + '.' : 'No place set'"), 'shows the saved place');
  assert.ok(page.includes("post('/api/overlay', { show: $('overlay').checked })"), 'the checkbox saves it');
  assert.ok(page.includes("post('/api/overlay', { place: $('overlayplace').value }, true)"), 'Set looks the place up');
  assertScriptCompiles(page);
});

test('the page has the address code switch under TV', async () => {
  const page = (await site().call('GET', '/advanced')).body;
  const body = page.slice(page.indexOf('<main>'));
  const tv = body.indexOf('<h2>TV</h2>');
  const section = body.slice(tv, body.indexOf('<h2>', tv + 1));
  assert.ok(section.includes('<input id="addresscode" type="checkbox"> Show the box\'s address on the TV'), section);
  assert.ok(section.includes('id="address"'), section);
  const refresh = page.slice(page.indexOf('async function refresh()'), page.indexOf('let filterNames'));
  assert.ok(refresh.includes("fetch('/api/address-code')") && refresh.includes("$('addresscode').checked = a.show"), 'ticked as the box has it');
  assert.ok(refresh.includes("'No network address.'"), 'says when there is none');
  assert.ok(page.includes("post('/api/address-code', { show: $('addresscode').checked })"), 'the checkbox saves it');
  assert.ok(section.includes('<input id="addresscodedark" type="checkbox"> Keep the address up when the screen is dark'), section);
  assert.ok(refresh.includes("$('addresscodedark').checked = a.onDark"), 'ticked as the box has it');
  assert.ok(page.includes("post('/api/address-code', { onDark: $('addresscodedark').checked })"), 'it saves it');
  assertScriptCompiles(page);
});

// ---- Tags ----

test('the website adds a box tag to an upload', async () => {
  const logs = [];
  let changed = 0;
  const s = site({ photos: ['00001-a.jpg'] }, { log: (m) => logs.push(m), filtersChanged: async () => { changed++; } });
  const r = await s.call('POST', '/api/tags', { path: 'photos/00001-a.jpg', add: 'favorites' });
  assert.equal(r.status, 200, r.body);
  assert.equal(changed, 1, 'the player is told');
  assert.equal(r.json.message, 'Tagged 00001-a.jpg favorites.');
  assert.deepEqual(JSON.parse(s.files[TAGS]).tags['photos/00001-a.jpg'], ['favorites']);
  const item = (await s.call('GET', '/api/items')).json.items.find((i) => i.path === 'photos/00001-a.jpg');
  assert.deepEqual(item.folderTags.concat(item.boxTags), ['upload', 'favorites']);
  assert.ok(logs.includes('Tags: photos/00001-a.jpg + favorites (from the website).'), logs.join('\n'));
});

test('the website removes a box tag from an upload', async () => {
  const s = site({ photos: ['00001-a.jpg'] }, { tags: { 'photos/00001-a.jpg': ['favorites'] } });
  const r = await s.call('POST', '/api/tags', { path: 'photos/00001-a.jpg', remove: 'favorites' });
  assert.equal(r.status, 200, r.body);
  assert.equal(r.json.message, 'Took favorites off 00001-a.jpg.');
  const item = (await s.call('GET', '/api/items')).json.items.find((i) => i.path === 'photos/00001-a.jpg');
  assert.deepEqual(item.folderTags.concat(item.boxTags), ['upload']);
});

test('a box tag can repeat a folder tag', async () => {
  const s = site({ halloween: ['fuzzy.mp4'], photos: ['00001-a.jpg'] });
  const r = await s.call('POST', '/api/tags', { path: 'photos/00001-a.jpg', add: 'halloween' });
  assert.equal(r.status, 200, r.body);
  const item = (await s.call('GET', '/api/items')).json.items.find((i) => i.path === 'photos/00001-a.jpg');
  assert.deepEqual(item.folderTags.concat(item.boxTags), ['upload', 'halloween']);
});

test("the website refuses a tag name it can't use", async () => {
  const s = site({ photos: ['00001-a.jpg'] });
  for (const bad of ['Fav Orites', '', '-x', 'a'.repeat(31)]) {
    const r = await s.call('POST', '/api/tags', { path: 'photos/00001-a.jpg', add: bad });
    assert.equal(r.status, 400, JSON.stringify(bad));
    assert.ok(r.json.error.startsWith('Not a tag name:') && r.json.error.endsWith('Use lowercase letters, digits and dashes.'), r.json.error);
  }
  for (const change of [{ add: 'upload' }, { remove: 'upload' }]) {
    const u = await s.call('POST', '/api/tags', Object.assign({ path: 'photos/00001-a.jpg' }, change));
    assert.equal(u.json.error, 'upload is given to every upload by the box.');
  }
  assert.ok(!(TAGS in s.files), 'nothing saved');
});

test('the website refuses to tag a video from GitHub', async () => {
  const s = site({ halloween: ['fuzzy.mp4'] });
  for (const change of [{ add: 'favorites' }, { remove: 'halloween' }]) {
    const r = await s.call('POST', '/api/tags', Object.assign({ path: 'halloween/fuzzy.mp4' }, change));
    assert.equal(r.status, 400, r.body);
    assert.equal(r.json.error, 'halloween/fuzzy.mp4 comes from GitHub: its tag comes from its folder there.');
  }
  assert.ok(!(TAGS in s.files), 'nothing saved');
});

test("the website refuses to tag something that isn't an item", async () => {
  const s = site({ halloween: ['poster.jpg'], photos: ['00001-a.jpg'] });
  s.files[ROOT + '/status'] = 'x\n';
  for (const p of ['../status', 'halloween/poster.jpg', 'photos/missing.jpg']) {
    const r = await s.call('POST', '/api/tags', { path: p, add: 'favorites' });
    assert.equal(r.status, 404, p);
    assert.ok(r.json.error.startsWith('No item') && r.json.error.includes(p), r.json.error);
  }
  assert.ok(!(TAGS in s.files));
});

test('the website lists the uploads and their tags', async () => {
  const s = site({ halloween: ['fuzzy.mp4'], 'halloween/kid': ['x.mp4'], photos: ['00001-a.jpg', '00002-b.mov'] },
    { tags: { 'photos/00001-a.jpg': ['family'] } });
  const r = await s.call('GET', '/api/items');
  assert.deepEqual(r.json.items.map((i) => [i.path, i.folderTags.join(), i.boxTags.join()]), [
    ['photos/00001-a.jpg', 'upload', 'family'],
    ['photos/00002-b.mov', 'upload', ''],
  ]);
  assert.deepEqual(r.json.tags, ['family', 'halloween', 'halloween-kid', 'upload']);
});

test('the website says each upload\'s measured shape', async () => {
  const s = site({ photos: ['00001-tall.jpg', '00002-wide.mp4', '00003-square.png', '00004-broken.jpg'] },
    { tags: { 'photos/00002-wide.mp4': ['portrait'] } });
  const r = await s.call('GET', '/api/items');
  assert.deepEqual(r.json.items.map((i) => i.shape), ['portrait', 'landscape', 'square', null]);
});

test('the website page marks each untagged upload\'s thumbnail with its measured shape', async () => {
  const page = (await site().call('GET', '/advanced')).body;
  for (const text of ['class="shape"', 'item.shape', "'?'", "includes('portrait')", "includes('landscape')"]) {
    assert.ok(page.includes(text), 'page has ' + text);
  }
  assertScriptCompiles(page);
});

test('box tags of an item no longer on the box are left out', async () => {
  const s = site({ photos: ['00001-a.jpg'] }, { tags: { 'photos/00009-gone.jpg': ['family'] } });
  const r = await s.call('GET', '/api/items');
  assert.ok(!r.json.items.some((i) => i.path === 'photos/00009-gone.jpg'));
  assert.ok(!r.json.tags.includes('family'));
});

test('box tags on a video from GitHub are ignored and dropped', async () => {
  const s = site({ halloween: ['fuzzy.mp4'], photos: ['00001-a.jpg'] },
    { tags: { 'halloween/fuzzy.mp4': ['favorites'], 'photos/00001-a.jpg': ['favorites'] } });
  // With only the GitHub video tagged, nothing is tagged favorites.
  const onlyRepo = site({ halloween: ['fuzzy.mp4'], photos: ['00001-a.jpg'] }, { tags: { 'halloween/fuzzy.mp4': ['favorites'] } });
  const refused = await show(onlyRepo, { tags: ['favorites'], until: 'cleared' });
  assert.equal(refused.status, 400, refused.body);
  const show1 = await show(s, { tags: ['favorites'], until: 'cleared' });
  assert.equal(show1.status, 200, show1.body);
  const r = await s.call('POST', '/api/tags', { path: 'photos/00001-a.jpg', add: 'family' });
  assert.equal(r.status, 200, r.body);
  const tags = JSON.parse(s.files[TAGS]).tags;
  assert.ok(!('halloween/fuzzy.mp4' in tags), JSON.stringify(tags));
  assert.deepEqual(tags['photos/00001-a.jpg'], ['favorites', 'family']);
});

test('the box turns the old picks into favorites', async () => {
  const logs = [];
  const s = site({ halloween: ['fuzzy.mp4'], photos: ['00001-a.jpg'] }, {
    log: (m) => logs.push(m),
    files: { [ROOT + '/picks.json']: JSON.stringify({ picks: ['halloween/fuzzy.mp4', 'photos/00001-a.jpg', 'photos/00009-gone.jpg'] }) },
  });
  const tags = JSON.parse(s.files[TAGS] || '{"tags":{}}').tags;
  assert.deepEqual(tags['photos/00001-a.jpg'], ['favorites']);
  assert.ok(!('halloween/fuzzy.mp4' in tags), JSON.stringify(tags));
  assert.ok(!(ROOT + '/picks.json' in s.files), 'picks.json is gone');
  assert.ok(logs.includes('My picks are now tagged favorites (1).'), logs.join('\n'));
});

// ---- Filters ----

const christmas = { name: 'Christmas', anyOf: ['christmas'], except: [],
  schedule: [{ from: '12-01', to: '12-31', times: [{ start: '17:00', stop: '23:00' }] }] };
const late = { name: 'Late', anyOf: ['halloween'], except: [],
  schedule: [{ from: '01-01', to: '12-31', weekdays: ['fri'], times: [{ start: '22:00', stop: '01:00' }] }] };
const filterSite = (extra = {}) => site({}, Object.assign({ filters: [late] }, extra));
const saved = (s) => JSON.parse(s.files[FILTERS]).filters;

test('the website lists the filters', async () => {
  const late = { name: 'Late', anyOf: ['halloween'], except: [], schedule: [{ from: '12-01', to: '12-31' }] };
  const party = { name: 'Party', anyOf: ['halloween'], except: [], schedule: [{ from: '12-01', to: '12-31' }] };
  const kid = { name: 'Halloween kid', anyOf: ['halloween', 'halloween-kid'], except: [],
    schedule: [{ from: '10-01', to: '10-31', times: [{ start: '05:00', stop: '07:00' }] }] };
  const thanks = { name: 'Thanksgiving', anyOf: ['thanksgiving'], except: [], schedule: [{ from: '11-01', to: '11-30' }] };
  const s = site({}, { filters: [late, { github: 'Thanksgiving' }, party], github: [kid, thanks] });
  const r = await s.call('GET', '/api/filters');
  const gh = (f) => Object.assign({}, f, { github: f.name, edited: false });
  assert.deepEqual(r.json.filters, [{ ...late, was: 'Late' }, gh(thanks), { ...party, was: 'Party' }, gh(kid)]);
  assert.deepEqual(r.json.github, [kid, thanks]);
});

test('the website saves the filters with no PIN', async () => {
  const logs = [];
  let changed = 0;
  const s = filterSite({ log: (m) => logs.push(m), filtersChanged: async () => { changed++; } });
  const r = await save(s, [christmas, late]);
  assert.equal(r.status, 200, r.body);
  assert.deepEqual(saved(s).map((f) => f.name), ['Christmas', 'Late']);
  assert.equal(r.json.message, 'Saved 2 filters.');
  assert.ok(logs.includes('Filters changed (from the website): Christmas, Late.'), logs.join('\n'));
  assert.equal(changed, 1);
});

test("the website refuses a filter it can't use", async () => {
  const s = filterSite({ github: [{ name: 'Halloween kid', anyOf: ['halloween'], schedule: [{ from: '10-01', to: '10-31' }] }] });
  const f = (o) => Object.assign({}, christmas, o);
  const bad = [
    [[f({ name: '' })], 'Filter 1'],
    [[f({ name: 'Black' })], 'Black'],
    [[f({ name: 'Kid' }), f({ name: 'kid' })], 'kid'],
    [[f({ name: 'halloween KID' })], 'halloween KID'],
    [[{ name: 'Kid', github: 'Halloween kid', anyOf: ['halloween'], schedule: [{ from: '10-01', to: '10-31' }] }], 'Kid'],
    [[f({ name: 'Kid (old)' })], 'Kid (old)'],
    [[f({ anyOf: [] })], 'Christmas'],
    [[f({ schedule: [{ times: [{ start: '17:00', stop: '23:00' }] }] })], 'Christmas'], // an entry still needs days
    [[f({ anyOf: ['Fav Orites'] })], 'Christmas'],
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

test("the website saves a GitHub filter as GitHub's or the box's", async () => {
  const logs = [];
  const s = site({}, { log: (m) => logs.push(m), filters: [late], github: JSON.parse(STARTING).filters });
  const githubBefore = s.files[GITHUB];
  const theirs = JSON.parse(STARTING).filters.find((f) => f.name === 'Christmas');
  const asGithub = Object.assign({}, theirs, { github: 'Christmas', edited: false });
  let r = await save(s, [late, asGithub]);
  assert.equal(r.status, 200, r.body);
  assert.deepEqual(saved(s)[1], { github: 'Christmas' }, 'a marker: it follows GitHub');
  const fridays = Object.assign({}, asGithub, { edited: true, schedule: [{ from: '12-01', to: '12-31', weekdays: ['fri'], times: [{ start: '17:00', stop: '23:00' }] }] });
  r = await save(s, [fridays, late]);
  assert.equal(r.status, 200, r.body);
  assert.deepEqual(saved(s)[0], { name: 'Christmas', anyOf: theirs.anyOf, except: theirs.except, schedule: fridays.schedule, github: 'Christmas' });
  assert.equal(saved(s)[1].name, 'Late');
  assert.ok(logs.includes('Filters changed (from the website): Christmas, Late.'), logs.join('\n'));
  assert.equal(s.files[GITHUB], githubBefore, 'github-filters.json unchanged');
});

const OUT_OF_DATE = 'The filters have changed since this page was opened, so nothing was saved. Note down your change, reload the page, and make it again.';
const OUT_OF_DATE_LOG = 'Filters not saved (from the website): the page was out of date.';

test('the website refuses filters from an out-of-date page', async () => {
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
  // With no version: a page from before there was one.
  r = await s.call('POST', '/api/filters', { filters: [party] });
  assert.equal(r.status, 409, r.body);
  assert.equal(r.json.error, OUT_OF_DATE);
  assert.equal(s.files[FILTERS], before, 'nothing saved');
  // Another page saves while the box is still acting on this one's: its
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

test("the website refuses filters from before GitHub's changed", async () => {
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

test('saving the same filters again is not refused', async () => {
  const s = filterSite({ filters: [Object.assign({}, late, { schedule: [] })], github: [] });
  const page = (await s.call('GET', '/api/filters')).json;
  const request = { filters: [late], version: page.version };
  assert.equal((await s.call('POST', '/api/filters', request)).status, 200);
  const r = await s.call('POST', '/api/filters', request);
  assert.equal(r.status, 200, r.body);
  assert.equal(r.json.message, 'Saved 1 filter.');
  assert.equal(typeof r.json.version, 'string', 'the version to go on from');
  assert.equal(r.json.version, (await s.call('GET', '/api/filters')).json.version);
});

test('turning a GitHub filter off does not make the page out of date', async () => {
  const s = site({}, { filters: [], github: JSON.parse(STARTING).filters });
  const page = (await s.call('GET', '/api/filters')).json;
  assert.equal((await s.call('POST', '/api/github-filters', { name: 'Christmas', on: false })).status, 200);
  const r = await s.call('POST', '/api/filters', { filters: page.filters.concat([late]), version: page.version });
  assert.equal(r.status, 200, r.body);
});

// ---- The page tags items and edits filters ----

test('the website page offers tagging items', async () => {
  const page = (await site().call('GET', '/advanced')).body;
  for (const text of ['<h2>Photos and videos</h2>', 'id="taglist"', "fetch('/api/items')", "'/api/tags'", '<datalist id="tagnames">',
    'Videos from GitHub take their tags from their folders',
    "c.className = 'chip'", "{ add: 'favorites' }", "{ remove: 'favorites' }", '☆', '★', '×']) {
    assert.ok(page.includes(text), 'page has ' + text);
  }
  assertScriptCompiles(page);
});

test('the website page offers editing filters with no PIN', async () => {
  const page = (await site().call('GET', '/advanced')).body;
  for (const text of ['<h2>Filters</h2>', 'id="filterlist"', "fetch('/api/filters')", "'/api/filters'",
    'id="filter-note"', 'New filter', 'Save filters', 'moveFilter(', '↑', '↓', 'Edit', 'Delete', 'Any of', 'Except', 'Times',
    "'From GitHub, changed on this box'", "'From GitHub'", "Use GitHub's version", 'githubVersion(filters, githubFilters, i)',
    "if (f.github === undefined) {", ".readOnly = f.github !== undefined", 'filters = d.filters;',
    "const done = button('Done editing', keepEdit);", "done.className = 'primary';", "button('Cancel',"]) {
    assert.ok(page.includes(text), 'page has ' + text);
  }
  assert.ok(!page.includes('id="githubfilters"'), 'no separate GitHub list');
  for (const text of ['id="filter-pin"', 'X-Upload-Pin', 'Type the PIN first.']) assert.ok(!page.includes(text), 'no PIN: ' + text);
  assertScriptCompiles(page);
});

// The page's own loading and saving of filters, with the real website `s`
// behind fetch. `net.before(req)` and `net.after(req)` run around each
// request; throwing there is the Wi-Fi dropping it on the way there or back.
async function filtersPage(s, net = {}) {
  const page = (await s.call('GET', '/advanced')).body;
  const start = page.indexOf('async function loadFilters() {');
  const end = page.indexOf("$('black').onclick");
  assert.ok(start !== -1 && start < end, 'the page has loading and saving filters');
  const els = { 'filter-editor': { hidden: true }, 'filter-save': { disabled: false }, 'filter-new': {} };
  const notes = [];
  const fetch = async (path, req) => {
    if (net.before && req) await net.before(req);
    const r = await s.call(req ? req.method : 'GET', path, req ? JSON.parse(req.body) : undefined);
    if (net.after && req) await net.after(req);
    return { ok: r.status === 200, status: r.status, json: async () => r.json };
  };
  const app = new Function('$', 'fetch', 'noteFilters', 'drawFilters', 'keepEdit', 'load', 'openEditor', 'setTimeout',
    'let filters = [], filtersVersion = null, githubFilters = [], githubOff = [], switched = {};' + page.slice(start, end) +
    'return { loadFilters, github: () => githubFilters, get: () => filters, set: (f) => { filters = f; } };')(
    (id) => els[id], fetch, (text, error) => notes.push([text, Boolean(error)]), () => {}, () => {}, () => {}, () => {},
    (fn, ms) => setTimeout(fn, net.hurry ? 1 : ms));
  await app.loadFilters();
  const settle = () => new Promise((r) => setTimeout(r, 5));
  return Object.assign(app, {
    els,
    names: () => app.get().map((f) => f.name),
    note: () => notes[notes.length - 1],
    tapSave: async () => { if (!els['filter-save'].disabled) await els['filter-save'].onclick(); await settle(); },
    settle,
  });
}
const party = Object.assign({}, christmas, { name: 'Party' });
// Something to wait for, and what lets it go on.
function gate() { let open; const shut = new Promise((r) => { open = r; }); return { shut, open }; }

test('the page saves with the version it was given', async () => {
  const s = filterSite({ filters: [late], github: [] });
  const page = await filtersPage(s);
  page.set(page.get().concat([party]));
  await page.tapSave();
  assert.deepEqual(page.note(), ['✓ Saved 2 filters.', false]);
  assert.deepEqual(page.get(), saved(s).map((f) => ({ ...f, was: f.name })), 'the page goes on from the list as saved');
  assert.ok(page.get()[1] !== party);
  // A second change straight away.
  page.set([party]);
  await page.tapSave();
  assert.deepEqual(page.note(), ['✓ Saved 1 filter.', false]);
  assert.deepEqual(saved(s).map((f) => f.name), ['Party']);
  // Changed from another page meanwhile.
  assert.equal((await save(s, [late])).status, 200);
  page.set([party, christmas]);
  await page.tapSave();
  assert.deepEqual(page.note(), [OUT_OF_DATE, true]);
  assert.deepEqual(page.names(), ['Party', 'Christmas'], 'what was changed stays on the page');
  assert.equal(page.els['filter-save'].disabled, false, 'Save can be tapped again');
  assert.deepEqual(saved(s).map((f) => f.name), ['Late'], 'and nothing was saved');
});

test('a change made on the page during a save is kept', async () => {
  const wait = gate();
  const s = filterSite({ filters: [late], github: [], filtersChanged: () => wait.shut });
  const page = await filtersPage(s);
  page.set([christmas, late]);
  const first = page.tapSave();
  await page.settle();
  assert.equal(page.els['filter-save'].disabled, true, 'one save at a time');
  page.set(page.get().concat([party]));
  wait.open();
  await first;
  assert.deepEqual(page.names(), ['Christmas', 'Late', 'Party'], 'the change made meanwhile is still there');
  assert.deepEqual(page.note(), ['✓ Saved 2 filters. Changes made since then are not saved yet: tap Save filters.', false]);
  await page.tapSave();
  assert.deepEqual(page.note(), ['✓ Saved 3 filters.', false]);
  assert.deepEqual(saved(s).map((f) => f.name), ['Christmas', 'Late', 'Party']);
});

test('another page saving while a filter is open in the editor is not undone', async () => {
  let wait = gate();
  const s = filterSite({ filters: [late], github: [], filtersChanged: () => wait.shut });
  const page = await filtersPage(s);
  page.set([late, party]);
  const first = page.tapSave();
  await page.settle();
  page.els['filter-editor'].hidden = false; // Late is opened in the editor
  const before = page.get();
  wait.open();
  // The other page saves before this one has its answer.
  const days = Object.assign({}, late, { schedule: christmas.schedule });
  assert.equal((await save(s, [days, party])).status, 200);
  await first;
  assert.equal(page.get(), before, 'the list under the editor stays');
  page.els['filter-editor'].hidden = true;
  page.set([Object.assign({}, late, { anyOf: ['upload'] }), party]);
  await page.tapSave();
  assert.deepEqual(page.note(), [OUT_OF_DATE, true]);
  assert.deepEqual(saved(s)[0].schedule, christmas.schedule, "the other page's days are kept");
});

test('a save that gets no answer can be tapped again', async () => {
  const s = filterSite({ filters: [late], github: [] });
  const net = {};
  const page = await filtersPage(s, net);
  const NO_ANSWER = ["Couldn't reach the box. Tap Save filters again.", true];
  // Taken, but the answer is lost.
  net.after = () => { throw new Error('no Wi-Fi'); };
  page.set([late, party]);
  await page.tapSave();
  assert.deepEqual(page.note(), NO_ANSWER);
  assert.deepEqual(saved(s).map((f) => f.name), ['Late', 'Party'], 'taken all the same');
  net.after = null;
  await page.tapSave();
  assert.deepEqual(page.note(), ['✓ Saved 2 filters.', false]);
  // Never answered: given up after a while.
  net.hurry = true;
  let givenUp = false;
  net.before = (req) => new Promise((yes, no) => {
    if (req.signal) req.signal.addEventListener('abort', () => { givenUp = true; no(new Error('aborted')); });
  });
  page.set([late]);
  await Promise.race([page.tapSave(), new Promise((r) => setTimeout(r, 500))]);
  assert.ok(givenUp, 'the request is stopped');
  assert.deepEqual(page.note(), NO_ANSWER);
  assert.equal(page.els['filter-save'].disabled, false);
  net.before = null;
  net.hurry = false;
  await page.tapSave();
  assert.deepEqual(page.note(), ['✓ Saved 1 filter.', false]);
  assert.deepEqual(saved(s).map((f) => f.name), ['Late']);
  // GitHub's Christmas changes after a lost answer: the page has the new one
  // once the same list is taken, so going back to GitHub's follows GitHub.
  const github = JSON.parse(STARTING).filters;
  const theirs = github.find((f) => f.name === 'Christmas');
  const b = site({}, { filters: [Object.assign({}, theirs, { github: 'Christmas', schedule: [] })], github });
  const lossy = {};
  const other = await filtersPage(b, lossy);
  lossy.after = () => { throw new Error('no Wi-Fi'); };
  other.set(other.get().concat([late]));
  await other.tapSave();
  lossy.after = null;
  const fridays = Object.assign({}, theirs, { schedule: [{ from: '12-01', to: '12-31', weekdays: ['fri'] }] });
  b.files[GITHUB] = JSON.stringify({ filters: github.map((f) => (f.name === 'Christmas' ? fridays : f)) });
  await other.tapSave();
  const githubVersion = await pageFunction('githubVersion');
  other.set(githubVersion(other.get(), other.github(), other.names().indexOf('Christmas')));
  await other.tapSave();
  assert.deepEqual(other.note(), ['✓ Saved ' + other.get().length + ' filters.', false]);
  assert.ok(saved(b).some((f) => JSON.stringify(f) === '{"github":"Christmas"}'), JSON.stringify(saved(b)));
});

test("the page puts a GitHub filter back to GitHub's version", async () => {
  const githubVersion = await pageFunction('githubVersion');
  const party = { name: 'Party', anyOf: ['halloween'], schedule: [{ from: '12-01', to: '12-31' }] };
  const theirs = { name: 'Christmas', anyOf: ['christmas'], except: [], schedule: [{ from: '12-01', to: '12-31' }] };
  const mine = Object.assign({}, theirs, { github: 'Christmas', edited: true, schedule: [{ from: '12-01', to: '12-31', weekdays: ['fri'] }] });
  const out = JSON.parse(JSON.stringify(githubVersion([party, mine], [theirs], 1)));
  assert.deepEqual(out, [party, Object.assign({}, theirs, { github: 'Christmas', edited: false })]);
});

test('the page saves a filter still open in the editor', async () => {
  const applyEdit = await pageFunction('applyEdit');
  const party = { name: 'Party', anyOf: ['halloween'], schedule: [{ from: '12-01', to: '12-31' }] };
  const theirs = { name: 'Christmas', anyOf: ['christmas'], except: [], schedule: [{ from: '12-01', to: '12-31' }], github: 'Christmas', edited: false };
  const next = { name: 'Christmas', anyOf: ['christmas', 'upload'], except: [], schedule: theirs.schedule };
  const out = JSON.parse(JSON.stringify(applyEdit([party, theirs], 1, next, theirs)));
  assert.deepEqual(out, [party, Object.assign({}, next, { github: 'Christmas', edited: true })]);
  const added = JSON.parse(JSON.stringify(applyEdit([party], -1, next, null)));
  assert.deepEqual(added, [party, next], 'a new filter goes at the end');
  const page = (await site().call('GET', '/advanced')).body;
  const save = page.slice(page.indexOf("$('filter-save').onclick"), page.indexOf("$('black').onclick"));
  assert.ok(/if \(!\$\('filter-editor'\)\.hidden\) keepEdit\(\);[\s\S]*const sent = filters;[\s\S]*JSON\.stringify\(\{ filters: sent, version: filtersVersion \}\)/.test(save), 'Save keeps an open edit before sending: ' + save);
});

test('the page moves a filter up and down', async () => {
  const moveFilter = await pageFunction('moveFilter');
  const first = moveFilter(['Halloween kid', 'Christmas', 'Favorites'], 2, -1);
  assert.deepEqual(Array.from(first), ['Halloween kid', 'Favorites', 'Christmas']);
  const second = moveFilter(first, 0, 1);
  assert.deepEqual(Array.from(second), ['Favorites', 'Halloween kid', 'Christmas']);
  assert.deepEqual(Array.from(moveFilter(second, 0, -1)), Array.from(second), 'the first stays first');
});

// ---- Durations, choices, sync and activity (unchanged) ----

test('the page starts For how long on until switched back', async () => {
  const page = (await site().call('GET', '/advanced')).body;
  const select = page.slice(page.indexOf('<select id="until">'), page.indexOf('</select>', page.indexOf('<select id="until">')));
  const chosen = select.split('<option').filter((o) => /\sselected[\s>]/.test(o.split('>')[0] + '>'));
  assert.equal(chosen.length, 1, 'one option chosen: ' + select);
  assert.ok(chosen[0].includes('value="cleared"'), chosen[0]);
  for (const v of ['schedule', '15', '30', '60']) assert.ok(select.includes('value="' + v + '"'), 'still offers ' + v);
});

test('the website page offers each choice', async () => {
  const s = site();
  const r = await s.call('GET', '/advanced');
  assert.equal(r.status, 200);
  assert.equal(r.type, 'text/html');
  for (const text of ['>Black<', '>Back to schedule<',
    'value="schedule"', 'value="15"', 'value="30"', 'value="60"', 'value="cleared"']) {
    assert.ok(r.body.includes(text), 'page has ' + text);
  }
  assertScriptCompiles(r.body);
});

// ---- Syncs on request ----

test('the website starts a sync when asked', async () => {
  const s = site();
  const r = await s.call('POST', '/api/sync');
  assert.equal(r.status, 200);
  assert.equal(s.sync.started, 1);
  assert.equal(r.json.message, 'Checking GitHub for new videos. New ones play within a minute or two; watch Recent activity below.');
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

test('the website page offers checking for new videos and shows recent activity', async () => {
  const s = site();
  const page = (await s.call('GET', '/advanced')).body;
  assert.ok(!page.includes('Sync now'), 'the old wording is gone');
  for (const text of ['<h2>New videos from GitHub</h2>', 'The box checks GitHub for new videos every hour by itself.',
    'id="sync">Check for new videos now<', 'id="sync-note"', "setText($('sync-note')", 'Recent activity', 'id="log"', "fetch('/api/log')", "post('/api/sync', {}, true)"]) {
    assert.ok(page.includes(text), 'page has ' + text);
  }
  assertScriptCompiles(page);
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
  assert.ok(u.logs.includes('Removed photos/00001-a.jpg (from the website)'), u.logs.join('\n'));
  assert.deepEqual(u.removed, [u.root + '/photos/00001-a.jpg']);
});

test('removing an upload drops its box tags', async () => {
  const u = uploads();
  u.put('00001-a.jpg');
  fs.writeFileSync(u.root + '/tags.json', JSON.stringify({ tags: { 'photos/00001-a.jpg': ['family'], 'halloween/fuzzy.mp4': ['favorites'] } }));
  const r = await u.call('POST', '/api/uploads/remove', { name: '00001-a.jpg' });
  assert.equal(r.status, 200, r.body);
  const tags = JSON.parse(fs.readFileSync(u.root + '/tags.json', 'utf8')).tags;
  assert.ok(!('photos/00001-a.jpg' in tags), JSON.stringify(tags));
  assert.ok(!('halloween/fuzzy.mp4' in tags), 'box tags on a video from GitHub are dropped too');
  assert.equal(u.filtersChanged, 1, 'the player is told');
});

test('the website removes every upload at once', async () => {
  const u = uploads();
  u.put('00001-a.jpg');
  u.put('00002-b.mp4');
  fs.mkdirSync(u.root + '/halloween');
  fs.writeFileSync(u.root + '/halloween/fuzzy.mp4', 'v');
  fs.writeFileSync(u.root + '/tags.json', JSON.stringify({ tags: { 'photos/00001-a.jpg': ['family'] } }));
  const r = await u.call('POST', '/api/uploads/remove-all');
  assert.equal(r.status, 200, r.body);
  assert.deepEqual(u.photos(), []);
  assert.ok(fs.existsSync(u.root + '/halloween/fuzzy.mp4'), 'the videos from GitHub stay');
  const tags = JSON.parse(fs.readFileSync(u.root + '/tags.json', 'utf8')).tags;
  assert.ok(!('photos/00001-a.jpg' in tags), JSON.stringify(tags));
  assert.equal(r.json.message, 'Removed 2 uploads.');
  assert.ok(u.logs.includes('Removed all 2 uploads (from the website)'), u.logs.join('\n'));
  assert.equal(u.removed.length, 2, 'each taken off mpv first');
  assert.equal(u.filtersChanged, 1, 'the player is told');
});

test('the page offers Delete all, and asks first', async () => {
  const page = (await site().call('GET', '/advanced')).body;
  const section = page.slice(page.indexOf('<h2>Photos and videos</h2>'), page.indexOf('<h2>Filters</h2>'));
  assert.ok(section.includes('id="remove-all"') && section.includes('>Delete all<'), 'a Delete all button in the section');
  assert.ok(page.includes("$('remove-all').hidden = !uploadCount;"), 'shown only while there are uploads');
  assert.ok(/if \(!confirm\(removeAllQuestion\(uploadCount\)\)\) return;\s*await post\('\/api\/uploads\/remove-all'\)/.test(page), 'asks before deleting');
  const removeAllQuestion = await pageFunction('removeAllQuestion');
  assert.equal(removeAllQuestion(12), "Delete all 12 photos and videos added to the box? This can't be undone. Videos from GitHub stay.");
  assert.equal(removeAllQuestion(1), "Delete all 1 photo or video added to the box? This can't be undone. Videos from GitHub stay.");
  assertScriptCompiles(page);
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

// ---- The page adds and removes photos ----

// The page's batch flow, run on its own with a fake box and page.
function batchFlow() {
  const page = PAGE_TEXT();
  const code = page.split('<script>').map((p) => p.split('</script>')[0]).find((p) => p.includes('function sendBatch'));
  assert.ok(code, 'the page has sendBatch');
  const context = {};
  require('vm').runInNewContext(code + '\nthis.sendBatch = sendBatch;', context);
  return context.sendBatch;
}
let pageText = null;
const PAGE_TEXT = () => pageText;

test('the website page offers adding and removing photos', async () => {
  const s = site();
  const page = (await s.call('GET', '/advanced')).body;
  for (const text of ['Add photos or videos', 'type="file"', 'accept="image/*,video/*"', 'multiple',
    '>Remove<', 'preload="metadata"']) {
    assert.ok(page.includes(text), 'page has ' + text);
  }
  for (const text of ['id="pin"', 'Adding photos is off', 'X-Upload-Pin', 'Type the PIN first.']) assert.ok(!page.includes(text), 'no PIN: ' + text);
  // One section: the picker, then each upload once with its tags and Remove.
  const section = page.slice(page.indexOf('<h2>Photos and videos</h2>'), page.indexOf('<h2>Filters</h2>'));
  for (const text of ['id="files"', 'id="taglist"']) assert.ok(section.includes(text), 'section has ' + text);
  for (const text of ['<h2>Tags</h2>', '<h2>Add photos or videos</h2>', '<h2>Photos and videos added</h2>', 'id="uploads"']) {
    assert.ok(!page.includes(text), 'page no longer has ' + text);
  }
  assertScriptCompiles(page);
});

function fakeBatch(checkAnswer) {
  const calls = [];
  const said = [];
  const progress = [];
  const api = {
    check: async (files) => { calls.push(['check', files.map((f) => f.name)]); return checkAnswer; },
    upload: async (file) => { calls.push(['upload', file.name]); return { ok: true, message: 'Added ' + file.name + '.' }; },
  };
  const ui = {
    say: (text, error) => said.push([text, !!error]),
    progress: (name, text) => progress.push([name, text]),
  };
  return { api, ui, calls, said, progress };
}

test('the page sends a batch only after the box clears it', async () => {
  pageText = (await site().call('GET', '/advanced')).body;
  const sendBatch = batchFlow();
  const f = fakeBatch({ ok: true, message: 'Ready to add 3 files.' });
  const files = [{ name: 'a.jpg', size: 3 }, { name: 'b.mov', size: 200 }, { name: 'c.png', size: 1 }];
  await sendBatch(files, f.api, f.ui);
  assert.deepEqual(f.calls, [
    ['check', ['a.jpg', 'b.mov', 'c.png']],
    ['upload', 'a.jpg'], ['upload', 'b.mov'], ['upload', 'c.png'],
  ]);
  assert.deepEqual(f.progress.filter((p) => /^Added/.test(p[1])),
    [['a.jpg', 'Added a.jpg.'], ['b.mov', 'Added b.mov.'], ['c.png', 'Added c.png.']]);
});

test("a picks file that can't be read is kept, and logged", async () => {
  const logs = [];
  const s = site({ halloween: ['fuzzy.mp4'] }, { log: (m) => logs.push(m), files: { [ROOT + '/picks.json']: '{not json' } });
  assert.ok(ROOT + '/picks.json' in s.files, 'picks.json is kept');
  assert.ok(logs.some((l) => l.startsWith("ERROR: Couldn't turn the old My picks")), logs.join('\n'));
});

test('tagging still works with a bad entry in tags.json', async () => {
  const s = site({ photos: ['00001-a.jpg'] }, { files: { [TAGS]: JSON.stringify({ tags: { 'photos/00009-x.jpg': null } }) } });
  const r = await s.call('POST', '/api/tags', { path: 'photos/00001-a.jpg', add: 'favorites' });
  assert.equal(r.status, 200, r.body);
});

test('a video from GitHub is refused before its tag is even checked', async () => {
  const s = site({ halloween: ['fuzzy.mp4'] });
  for (const change of [{ add: 'upload' }, { add: 'Bad Name' }]) {
    const r = await s.call('POST', '/api/tags', Object.assign({ path: 'halloween/fuzzy.mp4' }, change));
    assert.equal(r.json.error, 'halloween/fuzzy.mp4 comes from GitHub: its tag comes from its folder there.');
  }
});

test('with no uploads the website lists no items, but still every tag in use', async () => {
  const r = await site({ halloween: ['fuzzy.mp4'] }).call('GET', '/api/items');
  assert.deepEqual(r.json.items, []);
  assert.deepEqual(r.json.tags, ['halloween']);
});

test('a GitHub folder named upload is still not an upload', async () => {
  const s = site({ upload: ['x.mp4'] });
  const r = await s.call('POST', '/api/tags', { path: 'upload/x.mp4', add: 'favorites' });
  assert.equal(r.status, 400, r.body);
  assert.deepEqual((await s.call('GET', '/api/items')).json.items, []);
});

test("adding upload's own tag again is refused, not stored", async () => {
  const s = site({ photos: ['00001-a.jpg'] });
  const r = await s.call('POST', '/api/tags', { path: 'photos/00001-a.jpg', add: 'upload' });
  assert.equal(r.status, 400);
});

test('custom copies of the GitHub filters are dropped when the website starts', async () => {
  const logs = [];
  const raw = JSON.parse(STARTING).filters;
  const party = { name: 'Party', anyOf: ['halloween'], except: [], schedule: [{ from: '12-01', to: '12-31' }] };
  const edited = Object.assign({}, raw[3], { github: 'Christmas', schedule: [{ from: '12-01', to: '12-31', weekdays: ['fri'] }] });
  const s = site({}, { log: (m) => logs.push(m), github: raw, filters: [raw[0], party, raw[2], edited] });
  assert.deepEqual(JSON.parse(s.files[FILTERS]).filters, [party, edited], 'Party and the edited Christmas stay');
  for (const name of ['Halloween kid', 'Thanksgiving']) {
    assert.ok(logs.includes('Dropping the custom filter ' + name + ': GitHub has a filter of that name.'), logs.join('\n'));
  }
});

test('the website saves a filter without days and times', async () => {
  const logs = [];
  const s = site({}, { log: (m) => logs.push(m), github: JSON.parse(STARTING).filters, filters: [] });
  const r = await save(s, [{ name: 'Party', anyOf: ['halloween'] }]);
  assert.equal(r.status, 200, JSON.stringify(r.json));
  const saved = () => JSON.parse(s.files[FILTERS]).filters.find((f) => f.name === 'Party');
  assert.deepEqual(saved().schedule, []);
  // Started again: still there.
  const again = site({}, { log: (m) => logs.push(m), files: s.files });
  assert.deepEqual(JSON.parse(again.files[FILTERS]).filters.find((f) => f.name === 'Party').schedule, []);
  assert.ok(!logs.some((l) => l.startsWith('Dropping')), logs.join('\n'));
});

test('the page describes a filter without days and times', async () => {
  const describeFilter = await pageFunction('describeFilter');
  assert.equal(describeFilter({ name: 'Favorites', anyOf: ['favorites'], except: [], schedule: [] }), 'Any of favorites. Only when picked under Play.');
  assert.equal(describeFilter({ name: 'Weather', websites: [{ url: 'https://example.com/w', refreshMinutes: 5 }] }),
    'Shows https://example.com/w, refreshed every 5 minutes. Only when picked under Play.');
  assert.equal(describeFilter({ name: 'Party', anyOf: ['halloween'], schedule: [{ from: '12-01', to: '12-31', times: [{ start: '17:00', stop: '23:00' }] }] }),
    'Any of halloween. 12-01 to 12-31: 17:00-23:00');
});

test('the choices list custom filters before the GitHub ones', async () => {
  const s = site({}, { filters: [{ name: 'Party', anyOf: ['halloween'], schedule: [{ from: '01-01', to: '12-31' }] }], github: JSON.parse(STARTING).filters });
  const r = await s.call('GET', '/api/choices');
  assert.deepEqual(r.json.filters, ['Party', 'Halloween kid', 'Halloween grownup', 'Thanksgiving', 'Christmas']);
});

test('custom copies are only dropped once, so a later clash keeps the custom filter', async () => {
  const party = { name: 'Party', anyOf: ['halloween'], except: [], schedule: [{ from: '12-01', to: '12-31' }] };
  const s = site({}, { github: [{ name: 'Halloween kid', anyOf: ['halloween'] }], filters: [party],
    files: { [ROOT + '/.custom-copies-dropped']: 'done\n' } });
  // GitHub now has a Party too: the custom one is kept in the file (skipped, not deleted).
  const s2 = site({}, { github: [{ name: 'Party', anyOf: ['x'] }], filters: [party],
    files: { [ROOT + '/.custom-copies-dropped']: 'done\n' } });
  assert.deepEqual(JSON.parse(s.files[FILTERS]).filters.map((f) => f.name), ['Party']);
  assert.deepEqual(JSON.parse(s2.files[FILTERS]).filters.map((f) => f.name), ['Party']);
});

// ---- The easy page ----

// An uploads box with a GitHub folder tagged halloween.
function visitorBox() {
  const u = uploads();
  fs.mkdirSync(u.root + '/halloween', { recursive: true });
  fs.writeFileSync(u.root + '/halloween/ghost.mp4', 'x');
  u.check = (name, files = [{ name: 'a.jpg', bytes: 10 }]) => u.call('POST', '/api/uploads/check', { name, files });
  u.sendFor = async (name, tag, bytes = 1000) => {
    const data = Buffer.isBuffer(bytes) ? bytes : Buffer.alloc(bytes, 7);
    const r = await u.w.receiveUpload({ name, length: data.length, stream: Readable.from([data]), tag });
    return Object.assign({}, r, { json: JSON.parse(r.body) });
  };
  u.tags = () => {
    try { return JSON.parse(fs.readFileSync(u.root + '/tags.json', 'utf8')).tags; } catch (e) { return {}; }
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
    check: async (files, name) => { calls.push(['check', files.map((f) => f.name), name]); return answers.check || { ok: true, tag: 'aunt-sue' }; },
    upload: async (file, tag, onProgress) => { calls.push(['upload', file.name, tag]); onProgress(100); return (answers.upload && answers.upload(file)) || { ok: true, saved: '0000' + (calls.length) + '-' + file.name }; },
    play: async (tag, keep) => { calls.push(['play', tag, keep]); return { ok: true }; },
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
    '>Put them on the TV<', 'href="/advanced"']) {
    assert.ok(r.body.includes(text), 'easy page has ' + text);
  }
  assert.ok(!r.body.includes('>Back to schedule<'), 'not the advanced page');
  assertScriptCompiles(r.body);
});

test('the address code opens the easy page', async () => {
  const { addressUrl } = require('../address_code.js');
  const url = addressUrl('10.0.0.25', 80);
  assert.equal(url, 'http://10.0.0.25/');
  const r = await site().call('GET', new URL(url).pathname);
  assert.ok(r.body.includes('>Put them on the TV<'));
});

test('the advanced page is at /advanced and links to the easy page', async () => {
  const r = await site().call('GET', '/advanced');
  assert.equal(r.status, 200);
  for (const text of ['<title>tvBox</title>', '<h1>tvBox', '>Back to schedule<', '>Black<', '<h2>Play</h2>', 'href="/"']) assert.ok(r.body.includes(text), 'advanced page has ' + text);
});

test('a visitor\'s name becomes their tag', async () => {
  const u = visitorBox();
  const tagFor = async (name) => { const r = await u.check(name); assert.equal(r.status, 200, r.body); return r.json.tag; };
  assert.equal(await tagFor('Aunt Sue'), 'aunt-sue');
  assert.equal(await tagFor('José María'), 'jose-maria');
  assert.equal(await tagFor('  Bob  O\'Brien!! '), 'bob-o-brien');
  const long = 'abcdefghijklmnopqrstuvwxyzabcdefghijklmn';
  assert.equal(await tagFor(long), long.slice(0, 30));
  // Without a name, check is as before: no tag.
  const plain = await u.call('POST', '/api/uploads/check', { files: [{ name: 'a.jpg', bytes: 10 }] });
  assert.equal(plain.status, 200);
  assert.equal(plain.json.tag, undefined);
});

test('a name the box uses is refused', async () => {
  const u = visitorBox();
  for (const name of ['Halloween', 'Upload', 'portrait']) {
    const r = await u.check(name);
    assert.equal(r.status, 400, name);
    assert.equal(r.json.error, 'That name is taken by the box. Try adding your last name.');
  }
});

test('a name with no letters or numbers is refused', async () => {
  const u = visitorBox();
  assert.equal((await u.check('   ')).json.error, 'Type your name first.');
  assert.equal((await u.check('!!!')).json.error, 'Use some letters or numbers in your name.');
});

test('each visitor upload is tagged with their name', async () => {
  const u = visitorBox();
  const r = await u.sendFor('Beach.JPG', 'aunt-sue', Buffer.alloc(2 * MB, 3));
  assert.equal(r.status, 200, r.body);
  assert.deepEqual(u.photos(), ['00001-beach.jpg']);
  assert.deepEqual(u.tags(), { 'photos/00001-beach.jpg': ['aunt-sue'] });
  assert.ok(u.logs.includes('Uploaded photos/00001-beach.jpg (2.0 MB) for aunt-sue'), u.logs.join('\n'));
  assert.equal(u.filtersChanged, 1, 'the player is told');
  // It plays: aunt-sue is a tag in use.
  assert.equal((await u.call('POST', '/api/show', { tags: ['aunt-sue'], until: 'cleared' })).status, 200);
});

test('a visitor upload with a tag the box uses is refused', async () => {
  const u = visitorBox();
  for (const tag of ['halloween', 'upload']) {
    const r = await u.sendFor('Beach.JPG', tag);
    assert.equal(r.status, 400);
    assert.equal(r.json.error, 'That name is taken by the box. Try adding your last name.');
  }
  assert.equal((await u.sendFor('Beach.JPG', 'Not A Tag')).status, 400);
  assert.deepEqual(u.photos(), []);
});

test('the visitor\'s pictures play until changed', async () => {
  const f = await visitFlow({ name: ' Aunt Sue ', files: [{ name: 'a.jpg', size: 5 }, { name: 'b.mp4', size: 9 }] });
  assert.equal(f.result, true);
  assert.deepEqual(f.calls, [
    ['check', ['a.jpg', 'b.mp4'], 'Aunt Sue'],
    ['remember', 'Aunt Sue'],
    ['upload', 'a.jpg', 'aunt-sue'],
    ['upload', 'b.mp4', 'aunt-sue'],
    ['play', 'aunt-sue', ['00003-a.jpg', '00004-b.mp4']],
  ]);
  assert.deepEqual(f.said.pop(), ['Done! Your pictures are on the TV now.', false]);
  // The box keeps just those two under aunt-sue and plays it until cleared.
  const u = visitorBox();
  const a = await u.sendFor('a.jpg', 'aunt-sue');
  const b = await u.sendFor('b.mp4', 'aunt-sue');
  assert.deepEqual([a.json.saved, b.json.saved], ['00001-a.jpg', '00002-b.mp4']);
  const played = await u.call('POST', '/api/visitor/play', { tag: 'aunt-sue', keep: [a.json.saved, b.json.saved] });
  assert.equal(played.status, 200, played.body);
  const o = JSON.parse(fs.readFileSync(u.root + '/override.json', 'utf8'));
  assert.deepEqual([o.tags, o.untilCleared], [['aunt-sue'], true]);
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
  u.put('00001-old.jpg', 5);
  u.put('00002-other.jpg', 5);
  fs.writeFileSync(u.root + '/tags.json', JSON.stringify({ tags: {
    'photos/00001-old.jpg': ['aunt-sue', 'favorites'], 'photos/00002-other.jpg': ['bob'] } }));
  const tag = (await u.check('Aunt Sue')).json.tag;
  const n1 = (await u.sendFor('new.jpg', tag)).json.saved;
  const n2 = (await u.sendFor('new2.jpg', tag)).json.saved;
  assert.deepEqual([n1, n2], ['00003-new.jpg', '00004-new2.jpg']);
  assert.ok(u.photos().includes('00001-old.jpg'), 'nothing old goes until the batch is done');
  const r = await u.call('POST', '/api/visitor/play', { tag, keep: [n1, n2] });
  assert.equal(r.status, 200, r.body);
  assert.deepEqual(u.photos(), ['00002-other.jpg', '00003-new.jpg', '00004-new2.jpg']);
  assert.deepEqual(u.tags(), {
    'photos/00002-other.jpg': ['bob'], 'photos/00003-new.jpg': ['aunt-sue'], 'photos/00004-new2.jpg': ['aunt-sue'],
  });
  assert.ok(u.logs.includes('Removed photos/00001-old.jpg (aunt-sue added new pictures)'), u.logs.join('\n'));
  assert.deepEqual(u.removed, [u.root + '/photos/00001-old.jpg'], 'taken off mpv first');
  const o = JSON.parse(fs.readFileSync(u.root + '/override.json', 'utf8'));
  assert.deepEqual([o.tags, o.untilCleared], [['aunt-sue'], true]);
});

test('the box keeps only a visitor\'s own new pictures', async () => {
  const u = visitorBox();
  u.put('00001-a.jpg', 5);
  u.put('00002-b.jpg', 5);
  fs.writeFileSync(u.root + '/tags.json', JSON.stringify({ tags: { 'photos/00001-a.jpg': ['aunt-sue'], 'photos/00002-b.jpg': ['bob'] } }));
  for (const body of [{ tag: 'aunt-sue', keep: ['00002-b.jpg'] }, { tag: 'aunt-sue', keep: [] }, { tag: 'aunt-sue' },
    { tag: 'aunt-sue', keep: ['missing.jpg'] }, { tag: 'halloween', keep: ['00001-a.jpg'] }, { keep: ['00001-a.jpg'] }]) {
    const r = await u.call('POST', '/api/visitor/play', body);
    assert.equal(r.status, 400, JSON.stringify(body));
  }
  assert.deepEqual(u.photos(), ['00001-a.jpg', '00002-b.jpg']);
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
  const up = await u.sendFor('a.jpg', 'aunt-sue');
  assert.equal((await u.call('POST', '/api/visitor/play', { tag: 'aunt-sue', keep: [up.json.saved] })).status, 200);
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
  waiting['/api/uploads/check']({ tag: 'aunt-sue' });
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
const MORNING = { name: 'Morning', anyOf: ['photos'], except: [], websites: WEATHER.websites, schedule: DAILY };

test('the website saves a website filter', async () => {
  const s = site({}, { filters: [], github: [] });
  const r = await save(s, [WEATHER, MORNING]);
  assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.deepEqual(JSON.parse(s.files[FILTERS]).filters, [WEATHER, MORNING]);
  // As the editor sends a filter of only websites (no tags ticked): saved without tags.
  const fromEditor = Object.assign({ anyOf: [], except: [] }, WEATHER);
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

test('the page saves a website that hides the address code', async () => {
  const s = site({}, { filters: [], github: [] });
  // As the editor sends it: the tick off on the second site is left out, as false would be.
  const r = await save(s, [{ name: 'Cafe', anyOf: [], except: [], websites: [SIGN_SITE, { url: NEWS_SITE.url, refreshMinutes: 1 }], schedule: [] }]);
  assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.deepEqual(JSON.parse(s.files[FILTERS]).filters, [CAFE]);
  assert.deepEqual((await s.call('GET', '/api/filters')).json.filters.find((f) => f.name === 'Cafe').websites, [SIGN_SITE, NEWS_SITE]);
  const page = (await s.call('GET', '/advanced')).body;
  assert.ok(page.includes("Hide the box\\'s QR code while this page shows") && page.includes('class="hide-code"'), 'the tick on each website row');
  const siteForm = page.slice(page.indexOf('function siteForm('), page.indexOf('function entryForm('));
  assert.ok(/\.hide-code'\)\.checked = site\.hideAddressCode === true/.test(siteForm), 'unticked unless the site hides the code');
  const sitesFrom = await pageFunction('sitesFrom');
  assert.deepEqual(JSON.parse(JSON.stringify(sitesFrom([['https://example.com/sign', '5', true], ['https://example.com/news', '', false]]))),
    [SIGN_SITE, NEWS_SITE]);
  const whatItShows = await pageFunction('whatItShows');
  assert.equal(whatItShows(CAFE),
    "Shows https://example.com/sign, refreshed every 5 minutes, without the box's QR code; https://example.com/news, refreshed every minute");
});

test("a website's hide setting is true or left out", async () => {
  const s = site({}, { filters: [], github: [] });
  const r = await save(s, [{ name: 'Cafe', websites: [{ url: 'https://example.com/sign', hideAddressCode: 'yes' }], schedule: [] }]);
  assert.equal(r.status, 400);
  assert.equal(r.json.error, 'Cafe: a website\'s "hideAddressCode" is true or left out.');
});

test("a GitHub filter edited to show only websites stays the box's edit", async () => {
  const s = site({}, { filters: [], github: JSON.parse(STARTING).filters });
  const theirs = JSON.parse(STARTING).filters.find((f) => f.name === 'Christmas');
  const edit = { name: 'Christmas', websites: [{ url: WEATHER_URL, refreshMinutes: 1 }], schedule: theirs.schedule, github: 'Christmas', edited: true };
  const r = await save(s, [edit]);
  assert.equal(r.status, 200, r.body);
  assert.deepEqual(JSON.parse(s.files[FILTERS]).filters[0],
    { name: 'Christmas', websites: [{ url: WEATHER_URL, refreshMinutes: 1 }], schedule: theirs.schedule, github: 'Christmas' });
  const listed = (await s.call('GET', '/api/filters')).json.filters.find((f) => f.name === 'Christmas');
  assert.deepEqual(listed.websites, [{ url: WEATHER_URL, refreshMinutes: 1 }], 'read as the box\'s edit, not GitHub\'s');
  assert.ok(!(listed.anyOf || []).length, 'with no tags');
  // Saved again as the page does, from what it was given: still the box's edit.
  const all = (await s.call('GET', '/api/filters')).json.filters;
  assert.equal((await save(s, all)).status, 200);
  assert.deepEqual(JSON.parse(s.files[FILTERS]).filters.find((f) => f.name === 'Christmas'),
    { name: 'Christmas', websites: [{ url: WEATHER_URL, refreshMinutes: 1 }], schedule: theirs.schedule, github: 'Christmas' });
});

test('the website plays a filter with websites together with other picks', async () => {
  const s = site({ photos: ['00001-a.jpg'] }, { filters: [WEATHER], github: JSON.parse(STARTING).filters, tags: { 'photos/00001-a.jpg': ['favorites'] } });
  const choices = (await s.call('GET', '/api/choices')).json;
  assert.ok(choices.tags.includes('favorites') && choices.filters.includes('Weather'), JSON.stringify(choices));
  assert.equal(choices.websites, undefined, 'no list of filters that play on their own');
  const r = await s.call('POST', '/api/show', { tags: ['favorites'], filters: ['Weather'] });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.deepEqual(s.override().filters, ['Weather']);
  assert.deepEqual(s.override().tags, ['favorites']);
  const pickWith = await pageFunction('pickWith');
  assert.deepEqual(Array.from(pickWith(['#favorites'], 'Weather')), ['#favorites', 'Weather'], 'Weather joins the picks');
  assert.deepEqual(Array.from(pickWith(['#favorites', 'Weather'], 'Weather')), ['#favorites'], 'tapping a pick unpicks it');
});

test('the page offers website filters', async () => {
  const page = (await site().call('GET', '/advanced')).body;
  assert.ok(!page.includes('<label>Shows</label>'), 'no choice between tags and a website');
  assert.ok(page.includes('<label>Websites</label>') && page.includes('Add a website'), 'a Websites list');
  assert.ok(page.includes('class="url"') && page.includes('Refresh every') && page.includes('class="refresh"'), 'an address and its refresh');
  const whatItShows = await pageFunction('whatItShows');
  assert.equal(whatItShows(MORNING),
    'Any of photos; shows https://example.com/weather, refreshed every 5 minutes; https://abcnews.go.com/, refreshed every minute');
  assert.equal(whatItShows({ name: 'W', websites: [{ url: 'https://example.com' }] }), 'Shows https://example.com, refreshed every minute');
  assert.equal(whatItShows({ name: 'W', website: { url: 'https://example.com' } }), 'Shows https://example.com, refreshed every minute');
  assert.equal(whatItShows({ name: 'K', anyOf: ['halloween'], except: ['scary'] }), 'Any of halloween, except scary');
  const sitesFrom = await pageFunction('sitesFrom');
  assert.deepEqual(JSON.parse(JSON.stringify(sitesFrom([['https://a.example', '5'], ['', '3'], [' https://b.example ', '']]))),
    [{ url: 'https://a.example', refreshMinutes: 5 }, { url: 'https://b.example', refreshMinutes: 1 }], 'rows with an address, in order');
  assertScriptCompiles(page);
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

const pageFilter = (name, page, more = {}) => ({ name, websites: [{ url: 'http://tvbox.local:8090/' + page + '/', refreshMinutes: 60 }], schedule: [{ from: '01-01', to: '12-31' }], off: true, ...more });
const madePage = async (s, name, more = {}) => (await s.call('POST', '/api/pages', { name, ...more })).json;

test('making a page makes its filter, turned off', async () => {
  const s = pageSite('10.0.0.25');
  const xmas = JSON.parse(STARTING).filters.filter((f) => f.name === 'Christmas');
  s.files[FILTERS] = JSON.stringify({ filters: [ownFilter('Late')] });
  s.files[GITHUB] = JSON.stringify({ filters: xmas });
  await madePage(s, 'mochi-cafe');
  assert.deepEqual(savedOn(s), [pageFilter('Mochi Cafe', 'mochi-cafe'), ownFilter('Late')]);
  assert.deepEqual((await s.call('GET', '/api/filters')).json.filters.map((f) => [f.name, f.off]), [['Mochi Cafe', true], ['Late', undefined], ['Christmas', undefined]]);
  assert.ok(s.logs.includes('Pages: made the filter Mochi Cafe for mochi-cafe, off.'), s.logs.join('\n'));
});

test("a new page's filter turned on plays all day", async () => {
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

test("a page's filter takes a name that is free", async () => {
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

test('a page made again keeps the filter it had', async () => {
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

test("a page is made while the filters can't be read", async () => {
  for (const text of ['not json', '{"filters": 3}']) {
    const s = pageSite('10.0.0.25');
    s.files[FILTERS] = text;
    const r = await s.call('POST', '/api/pages', { name: 'cafe' });
    assert.deepEqual([r.status, r.json.filter, s.files[FILTERS]], [201, undefined, text]);
    assert.ok(s.logs.some((l) => l.startsWith("WARNING: Pages: couldn't make a filter for cafe: ")), s.logs.join('\n'));
  }
});

test("a filter the box can't use doesn't stop a page's filter", async () => {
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
  for (const path of ['/', '/advanced']) {
    assert.equal(((await site().call('GET', path)).headers || {})['X-Frame-Options'], 'DENY', path);
  }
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
  assert.equal(s.files[FILTERS], before, 'the filters are unchanged');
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
  let daily = null; // the pages' daily check, run by hand
  global.setInterval = (fn, ms, ...rest) => { if (ms >= 3600 * 1000) daily = { fn, ms }; return real(fn, ms, ...rest); };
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
    assert.equal(daily && daily.ms, 24 * 3600 * 1000);
    daily.fn();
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

// The page's own Pages section and website form, run with stand-in elements
// and the real website `s` behind fetch. `yes` answers its questions, kept in `asked`.
async function pagesPage(s, yes = () => true) {
  const asked = [];
  const page = (await s.call('GET', '/advanced')).body;
  assertScriptCompiles(page);
  assert.ok(page.includes('<h2>Pages</h2>') && page.includes('id="pagelist"'), 'a Pages section');
  assert.ok(page.includes('\n  loadPages().catch('), 'loaded when the page opens');
  const from = page.indexOf('  let boxPages = [];');
  const code = page.slice(from, page.indexOf('async function loadFilters() {', from)) +
    page.slice(page.indexOf('function siteForm('), page.indexOf('function entryForm('));
  const els = { pagelist: { innerHTML: 'Loading…' }, 'page-note': {} };
  // An element whose parts are found by class, if its HTML has them.
  const element = () => {
    const parts = {};
    return {
      innerHTML: '', appendChild() {},
      querySelector(sel) {
        if (!this.innerHTML.includes('class="' + sel.slice(1) + '"')) return null;
        return parts[sel] || (parts[sel] = { value: '' });
      },
    };
  };
  const call = async (method, path, body) => { const r = await s.call(method, path, body); return Object.assign({ ok: r.status < 300 }, r.json); };
  const pure = {};
  for (const n of ['pagesHtml', 'versionText', 'boxPageChoice', 'boxPageAddress']) pure[n] = await pageFunction(n);
  const app = new Function('$', 'fetch', 'post', 'confirm', 'document', 'button', 'pagesHtml', 'versionText', 'boxPageChoice', 'boxPageAddress',
    code + '\nreturn { loadPages, siteForm };')(
    (id) => els[id], async (path) => ({ json: async () => (await s.call('GET', path)).json }),
    (path, body) => call('POST', path, body), (question) => { asked.push(question); return yes(); }, { createElement: element }, () => ({}),
    pure.pagesHtml, pure.versionText, pure.boxPageChoice, pure.boxPageAddress);
  await app.loadPages();
  // Taps a page's button of this class.
  app.tap = (cls, name, version) => els.pagelist.onclick({ target: { closest: () => ({ dataset: { page: name, version }, classList: { contains: (c) => c === cls } }) } });
  return Object.assign(app, { els, asked });
}

// A version of the page cafe, made by hand.
function versionOf(s, version, text = 'old') {
  const dir = pagesPath.join(s.root, '.versions/cafe', version);
  pagesFs.mkdirSync(dir, { recursive: true });
  pagesFs.writeFileSync(pagesPath.join(dir, 'index.html'), text);
}

test("the box's page lists its pages", async () => {
  const s = pageSite('10.0.0.25');
  await s.call('POST', '/api/pages', { name: 'cafe' });
  pagesFs.writeFileSync(pagesPath.join(s.root, 'cafe', 'index.html'), 'x'.repeat(1300));
  versionOf(s, '2026-12-20-09-30-00');
  const html = (await pagesPage(s)).els.pagelist.innerHTML;
  assert.ok(html.includes('href="http://10.0.0.25:8090/cafe/"'), html);
  assert.ok(html.includes('1 KB'), html);
  assert.ok(html.includes('data-page="cafe">Undo changes</button>') && html.includes('data-page="cafe">Remove</button>'), html);
  const noIp = pageSite(null);
  await noIp.call('POST', '/api/pages', { name: 'cafe' });
  assert.ok((await pagesPage(noIp)).els.pagelist.innerHTML.includes('href="http://tvbox.local:8090/cafe/"'), 'the name address with no IP');
  const sizeText = await pageFunction('sizeText');
  assert.deepEqual([0, 1300, 900 * 1024, 1024 * 1024 + 1, 5.25 * 1024 * 1024].map(sizeText), ['1 KB', '1 KB', '900 KB', '1.0 MB', '5.3 MB']);
});

test("the box's page says when there are no pages", async () => {
  assert.equal((await pagesPage(pageSite())).els.pagelist.innerHTML, 'No pages on this box.');
});

test('a page never changed has nothing to undo', async () => {
  const s = pageSite();
  await s.call('POST', '/api/pages', { name: 'cafe' });
  const html = (await pagesPage(s)).els.pagelist.innerHTML;
  assert.ok(html.includes('data-page="cafe">Remove</button>') && !html.includes('Undo changes'), html);
});

test("Undo changes offers a page's versions by when they were", async () => {
  const s = pageSite();
  await s.call('POST', '/api/pages', { name: 'cafe' });
  pagesFs.writeFileSync(pagesPath.join(s.root, 'cafe', 'index.html'), 'now');
  versionOf(s, '2026-12-22-11-01-17', 'Tuesday');
  versionOf(s, '2026-12-20-09-30-00', 'Sunday');
  let answer = false;
  const page = await pagesPage(s, () => answer);
  const offered = () => [...page.els.pagelist.innerHTML.matchAll(/data-version="([^"]*)">([^<]*)</g)].map((m) => m.slice(1));
  assert.deepEqual(offered(), [], 'only once tapped');
  await page.tap('undo-page', 'cafe');
  assert.deepEqual(offered(), [['2026-12-22-11-01-17', 'As it was before Tue, Dec 22, 11:01 AM'], ['2026-12-20-09-30-00', 'As it was before Sun, Dec 20, 9:30 AM']]);
  await page.tap('put-back', 'cafe', '2026-12-20-09-30-00'); // no
  assert.deepEqual(page.asked, ['Put cafe back to how it was before Sun, Dec 20, 9:30 AM?']);
  assert.equal(pagesFs.readFileSync(pagesPath.join(s.root, 'cafe/index.html'), 'utf8'), 'now');
  answer = true;
  await page.tap('put-back', 'cafe', '2026-12-20-09-30-00');
  assert.equal(pagesFs.readFileSync(pagesPath.join(s.root, 'cafe/index.html'), 'utf8'), 'Sunday');
  assert.equal(page.els['page-note'].textContent, 'cafe is back to how it was before Sun, Dec 20, 9:30 AM.');
  assert.deepEqual(offered(), [], 'the list closes');
  const versionText = await pageFunction('versionText');
  assert.equal(versionText('2026-12-22-00-05-00'), 'Tue, Dec 22, 12:05 AM');
  assert.equal(versionText('2026-12-22-12-05-00-2'), 'Tue, Dec 22, 12:05 PM (2)');
});

test("the box's page offers a removed page back", async () => {
  const s = pageSite();
  await s.call('POST', '/api/pages', { name: 'cafe' });
  pagesFs.writeFileSync(pagesPath.join(s.root, 'cafe', 'index.html'), 'the sign');
  let answer = false;
  const page = await pagesPage(s, () => answer);
  await page.tap('remove-page', 'cafe'); // no
  assert.deepEqual(page.asked, ['Remove the page cafe? You can bring it back for 30 days.']);
  assert.equal((await s.call('GET', '/api/pages')).json.length, 1);
  answer = true;
  await page.tap('remove-page', 'cafe');
  assert.equal(page.els['page-note'].textContent, 'Removed the page cafe.');
  const html = page.els.pagelist.innerHTML;
  assert.ok(html.startsWith('No pages on this box.'), html);
  assert.ok(html.includes('cafe') && html.includes('data-version="2026-12-22-11-01-17">Bring back</button>'), html);
  await page.tap('bring-back', 'cafe', '2026-12-22-11-01-17');
  assert.equal((await s.call('GET', '/api/pages')).json[0].name, 'cafe');
  assert.ok(!page.els.pagelist.innerHTML.includes('Bring back'));
});

test('picking a page on the box fills in its address', async () => {
  const s = pageSite();
  await s.call('POST', '/api/pages', { name: 'cafe' });
  const form = (await pagesPage(s)).siteForm({ url: '', refreshMinutes: 60 });
  assert.ok(form.innerHTML.includes('Page on this box') && form.innerHTML.includes('<option value="cafe">cafe</option>'), form.innerHTML);
  const pick = form.querySelector('.box-page');
  pick.value = 'cafe';
  pick.onchange();
  const url = form.querySelector('.url').value;
  assert.equal(url, 'http://tvbox.local:8090/cafe/');
  const sitesFrom = await pageFunction('sitesFrom');
  const websites = JSON.parse(JSON.stringify(sitesFrom([[url, form.querySelector('.refresh').value, false]])));
  const r = await save(s, [{ name: 'Cafe', anyOf: [], except: [], websites, schedule: [] }]);
  assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.deepEqual(JSON.parse(s.files[FILTERS]).filters[0].websites, [{ url: 'http://tvbox.local:8090/cafe/', refreshMinutes: 60 }]);
});

test('the editor has no page list when the box has no pages', async () => {
  const form = (await pagesPage(pageSite())).siteForm({ url: '' });
  assert.equal(form.querySelector('.box-page'), null);
  assert.ok(form.querySelector('.url'), 'only the address box');
});

(async () => {
  for (const [name, fn] of tests) {
    try { await fn(); passed++; } catch (e) { console.error('FAIL: ' + name + '\n  ' + e.message); process.exitCode = 1; }
  }
  console.log(passed + ' passed' + (process.exitCode ? ', some FAILED' : ''));
})();
