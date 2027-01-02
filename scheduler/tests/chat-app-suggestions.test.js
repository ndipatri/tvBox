// Tests for the suggestions above the chat's field, on a phone (chat-phone.js),
// run with Node: node scheduler/tests/chat-app-suggestions.test.js
'use strict';
const assert = require('assert');
const { suite, TEXT } = require('./chat-phone.js');
const { nap } = require('./browser.js');
const { OPUS, KEY, MONDAY, held, formOf, NAME, words, last, BEACH } = require('./chat-box.js');

const { test, run } = suite();
const TWO = ['Change the decaf grind size', 'Play Christmas'];
const LONG = ['First', 'Second', 'Third', 'Fourth', 'Fifth'].map((n) => (n + ' suggestion, with as many letters in it as it may have, all of').slice(0, 59) + '.');
const withSuggestions = (suggestions) => ({ files: {
  'chat.json': JSON.stringify({ provider: 'anthropic', model: OPUS.id, key: KEY, limit: 2 }),
  'chat-suggestions.json': JSON.stringify({ suggestions, sent: '2026-12-01T00:00:00.000Z' }),
} });
const offered = async (page, from = TWO) => (await page.buttons()).map((b) => b.name).filter((n) => from.includes(n));
const offers = (page, wanted, from) => page.until('it offers ' + (wanted.join(', ') || 'nothing'), async () => JSON.stringify(await offered(page, from)) === JSON.stringify(wanted));
const askedOf = (chat) => chat.text('chat-log/' + MONDAY + '.jsonl').split('\n').filter(Boolean).map((l) => JSON.parse(l)).filter((l) => l.asked).map((l) => [l.asked, l.text]);

// Once something was said: one beside the other, right above the field.
async function inOneRow(page, names) {
  const [row] = await page.all('group', 'Suggestions');
  const over = await row.at();
  const field = await (await page.field(TEXT)).at();
  assert.ok(over.bottom <= field.y && over.bottom - over.y <= 72, 'one row above the field: ' + JSON.stringify(over));
  const at = await Promise.all(names.map(async (n) => (await page.find('button', n)).at()));
  for (const a of at) assert.ok(Math.abs(a.middle.y - at[0].middle.y) < 2, JSON.stringify(at));
}
// A finger that moves sideways, from one x to another, and rests before it lifts.
async function swipe(page, from, to, y) {
  const at = (type, x) => page.tab.ask('Input.dispatchTouchEvent', { type, touchPoints: x === undefined ? [] : [{ x, y }] });
  await at('touchStart', from);
  for (let i = 1; i <= 8; i++) { await at('touchMove', from + ((to - from) * i) / 8); await nap(16); }
  await nap(120);
  await at('touchMove', to);
  await at('touchEnd');
  await nap(300);
}
// Before anything is said: all in sight.
const inBlock = (page) => page.until('they are all in sight, not in a row', async () => !(await page.all('group', 'Suggestions')).length);
// As a finger does where the button is, without scrolling to it.
async function tapInRow(page, name) {
  const { middle } = await (await page.find('button', name)).at();
  await page.tab.touch(middle.x, middle.y);
}

test('suggestions are there when the chat is opened', (use) => use([], async (chat) => {
  const page = await chat.page({ new: true });
  await offers(page, TWO);
  const field = await (await page.field(TEXT)).at();
  for (const name of TWO) {
    const at = await (await page.find('button', name)).at();
    assert.ok(at.bottom <= field.y && at.height >= 44, name + ' is above the field, and easy to tap: ' + JSON.stringify(at));
  }
  assert.equal(chat.ai.sent.length, 0);
  assert.deepEqual(page.tab.errors, []);
}, withSuggestions(TWO)));

test('suggestions make room for the conversation', (use) => use([], async (chat) => {
  const page = await chat.page({ new: true });
  await offers(page, TWO);
  await page.type(TEXT, 'Hel');
  await offers(page, []);
  await page.type(TEXT, '');
  await offers(page, TWO);
  await page.ask('Hello');
  await page.shows('Done.');
  await offers(page, TWO);
  await inOneRow(page, TWO);
  await page.type(TEXT, 'Hel');
  await offers(page, []);
  await page.type(TEXT, '');
  await offers(page, TWO);
  await page.tap('Start again');
  await offers(page, TWO);
  await inBlock(page);
}, withSuggestions(TWO)));

const LINES = Array.from({ length: 60 }, (_, i) => 'Line ' + (i + 1) + '.').join('\n\n');
test('suggestions are there on every turn', (use) => use([{ words: LINES + '\n\nThe first end.' }, { words: LINES + '\n\nThe second end.' }], async (chat) => {
  const page = await chat.page({ new: true });
  await page.tap(TWO[0]);
  for (const [end, next] of [['The first end.', TWO[1]], ['The second end.', null]]) {
    await page.until('the answer is there', async () => (await page.all('StaticText')).some((x) => x.name.includes(end)));
    await page.until('its end is in sight: there is nothing further down', async () => {
      const before = await page.tab.picture();
      await page.tab.wheel(1000);
      await nap(300);
      return before.equals(await page.tab.picture());
    });
    await offers(page, TWO);
    await inOneRow(page, TWO);
    if (next) await tapInRow(page, next);
  }
  assert.deepEqual(askedOf(chat), TWO.map((t) => ['suggestion', t]));
  assert.deepEqual(page.tab.errors, []);
}, withSuggestions(TWO)));

test('suggestions wait while the box works', (use) => {
  const gate = held();
  const steps = [{ words: 'Hi.' }, gate.promise, { words: 'Third.' }];
  return use(() => steps.shift(), async (chat) => {
    const page = await chat.page({ new: true });
    await page.ask('Hello');
    await page.shows('Hi.');
    await offers(page, TWO);
    const before = await (await page.find('button', TWO[1])).at();
    await page.ask('Something slow');
    await page.until('they are off', async () => (await page.all('button', TWO[1])).length && await page.isOff(TWO[1]));
    const now = await (await page.find('button', TWO[1])).at();
    assert.ok(Math.abs(now.x - before.x) < 1, 'in its place');
    await tapInRow(page, TWO[1]);
    await nap(300);
    assert.equal(askedOf(chat).length, 2);
    gate.go({ words: 'At last.' });
    await page.shows('At last.');
    await page.until('they can be tapped', async () => !(await page.isOff(TWO[1])));
    await tapInRow(page, TWO[1]);
    await page.shows('Third.');
  }, withSuggestions(TWO));
});

test('suggestions make room for a question of the box', (use) => use([{ calls: [BEACH] }, { words: 'It is gone.' }], async (chat) => {
  const page = await chat.page({ new: true });
  await page.ask('Delete the beach photo');
  await page.find('button', 'Yes');
  assert.deepEqual(await offered(page), []);
  await page.until('it can be answered', async () => !(await page.isOff('No')));
  await page.tap('No');
  await offers(page, TWO);
}, withSuggestions(TWO)));

test('the last suggestion in the row can be reached', (use) => use([{ words: 'Hi.' }], async (chat) => {
  const page = await chat.page({ new: true, size: { width: 320, height: 568 } });
  await page.ask('Hello');
  await page.shows('Hi.');
  for (const name of LONG) {
    const at = await page.until(name + ' is on the screen whole', async () => {
      const [thing] = await page.all('button', name);
      const is = thing && await thing.at();
      if (is && is.x >= 0 && is.right <= 320 && is.right - is.x >= 270) return is; // what is cut off at the edge is narrower
      const row = await (await page.find('group', 'Suggestions')).at();
      const y = (row.y + row.bottom) / 2;
      // By as much as it is off, and back when it went too far.
      const by = !is || is.x > 0 ? Math.min(150, Math.max(40, is ? is.x : 0)) : -60;
      await swipe(page, 160 + by / 2, 160 - by / 2, y);
      return false;
    });
    assert.ok(at.height >= 44 && at.bottom <= (await (await page.field(TEXT)).at()).y, JSON.stringify(at));
  }
  assert.equal(askedOf(chat).length, 1, 'a swipe asks nothing');
  await tapInRow(page, LONG[4]);
  await page.shows('Done.');
  assert.equal(askedOf(chat)[1][1], LONG[4]);
}, withSuggestions(LONG)));

test('suggestions make room for a form', (use) => use([{ calls: [formOf([NAME])] }], async (chat) => {
  const page = await chat.page({ new: true });
  await page.ask('A form');
  await page.field('Coffee');
  assert.deepEqual(await offered(page), []);
}, withSuggestions(TWO)));

const NEW = ['Show me the photos'];
test('suggestions don\'t change while they are looked at', (use) => use((read) => (read.tools.length === 1 ? { calls: [['show_suggestions', { suggestions: NEW }]] } : { words: 'Done.' }), async (chat) => {
  const page = await chat.page({ new: true });
  await offers(page, TWO);
  const asks = chat.phone();
  for (const n of [1, 2, 3, 4, 5]) await chat.said(asks, 'Question ' + n);
  await chat.later(10);
  assert.deepEqual(JSON.parse(chat.text('chat-suggestions.json')).suggestions, NEW);
  await page.wake();
  await nap(300);
  assert.deepEqual(await offered(page, [...TWO, ...NEW]), TWO);
  const other = await chat.page({ new: true });
  await offers(other, NEW, [...TWO, ...NEW]);
}, withSuggestions(TWO)));

test('long suggestions fit a small phone', (use) => use([], async (chat) => {
  const page = await chat.page({ new: true, size: { width: 320, height: 568 } });
  await offers(page, LONG, LONG);
  const inside = async (thing) => {
    const at = await thing.at();
    assert.ok(at.x >= 0 && at.right <= 320 && at.y >= 0 && at.bottom <= 568, thing.name + ' is on the screen: ' + JSON.stringify(at));
    return at;
  };
  // The last ones are nearest the field. Those that don't fit are a small scroll away.
  for (const name of [...LONG].reverse()) {
    const thing = await page.find('button', name);
    await page.reach(thing);
    await page.until(name + ' is there whole', async () => (await thing.at()).height >= 44 || page.tab.wheel(-40).then(() => false));
    assert.ok((await inside(thing)).height >= 44, name + ' is easy to tap');
  }
  await inside(await page.find('button', 'Ask'));
  await inside(await page.field(TEXT));
  // With the keyboard up there is less room, and each can still be reached.
  await page.keyboard(true);
  await page.type(TEXT, 'Hel');
  await offers(page, [], LONG);
  await page.type(TEXT, '');
  await page.until('the nearest is in sight', async () => {
    const [nearest] = await page.all('button', LONG[4]);
    const at = nearest && await nearest.at();
    return at && Math.min(at.bottom, (await (await page.field(TEXT)).at()).y) - at.y >= 24; // there is little more room
  });
  await page.tap(LONG[4]);
  await page.shows('Done.');
  assert.equal(words(await chat.talk(page.pass))[0], LONG[4]);
}, withSuggestions(LONG)));

test('a tapped suggestion is asked', (use) => use([{ words: 'To what?' }], async (chat) => {
  const page = await chat.page({ new: true });
  await page.tap(TWO[0]);
  await page.shows('To what?');
  await page.shows(TWO[0]);
  assert.equal(await page.holds(TEXT), '');
  assert.ok(chat.ai.sent[0].read.turns[0].said.endsWith('\n' + TWO[0]));
  assert.deepEqual(askedOf(chat), [['suggestion', TWO[0]]]);
}, withSuggestions(TWO)));

const BUSY = 'The box is busy with another request. Try again in a moment.';
test('a suggestion that can\'t be asked isn\'t lost', (use) => {
  const gate = held();
  return use((read) => (/Something slow/.test(read.turns[0].said) ? gate.promise : { words: 'Done.' }), async (chat) => {
    const page = await chat.page({ new: true });
    await chat.ask(chat.phone(), 'Something slow');
    await page.tap(TWO[0]);
    await page.shows(BUSY);
    assert.equal(await page.holds(TEXT), TWO[0]);
    gate.go({ words: 'Done.' });
  }, withSuggestions(TWO));
});

test('a tap on an old page still counts as a tap', (use, browser) => {
  let gate = held();
  return use((read) => (/Something slow/.test(read.turns.at(-1).said) ? gate.promise : { words: 'Done.' }), async (chat) => {
    const page = await chat.page({ new: true });
    await offers(page, TWO);
    await chat.box.again();
    browser.lead(Number(new URL(chat.box.site).port));
    chat.clock.ms += 2 * 60 * 60000;
    const other = chat.phone();
    await chat.ask(other, 'Something slow');
    await page.tap(TWO[0]);
    await page.shows(BUSY);
    gate.go({ words: 'Done.' });
    await chat.rest(other);
    await page.tap('Ask');
    await page.until('it is asked', async () => last(await chat.talk(page.pass)) === 'Done.');
    assert.deepEqual(askedOf(chat), [['typed', 'Something slow'], ['suggestion', TWO[0]]]);
    // Words that were changed are the person's own.
    await page.tap('Start again');
    await inBlock(page);
    await offers(page, TWO);
    gate = held();
    await chat.ask(other, 'Something slow');
    await page.tap(TWO[1]);
    await page.shows(BUSY);
    gate.go({ words: 'Done.' });
    await chat.rest(other);
    await page.type(TEXT, 'Play');
    await page.type(TEXT, TWO[1]);
    await page.tap('Ask');
    await page.until('it is asked', () => askedOf(chat).length === 4);
    assert.deepEqual(askedOf(chat)[3], ['typed', TWO[1]]);
  }, withSuggestions(TWO));
});

run();
