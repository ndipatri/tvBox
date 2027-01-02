// Tests for the chat's settings and the key screen as a person uses them on a
// phone (chat-phone.js), run with Node:
//   node scheduler/tests/chat-app-settings.test.js
'use strict';
const assert = require('assert');
const { suite, TEXT } = require('./chat-phone.js');
const { KEY, PIN } = require('./chat-box.js');

const { test, run } = suite();
const OTHER = 'sk-ant-other-5678';
const LIMIT = 'The most to spend a day, in dollars';
const COUNT = 'Questions to make suggestions from';
const WRONG = 'That isn\'t the PIN. The box\'s owner has it.';
const REFUSED = 'Anthropic no longer accepts the box\'s key.';
const SETTINGS = { calls: [['change_settings', {}]] };
const TAKE_OFF = { calls: [['change_settings', { show: 'take_off' }]] };
const setupIn = (chat) => JSON.parse(chat.text('chat.json'));
const stored = (page) => page.tab.js('JSON.stringify([Object.entries(localStorage), Object.entries(sessionStorage)])');

test('the settings are changed in the chat', (use) => use([SETTINGS], async (chat) => {
  const page = await chat.asked({}, 'Change the model');
  await page.shows('The chat\'s settings');
  assert.deepEqual([await page.holds(LIMIT), await page.holds(COUNT), await page.holds('A new key'), await page.holds('PIN')], ['2', '50', '', '']);
  assert.ok(!(await page.texts()).some((t) => /what you fill in goes to the AI/.test(t)));
  await page.type(LIMIT, '7.5');
  await page.type(COUNT, '20');
  // A wrong PIN is refused on the form, which keeps the rest.
  await page.type('PIN', '1111');
  await page.tap('Save');
  await page.shows(WRONG);
  await page.until('it is on the screen, above the field to ask in', async () => {
    const said = await (await page.find('StaticText', WRONG)).at();
    const ask = await (await page.field(TEXT)).at();
    return said.y > 60 && said.bottom <= ask.y;
  });
  assert.deepEqual([await page.holds(LIMIT), await page.holds('PIN')], ['7.5', '']);
  assert.equal(setupIn(chat).limit, 2);
  await page.type('PIN', PIN);
  await page.tap('Save');
  await page.shows('Saved: the daily limit is now $7.50 and suggestions are now made from the last 20 questions.');
  await page.isGone('The chat\'s settings');
  assert.deepEqual([setupIn(chat).limit, setupIn(chat).questions, setupIn(chat).key], [7.5, 20, KEY]);
}));

test('another model is picked in the settings', (use) => use([SETTINGS], async (chat) => {
  const page = await chat.asked({}, 'Change the model');
  await page.tapThing(await page.find(['radio', 'checkbox', 'button'], /Claude Haiku 5\.5$/));
  await page.type('PIN', PIN);
  await page.tap('Save');
  await page.shows('Saved: the model is now Claude Haiku 5.5. This is a new conversation.');
  assert.ok(!(await page.has('Change the model')));
  assert.equal(setupIn(chat).model, 'claude-haiku-5-5');
}));

test('settings change only what was changed in the form', (use) => use([SETTINGS], async (chat) => {
  const page = await chat.asked({}, 'Change the settings');
  assert.equal((await chat.change({ limit: 5 })).status, 200);
  await page.type(COUNT, '20');
  await page.type('PIN', PIN);
  await page.tap('Save');
  await page.shows('Saved: suggestions are now made from the last 20 questions.');
  assert.deepEqual([setupIn(chat).limit, setupIn(chat).questions], [5, 20]);
}));

test('a settings\' form keeps no secret', (use) => use([SETTINGS], async (chat) => {
  const page = await chat.asked({}, 'Change the settings');
  await page.type(LIMIT, '9');
  await page.type('A new key', OTHER);
  await page.type('PIN', PIN);
  const before = await stored(page);
  assert.ok(before.includes('"9"') || before.includes('\\"9\\"'), before);
  for (const secret of [OTHER, PIN]) assert.ok(!before.includes(secret));
  await page.tab.reload();
  await page.shows('The chat\'s settings');
  assert.deepEqual([await page.holds(LIMIT), await page.holds('A new key'), await page.holds('PIN')], ['9', '', '']);
  // Nor once it was sent, and refused.
  await page.type('A new key', OTHER);
  await page.type('PIN', '1111');
  await page.tap('Save');
  await page.shows(WRONG);
  assert.deepEqual([await page.holds('A new key'), await page.holds('PIN')], ['', '']);
  const after = await stored(page);
  for (const secret of [OTHER, '1111']) assert.ok(!after.includes(secret));
}));

test('the page says the chat was taken off', (use) => use([TAKE_OFF], async (chat) => {
  const page = await chat.asked({}, 'Take the chat off this box');
  await page.shows('Take the chat off this box?');
  await page.type('PIN', PIN);
  await page.tap('Take it off');
  await page.until('the key screen is there', async () => (await page.on()) === 'setup');
  await page.shows('The chat is off. Delete the key at Anthropic too: it works until you do.');
  assert.ok(!chat.on('chat.json'));
}));

test('the settings that are closed change nothing', (use) => use([TAKE_OFF], async (chat) => {
  const page = await chat.asked({}, 'Take the chat off this box');
  await page.type('PIN', '1111');
  await page.tap('Take it off');
  await page.shows(WRONG);
  await page.tap('Not now');
  await page.isGone('Take the chat off this box?');
  assert.ok(chat.on('chat.json'));
  assert.equal(await page.on(), 'talk');
}));

test('a refused key brings the key screen to every phone', (use) => use([{ words: 'Hi.' }, { trouble: 'key' }], async (chat) => {
  const page = await chat.asked({}, 'Hello');
  const other = await chat.page({ new: true });
  chat.ai.state.check = 'key';
  await page.ask('Play Christmas');
  await page.until('the key screen is there', async () => (await page.on()) === 'setup');
  await page.shows(REFUSED + ' Put in a new one.');
  await other.wake();
  await other.until('the key screen is there', async () => (await other.on()) === 'setup');
  // The same key is refused, and another one brings the chat back to both.
  chat.ai.state.check = (key) => (key === OTHER ? null : 'key');
  for (const [key, says] of [[KEY, 'Anthropic didn\'t accept that key. Copy it again, all of it.'], [OTHER, '']]) {
    await page.type('The key', key);
    await page.type('PIN', PIN);
    await page.tap('Set up the chat');
    if (says) await page.shows(says);
  }
  await page.until('the chat is there', async () => (await page.on()) === 'talk');
  await other.wake();
  await other.until('the chat is there', async () => (await other.on()) === 'talk');
  assert.equal(setupIn(chat).key, OTHER);
}));

test('a wrong PIN on the key screen keeps what was typed', (use) => use([], async (chat) => {
  const page = await chat.page({ new: true });
  await page.type('The key', KEY);
  await page.type('PIN', '1111');
  await page.tap('Set up the chat');
  await page.shows(WRONG);
  assert.ok(!chat.on('chat.json'));
  await page.type('PIN', PIN);
  await page.tap('Set up the chat');
  await page.until('the chat is there', async () => (await page.on()) === 'talk');
  assert.equal(setupIn(chat).key, KEY);
}));

run();
