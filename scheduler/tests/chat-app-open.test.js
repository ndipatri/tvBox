// Tests for opening the chat's page, setting it up and taking it off, on a phone
// (chat-phone.js), run with Node: node scheduler/tests/chat-app-open.test.js
'use strict';
const assert = require('assert');
const { suite, TEXT } = require('./chat-phone.js');
const { KEY, BEACH, BEACH_ASK, SEE } = require('./chat-box.js');

const { test, run } = suite();

const setUpIsShown = (page) => page.until('it can be set up', async () => (await page.all('heading', 'Set up the chat')).length > 0);

test('an old page goes to the chat that was set up meanwhile', (use) => use([], async (chat) => {
  const [woken, tapped] = [await chat.page({ new: true }), await chat.page({ new: true })];
  await chat.ready({ limit: 10 });
  await woken.tab.leaveAndComeBack();
  await woken.field(TEXT);
  await tapped.tap('Set up the chat');
  await tapped.field(TEXT);
  await tapped.shows('The chat was set up meanwhile, so nothing was changed.');
  assert.equal(JSON.parse(chat.text('chat.json')).limit, 10);
}));

test('settings change only what was changed on the page', (use) => use([], async (chat) => {
  const page = await chat.page();
  await page.tap('Settings');
  await chat.change({ limit: 5 });
  await page.type('Questions to make suggestions from', '20');
  await page.tap('Save');
  await page.shows('Saved.');
  const { limit, questions } = JSON.parse(chat.text('chat.json'));
  assert.deepEqual([limit, questions], [5, 20]);
}));

test('a page whose chat was taken off says so', (use) => use([], async (chat) => {
  const [asks, settings] = [await chat.page(), await chat.page({ new: true })];
  await settings.tap('Settings');
  await settings.tap('Take the chat off this box');
  await chat.call('/api/chat/off', {}, chat.phone());
  await settings.tap('Yes');
  await asks.ask('Hello');
  for (const page of [asks, settings]) {
    await setUpIsShown(page);
    await page.shows('The chat isn\'t set up yet.');
  }
}));

test('a phone that can\'t keep its number still has one', (use) => use([], async (chat) => {
  await chat.ready();
  const page = await chat.page({ new: true, first: 'Storage.prototype.setItem = () => { throw new Error("full"); };' });
  await page.ask('Hello');
  await page.shows('Done.');
  await page.ask('Another');
  await page.shows('Another');
  await page.shows('Hello');
  assert.equal(new Set(chat.ai.sent.map((s) => s.read.turns.length)).size, 2, 'the second came after the first');
}));

test('a number that isn\'t one is made again', (use) => use([], async (chat) => {
  await chat.ready();
  const page = await chat.page({ new: true, first: 'if (!localStorage.getItem("seen")) { localStorage.setItem("seen", "1"); localStorage.setItem("tvbox-chat-pass", "482913"); }' });
  await page.ask('Hello');
  await page.shows('Done.');
  assert.match(page.pass, /^[0-9a-f]{64}$/);
}));

test('a box with no key shows how to set the chat up', (use) => use([], async (chat) => {
  const { json } = await chat.call('/api/chat');
  assert.deepEqual([json.ready, json.allowed], [false, false]);
  assert.deepEqual(json.providers.map((p) => p.name), ['Anthropic', 'OpenAI']);
  for (const p of json.providers) {
    assert.match(p.keysPage, /^https:\/\//);
    assert.ok(p.models.length > 0 && p.models.every((m) => m.id && m.name), p.name + ' has models');
  }
  const page = await chat.page({ new: true });
  assert.equal(await page.picked('Company'), 'Anthropic');
  assert.deepEqual(await page.offered('Model'), json.providers[0].models.map((m) => m.name));
  await page.field('The key');
  assert.equal(await page.holds('The most to spend a day, in dollars'), '2');
  await page.tab.js('window.open = (at) => { window.went = at; }; 1');
  await page.tapThing(await page.find('link', 'Open Anthropic\'s page for keys'));
  await page.until('it goes there', async () => (await page.tab.js('window.went')) === json.providers[0].keysPage);
}));

test('the setup page says what is sent and who pays', (use) => use([], async (chat) => {
  const page = await chat.page({ new: true });
  const says = (await page.texts()).join(' ');
  assert.match(says, /pictures of the TV, of the photos on the box and of the pages it hosts can be sent to this company/);
  assert.match(says, /company charges your account/);
  assert.match(says, /the last questions anyone asked/);
  assert.match(says, /key should have a limit of its own there/);
  assert.match(says, /without the encryption/);
  const tree = await page.tab.tree();
  assert.ok(tree.findIndex((x) => /can be sent to this company/.test(x.name)) < tree.findIndex((x) => x.role === 'textbox' && x.name === 'The key'), 'before the key');
}));

test('the page says that conversations are kept', (use) => use([], async (chat) => {
  const other = await chat.page({ new: true });
  const before = (await other.texts()).join(' ');
  assert.match(before, /The box keeps what is said in the chat for 90 days/);
  assert.match(before, /suggestions everyone sees are made from/);
  const page = await chat.page();
  await page.shows('The box\'s owner can read what is said here, for 90 days. The suggestions everyone sees are made from what was asked.');
}));

test('the chat opened out of reach tries again when it is opened next', (use) => use([], async (chat) => {
  let away = true;
  const page = await chat.page({ new: true, waits: false, meet: ({ path }) => (away && path.startsWith('/api/') ? 'fail' : undefined) });
  const out = 'Can\'t reach the box. Is this phone on the home Wi-Fi?';
  await page.shows(out);
  assert.equal(await page.on(), '');
  away = false;
  await page.tab.leaveAndComeBack();
  await page.until('the page shows the setup', async () => (await page.on()) === 'setup');
  assert.ok(!(await page.has(out)));
}));

test('the page sets the chat up, asks, and waits for Yes', (use) => use([
  { words: 'I see it.', calls: [SEE, BEACH] }, { words: 'It\'s gone.' },
], async (chat) => {
  const page = await chat.page({ new: true });
  await page.type('The key', KEY);
  await page.tap('Set up the chat');
  await page.until('the conversation opens', async () => (await page.on()) === 'talk');
  await page.shows('The chat is set up.');
  const fields = await page.tab.js('(() => { const all = (at) => [...at.querySelectorAll("*")].flatMap((e) => [e.value || "", ...(e.shadowRoot ? all(e.shadowRoot) : [])]); return all(document).join(); })()');
  assert.ok(!fields.includes(KEY), 'nothing keeps the key');
  await page.ask('Delete the beach photo');
  await page.shows(BEACH_ASK);
  await page.until('the photo shows', async () => (await page.all('image', 'A picture from the box')).length === 2); // the TV, and the photo
  await page.until('Yes can be tapped', async () => !(await page.isOff('Yes')));
  await page.tap('Yes');
  await page.shows('It\'s gone.');
  assert.ok(!(await page.has(BEACH_ASK)) || !(await page.all('button', 'Yes')).length);
  const texts = await page.texts();
  const said = ['Delete the beach photo', BEACH_ASK, 'Yes', 'It\'s gone.'];
  assert.deepEqual(texts.filter((t) => said.includes(t)), said, 'in order');
  const right = async (text) => { const x = (await page.tab.tree()).find((t) => t.role === 'StaticText' && t.name === text); return (await x.at()).right > 340; };
  assert.deepEqual([await right('Delete the beach photo'), await right('It\'s gone.')], [true, false], 'what the person said is on the right');
  assert.ok(texts.some((t) => /^About \$0\.\d\d of \$2\.00 today · key …1234$/.test(t)), texts.join(' / '));
  // Another phone gets in, and has a conversation of its own.
  const other = await chat.page({ new: true });
  assert.match(other.pass, /^[0-9a-f]{64}$/);
  assert.ok(!(await other.has('Delete the beach photo')));
}));

test('a guest finds the way to add photos', (use) => use([], async (chat) => {
  for (const place of ['setup', 'talk']) {
    const page = await chat.page({ new: true });
    assert.equal(await page.on(), place);
    await page.tab.js('window.open = (at) => { window.went = at; }; 1');
    await page.tapThing(await page.find('link', 'Add photos'));
    await page.until('it goes to the easy page', () => page.tab.js('Boolean(window.went) && new URL(window.went, location.href).href === location.origin + "/"'));
    await chat.ready();
  }
}));

const SURE = 'Take the chat off this box? Its key is deleted, and nobody can ask until it is set up again.';
test('one stray tap doesn\'t take the chat off', (use) => use([], async (chat) => {
  const page = await chat.page();
  await page.tap('Settings');
  await page.tap('Take the chat off this box');
  await page.shows(SURE);
  await page.tap('No');
  await page.isGone(SURE);
  assert.ok(chat.on('chat.json'));
  assert.equal(await page.on(), 'setup');
  await page.tap('Take the chat off this box');
  await page.sends('/api/chat/off', () => page.tap('Yes'));
  await page.until('it can be set up again', async () => (await page.all('heading', 'Set up the chat')).length > 0);
  assert.ok(!chat.on('chat.json'));
}));

run();
