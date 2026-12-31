// Tests for filling in a form in the chat's page, on a phone (chat-phone.js),
// run with Node: node scheduler/tests/chat-app-form.test.js
'use strict';
const assert = require('assert');
const { suite, png, nap } = require('./chat-phone.js');
const {
  FAMILY, text, button, formOf, NAME, GRIND, COFFEE, CHANGE, beansOf, withCafe, STARTS, STOPS, FIRST_DAY, PLAYLISTS, tapOn, versionIn,
} = require('./chat-box.js');

const { test, run } = suite();
const told = (chat, n = 1) => chat.results(n)[0].parts[0];
// A phone with a form open that has this field in it.
const formWith = async (chat, label, options) => {
  const page = await chat.asked(options);
  await page.shows(label);
  return page;
};
const none = (page) => assert.ok(!page.tab.asked.some((r) => r.path === '/api/chat/form'), 'nothing is sent');

test('a form\'s words are never HTML', (use) => {
  const odd = '<img src=x onerror=alert(1)>';
  return use([{ calls: [formOf([{ ...NAME, label: odd }, text('says', odd)], { regular: { name: odd } }, button('save', odd))] }], async (chat) => {
    const page = await formWith(chat, odd);
    assert.equal((await page.field(odd)).value, odd);
    await page.find('button', odd);
    assert.ok((await page.texts()).filter((t) => t === odd).length >= 3, 'the label, the text and the button');
    assert.deepEqual([await page.tab.js('document.querySelectorAll("img").length'), page.tab.errors], [0, []]);
    const texts = await page.texts();
    assert.ok(texts.some((t) => /Don't put a password, a key or a PIN in here/.test(t)), 'it says what not to put in');
  });
});

test('a filled-in form goes to the AI', (use) => use([{ calls: [COFFEE] }, { calls: [CHANGE] }, { words: 'Changed.' }], async (chat) => {
  await withCafe(chat);
  const page = await formWith(chat, 'Coffee');
  assert.equal((await page.field('Coffee')).value, 'Milano');
  await page.type('Coffee', 'Hologram');
  await page.type('Grind', '11.5');
  await page.save();
  const talk = await chat.rest(page.pass);
  assert.ok(!chat.results(1)[0].error);
  assert.ok(told(chat).includes(JSON.stringify({ button: 'save', values: { 'regular.name': 'Hologram', 'regular.grind': 11.5, 'regular.photo': '' } })), told(chat));
  assert.deepEqual([beansOf(chat).name, beansOf(chat).grind], ['Hologram', 11.5]);
  assert.deepEqual(talk.messages.slice(1).map((m) => [m.who, m.text]), [['you', 'Save\nCoffee: Hologram\nGrind: 11.5\nThe bag: no new photo'], ['ai', 'Changed.']]);
  await page.shows('Changed.');
  assert.equal((await page.all('button', 'Not now')).length, 0, 'the form goes');
}));

test('a form with something missing isn\'t sent', (use) => use([{ calls: [COFFEE] }], async (chat) => {
  const page = await formWith(chat, 'Coffee');
  await page.type('Coffee', ' ');
  await page.type('Grind', '80');
  await page.tap('Save');
  await page.shows('Give the coffee\'s name.');
  await page.shows('Give a number from 0 to 50.');
  assert.ok((await chat.talk(page.pass)).form && chat.ai.sent.length === 1);
  await page.type('Grind', 'fine');
  await page.isGone('Give a number from 0 to 50.');
  await page.tap('Save');
  await page.shows('Type a number.');
  none(page);
  assert.equal(chat.ai.sent.length, 1);
}));

test('a number field gives a number', (use) => use([{ calls: [formOf([GRIND, { ...GRIND, id: 'other', label: 'Decaf grind', path: '/decaf/grind' }], { regular: { grind: 11 } })] }], async (chat) => {
  const page = await formWith(chat, 'Grind');
  assert.deepEqual([(await page.field('Grind')).value, (await page.field('Decaf grind')).value], ['11', '']);
  await page.type('Grind', '11.5');
  await page.save();
  await chat.rest(page.pass);
  assert.ok(told(chat).includes('{"regular.grind":11.5,"decaf.grind":""}'), told(chat));
}));

// ---- Times and days ----

test('a time is picked on the phone\'s clock', (use) => use([{ calls: [formOf([STOPS], { stops: '21:00' })] }, { words: 'Saved.' }], async (chat) => {
  const page = await formWith(chat, 'Stops');
  assert.equal(await page.time('Stops'), '9:00 PM');
  await page.setTime('Stops', '22:00');
  await page.save();
  const talk = await chat.rest(page.pass);
  assert.ok(told(chat).includes('{"stops":"22:00"}'), told(chat));
  assert.ok(talk.messages.some((m) => m.who === 'you' && m.text === 'Save\nStops: 10:00 PM'));
}));

test('a time a playlist has as 9:00 is taken', (use) => use([{ calls: [formOf([STARTS], { starts: '9:00' })] }], async (chat) => {
  assert.equal(await (await formWith(chat, 'Starts')).time('Starts'), '9:00 AM');
}));

test('a time can be left empty', (use) => use([{ calls: [formOf([STARTS, STOPS])] }], async (chat) => {
  const page = await formWith(chat, 'Starts');
  await page.save();
  await chat.rest(page.pass);
  assert.ok(told(chat).includes('{"starts":"","stops":""}'));
}));

test('a time that is half typed isn\'t sent', (use) => use([{ calls: [formOf([STARTS])] }], async (chat) => {
  const page = await formWith(chat, 'Starts');
  await page.tab.js('document.querySelector("input[type=time]").focus()');
  await page.tab.key('8', { code: 'Digit8', vk: 56, letters: '8' });
  await page.until('it is half typed', () => page.tab.js('document.querySelector("input[type=time]").validity.badInput'));
  await page.tap('Save');
  await page.shows('Pick the whole time.');
  none(page);
  assert.ok((await chat.talk(page.pass)).form && chat.ai.sent.length === 1);
}));

test('a day is picked by month and day', (use) => use([{ calls: [formOf([FIRST_DAY], { first: '12-01' })] }], async (chat) => {
  const page = await formWith(chat, 'First day');
  const now = async () => [await page.picked('First day, month'), await page.picked('First day, day')];
  assert.deepEqual([...await now(), (await page.offered('First day, month')).length], ['December', '1', 13]);
  await page.choose('First day, month', 'November');
  assert.deepEqual(await now(), ['November', '1'], 'the day stays when the month has it');
  await page.choose('First day, day', '15');
  await page.save();
  const talk = await chat.rest(page.pass);
  assert.ok(told(chat).includes('{"first":"11-15"}'), told(chat));
  assert.ok(talk.messages.some((m) => m.text === 'Save\nFirst day: November 15'));
}));

test('a month offers only its own days', (use) => use([{ calls: [formOf([FIRST_DAY], { first: '01-31' })] }], async (chat) => {
  const page = await formWith(chat, 'First day');
  await page.choose('First day, month', 'February');
  assert.deepEqual((await page.offered('First day, day')).slice(1), Array.from({ length: 28 }, (x, i) => String(i + 1)));
  assert.equal(await page.picked('First day, day'), 'Day');
  await page.tap('Save');
  await page.shows('Pick the day too.');
  none(page);
  await page.tab.reload();
  await page.isGone('Pick the day too.');
  await page.shows('First day');
  assert.deepEqual([await page.picked('First day, month'), await page.picked('First day, day')], ['February', 'Day']);
  await page.choose('First day, day', '28');
  await page.save();
  await chat.rest(page.pass);
  assert.ok(told(chat).includes('"02-28"'));
}));

test('a month taken back leaves the day empty', (use) => use([{ calls: [formOf([FIRST_DAY], { first: '12-01' })] }], async (chat) => {
  const page = await formWith(chat, 'First day');
  await page.choose('First day, month', 'Month');
  assert.equal(await page.picked('First day, day'), 'Day');
  await page.save();
  await chat.rest(page.pass);
  assert.ok(told(chat).includes('{"first":""}'));
}));

// ---- The form itself ----

test('Not now closes a form', (use) => use([{ calls: [COFFEE] }, { words: 'All right.' }], async (chat) => {
  const page = await formWith(chat, 'Coffee');
  await page.tap('Not now');
  await page.isGone('Coffee');
  assert.equal((await chat.talk(page.pass)).form, null);
  assert.equal(chat.ai.sent.length, 1);
  await chat.said(page.pass, 'Never mind');
  assert.deepEqual(chat.results(1), [{ parts: ['The person closed the form. Nothing was done.'], error: true }]);
}));

test('a form opens at its top', (use) => {
  const many = Array.from({ length: 12 }, (x, i) => ({ id: 'f' + i, component: 'TextField', label: 'Field ' + i, path: '/f' + i }));
  const long = 'Words. '.repeat(250);
  return use([{ words: long }, { calls: [formOf([text('title', 'The form'), ...many])] }], async (chat) => {
    const page = await chat.page();
    await chat.said(page.pass, 'Say a lot');
    await chat.said(page.pass, 'Now a form');
    await page.wake();
    await page.shows('The form');
    const at = await page.until('its top is in view', async () => { const y = await page.y('The form'); return y !== null && y >= 0 && y < 250 && { y }; });
    await nap(400);
    assert.ok(Math.abs(await page.y('The form') - at.y) < 60, 'and stays there');
    // Read again, it is left where the person has it.
    await page.reach(await page.field('Field 9'));
    await nap(200);
    const was = await page.y('Field 9');
    await page.wake();
    await nap(400);
    assert.ok(Math.abs(await page.y('Field 9') - was) < 2);
  });
});

test('a form keeps what was typed', (use) => use([{ calls: [COFFEE] }], async (chat) => {
  const page = await formWith(chat, 'Coffee');
  await page.type('Coffee', 'Hologram');
  await page.sends('/api/chat/photo', () => page.pick('The bag', { name: 'bag.png', bytes: png(400, 300) }));
  await page.until('the photo shows', async () => (await page.all('image', 'The photo you picked')).length);
  await page.tab.reload();
  await page.shows('The photo you picked is on the box.');
  assert.equal((await page.field('Coffee')).value, 'Hologram');
  await page.save();
  await chat.rest(page.pass);
  assert.match(told(chat), /"regular\.name":"Hologram".*"regular\.photo":"chat-[0-9a-f]{32}"/);
  await page.until('it forgets it once it is sent', async () => !String(await page.kept('tvbox-chat-form')).includes('Hologram'));
}));

test('a form isn\'t lost at the daily limit', (use) => use([{ calls: [COFFEE], used: { in: 1000, kept: 0, reused: 0, out: 15000 } }], async (chat) => {
  const page = await formWith(chat, 'Coffee');
  await page.type('Coffee', 'Hologram');
  await page.save();
  await page.shows('Not enough is left of today\'s $2.00. It starts again at midnight.');
  assert.equal((await page.field('Coffee')).value, 'Hologram');
  assert.equal(chat.ai.sent.length, 1);
  chat.clock.day = new Date(2026, 11, 22, 9, 0);
  await page.save();
  await chat.rest(page.pass);
  assert.equal(chat.ai.sent.length, 2);
}, { spent: 1.6 }));

test('Edit on a list opens a filled-in form', (use) => {
  let version;
  const steps = [
    () => ({ calls: [PLAYLISTS] }), () => ({ calls: [['get_playlists', {}]] }),
    (read) => { version = versionIn(read); return { calls: [formOf([{ id: 'name', component: 'TextField', label: 'Name', path: '/name' }], { name: 'Family' })] }; },
    () => ({ calls: [['save_playlist', { playlist: { ...FAMILY, name: 'Kin' }, replaces: 'Family', version }]] }), () => ({ words: 'Renamed.' }),
  ];
  return use((read) => steps.shift()(read), async (chat) => {
    const page = await chat.page();
    await chat.said(page.pass, 'Show me all playlists');
    await tapOn(chat, page.pass, 'Edit the playlist Family');
    await page.wake();
    assert.equal((await page.field('Name')).value, 'Family');
    await page.type('Name', 'Kin');
    await page.save();
    const talk = await chat.rest(page.pass);
    assert.equal(talk.asking.words, 'Rename the playlist Family to Kin?');
    await chat.answer(page.pass, true);
    assert.deepEqual(JSON.parse(chat.text('filters.json')).filters.map((f) => f.name).filter(Boolean), ['Kin']);
  });
});

run();
