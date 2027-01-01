// Tests for the time and weather strip's text and placement
// (scheduler/overlay.js), run with Node:
//   node scheduler/tests/overlay.test.js
'use strict';
const assert = require('assert');
const { skyFor, stripLines, stripPlacement, stripEvent, splitPlace, pickPlace, placeLabel } = require('../overlay.js');
const { uprightSize } = require('../screen.js');

let passed = 0;
const tests = [];
function test(name, fn) { tests.push([name, fn]); }

const at = (h, m, day = 8) => new Date(2026, 11, day, h, m);
const weather = (fetchedAt, more = {}) => Object.assign({ temp: 38.4, code: 2, high: 44.6, low: 31.2, fetchedAt: +fetchedAt }, more);

test('the strip reads the time, then the icon, temperature, sky, high and low', () => {
  assert.deepEqual(stripLines(at(19, 42), weather(at(19, 30))), ['7:42 PM', '⛅ 38° Partly cloudy · H 45° L 31°']);
  // Midnight and noon in 12-hour form.
  assert.equal(stripLines(at(0, 5), null)[0], '12:05 AM');
  assert.equal(stripLines(at(12, 0), null)[0], '12:00 PM');
});

test('the strip names the sky and its icon from the weather code', () => {
  const named = [0, 3, 48, 63, 75, 81, 86, 95].map((c) => { const s = skyFor(c); return [s.sky, s.icon, s.colour]; });
  assert.deepEqual(named, [
    ['Clear', '☀', '#FFD700'],
    ['Cloudy', '☁', '#D0D0D0'],
    ['Fog', '☁', '#A0A0A0'],
    ['Rain', '☂', '#7EC8FF'],
    ['Snow', '❄', '#FFFFFF'],
    ['Showers', '☂', '#7EC8FF'],
    ['Snow showers', '❄', '#FFFFFF'],
    ['Thunderstorms', '⚡', '#FFD700'],
  ]);
  assert.deepEqual([1, 2, 45, 51, 57, 61, 67, 71, 77, 80, 82, 85, 96, 99].map((c) => skyFor(c).sky), [
    'Mostly clear', 'Partly cloudy', 'Fog', 'Drizzle', 'Drizzle', 'Rain', 'Rain', 'Snow', 'Snow', 'Showers', 'Showers',
    'Snow showers', 'Thunderstorms', 'Thunderstorms',
  ]);
  // The icon is drawn in its colour (ASS colours are BGR), the rest in white.
  const event = stripEvent(['7:42 PM', '☂ 40° Rain · H 45° L 31°'], { x: 24, y: 1056, size: 54 });
  assert.ok(event.includes('7:42 PM\\N{\\c&HFFC87E&}☂{\\c&HFFFFFF&} 40° Rain'), event);
});

test('an unknown weather code leaves out the sky and icon', () => {
  assert.equal(skyFor(7), null);
  assert.deepEqual(stripLines(at(19, 42), weather(at(19, 30), { temp: 38, code: 7, high: 45, low: 31 })), ['7:42 PM', '38° · H 45° L 31°']);
});

test('the strip shows only the time before any weather arrives', () => {
  assert.deepEqual(stripLines(at(19, 42), null), ['7:42 PM']);
});

test('yesterday\'s high and low are not shown after midnight', () => {
  const w = weather(at(23, 0), { temp: 33, code: 3, high: 45, low: 31 });
  assert.deepEqual(stripLines(at(0, 30, 9), w), ['12:30 AM', '☁ 33° Cloudy']);
});

// Where the strip goes on a 1920x1080 panel turned `degrees`.
const placed = (degrees) => {
  const { width, height } = uprightSize({ width: 1920, height: 1080 }, degrees);
  return Object.assign({ height }, stripPlacement(width, height));
};

test('the strip sits bottom-left however the TV faces', () => {
  // The whole screen is turned, so the corner is the same one each time.
  assert.deepEqual([0, 90, 180, 270].map(placed).map((p) => [p.x, p.height - p.y]), [[24, 24], [24, 24], [24, 24], [24, 24]]);
  // Anchored at its bottom-left, upright, never wrapped.
  const event = stripEvent(['7:42 PM'], placed(270));
  assert.ok(event.startsWith('{\\an1\\pos(24,1896)\\q2\\fs42'), event);
});

test('the strip text is sized to the viewer\'s width', () => {
  assert.deepEqual([90, 270, 0, 180].map((d) => placed(d).size), [42, 42, 54, 54]);
});

test('the strip lets the picture through', () => {
  // No box behind it (mpv.js); the text, icon, outline and shadow are at
  // 50% alpha (&H80&), the icon's colour change keeping it.
  const { mpvArgs } = require('../mpv.js');
  const args = mpvArgs(require('../config.js').box, require('../config.js'));
  assert.ok(!args.some((a) => a.includes('background-box') || a.startsWith('--osd-back-color')), args.join(' '));
  const event = stripEvent(['7:42 PM', '⛅ 38° Partly cloudy'], stripPlacement(1920, 1080));
  assert.ok(event.includes('\\1a&H80&\\3a&H80&\\4a&H80&'), event);
  assert.ok(!/\\[134]a&H(?!80)/.test(event), 'nothing drawn at another alpha: ' + event);
});

test('a place typed with a state is split for the lookup', () => {
  assert.deepEqual(splitPlace('Portland, OR'), { name: 'Portland', within: 'OR' });
  assert.deepEqual(splitPlace(' 97201 '), { name: '97201', within: '' });
  const r = [
    { name: 'Portland', admin1: 'Maine', country: 'United States', country_code: 'US', latitude: 43.66, longitude: -70.26 },
    { name: 'Portland', admin1: 'Oregon', country: 'United States', country_code: 'US', latitude: 45.52, longitude: -122.68 },
  ];
  assert.equal(pickPlace(r, 'oregon').region, 'Oregon');
  assert.equal(pickPlace(r, '').region, 'Maine');
  assert.equal(pickPlace(r, 'Ohio'), null);
  assert.equal(placeLabel(pickPlace(r, 'OR')), 'Portland, Oregon');
});

(async () => {
  for (const [name, fn] of tests) {
    try { await fn(); passed++; } catch (e) { console.error('FAIL: ' + name + '\n  ' + e.message); process.exitCode = 1; }
  }
  console.log(passed + ' passed' + (process.exitCode ? ', some FAILED' : ''));
})();
