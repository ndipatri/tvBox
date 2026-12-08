// Tests for the time and weather strip's text and placement
// (scheduler/overlay.js), run with Node:
//   node scheduler/tests/overlay.test.js
'use strict';
const assert = require('assert');
const { skyFor, stripLines, stripPlacement, stripEvent, splitPlace, pickPlace, placeLabel } = require('../overlay.js');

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
  const event = stripEvent(['7:42 PM', '☂ 40° Rain · H 45° L 31°'], { x: 24, y: 1056, frz: 0, size: 54 });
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

test('the strip sits bottom-left however the TV faces', () => {
  const corner = (d) => { const p = stripPlacement(d, 1920, 1080); return [p.x, p.y, p.frz]; };
  assert.deepEqual(corner(0), [24, 1056, 0]); // bottom-left, upright
  assert.deepEqual(corner(90), [24, 24, 270]); // top-left
  assert.deepEqual(corner(180), [1896, 24, 180]); // top-right
  assert.deepEqual(corner(270), [1896, 1056, 90]); // bottom-right
  // Anchored at its bottom-left, turned with the picture, never wrapped.
  const event = stripEvent(['7:42 PM'], stripPlacement(270, 1920, 1080));
  assert.ok(event.startsWith('{\\an1\\pos(1896,1056)\\frz90\\q2\\fs42'), event);
});

test('the strip text is sized to the viewer\'s width', () => {
  assert.deepEqual([90, 270, 0, 180].map((d) => stripPlacement(d, 1920, 1080).size), [42, 42, 54, 54]);
});

test('the strip lets the picture through', () => {
  // No box behind it (mpv.js); the text, icon, outline and shadow are at
  // 50% alpha (&H80&), the icon's colour change keeping it.
  const { mpvArgs } = require('../mpv.js');
  const args = mpvArgs(require('../config.js').box, require('../config.js'));
  assert.ok(!args.some((a) => a.includes('background-box') || a.startsWith('--osd-back-color')), args.join(' '));
  const event = stripEvent(['7:42 PM', '⛅ 38° Partly cloudy'], stripPlacement(0, 1920, 1080));
  assert.ok(event.includes('\\1a&H80&\\3a&H80&\\4a&H80&'), event);
  assert.ok(!/\\[134]a&H(?!80)/.test(event), 'nothing drawn at another alpha: ' + event);
});

test('a place typed with a state is split for the lookup', () => {
  assert.deepEqual(splitPlace('Bryn Mawr, PA'), { name: 'Bryn Mawr', within: 'PA' });
  assert.deepEqual(splitPlace(' 19010 '), { name: '19010', within: '' });
  const r = [
    { name: 'Bryn Mawr', admin1: 'California', country: 'United States', country_code: 'US', latitude: 34, longitude: -117 },
    { name: 'Bryn Mawr', admin1: 'Pennsylvania', country: 'United States', country_code: 'US', latitude: 40.02, longitude: -75.32 },
  ];
  assert.equal(pickPlace(r, 'pennsylvania').region, 'Pennsylvania');
  assert.equal(pickPlace(r, '').region, 'California');
  assert.equal(pickPlace(r, 'Ohio'), null);
  assert.equal(placeLabel(pickPlace(r, 'PA')), 'Bryn Mawr, Pennsylvania');
});

(async () => {
  for (const [name, fn] of tests) {
    try { await fn(); passed++; } catch (e) { console.error('FAIL: ' + name + '\n  ' + e.message); process.exitCode = 1; }
  }
  console.log(passed + ' passed' + (process.exitCode ? ', some FAILED' : ''));
})();
