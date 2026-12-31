// Tests for the conversation in the chat's page, on a phone (chat-phone.js),
// run with Node: node scheduler/tests/chat-app-talk.test.js
'use strict';
const assert = require('assert');
const { suite, nap } = require('./chat-phone.js');
const {
  BEACH, BEACH_ASK, CAKE, FAMILY, held, refusal, filterNamed, BEACH_AT, CAKE_AT, boxOf, TOGO, removing, ASKS, without,
} = require('./chat-box.js');

const { test, run } = suite();
const canYes = (page, name = 'Yes') => page.until(name + ' can be tapped', async () => !(await page.isOff(name)));

test('a double tap on Yes answers only one question', (use) => use([{ calls: [BEACH, CAKE] }], async (chat) => {
  const page = await chat.asked();
  await page.shows(BEACH_ASK);
  assert.deepEqual([await page.isOff('Yes'), await page.isOff('No')], [true, true], 'not before it can be read');
  await canYes(page);
  const { middle } = await page.reach(await page.find('button', 'Yes'));
  await page.tab.touch(middle.x, middle.y);
  await page.tab.touch(middle.x, middle.y);
  await page.shows('Delete cake.jpg? This can\'t be undone.');
  await page.tap('Yes');
  await chat.rest(page.pass);
  assert.ok(!chat.on('photos/00001-beach.jpg'));
  assert.ok(chat.on('photos/00002-cake.jpg'), 'the second question was not answered');
  await canYes(page, 'No');
  await page.sends('/api/chat/answer', () => page.tap('No'));
  await chat.rest(page.pass);
  assert.ok(chat.on('photos/00002-cake.jpg'));
}));

test('a tap answers only the question on the page', (use) => use([{ calls: [BEACH, CAKE] }], async (chat) => {
  const page = await chat.asked();
  await page.shows(BEACH_ASK);
  await canYes(page);
  await chat.answer(page.pass, false); // on the same phone's other tab
  await page.tap('Yes');
  await page.shows('That was already answered.');
  assert.ok(chat.on('photos/00001-beach.jpg') && chat.on('photos/00002-cake.jpg'));
}));

test('the page shows the conversation the box has', (use) => use([{ words: 'Old.' }, { words: 'New.' }], async (chat) => {
  let hold = null;
  const page = await chat.page({ answered: async ({ path }) => {
    if (!hold || path !== '/api/chat/talk') return;
    const it = hold;
    hold = null;
    it.got();
    await it.promise;
  } });
  const shown = async () => (await page.texts()).filter((t) => ['First', 'Old.', 'Second', 'New.'].includes(t)).join();
  await chat.said(page.pass, 'First');
  await page.wake();
  await page.until('the first shows', async () => (await shown()) === 'First,Old.');
  // An hour later it is gone, and the next has as many messages.
  chat.clock.ms += 60 * 60000 + 1;
  const late = held();
  await new Promise((got) => { hold = Object.assign(late, { got }); page.tab.leaveAndComeBack(); }); // a read that takes long
  await chat.said(page.pass, 'Second');
  await page.wake();
  await page.until('the second shows', async () => (await shown()) === 'Second,New.');
  late.go();
  await nap(300);
  assert.equal(await shown(), 'Second,New.', 'an older read that comes late is dropped');
}));

test('Ask is off while the box works and when a conversation is over', async (use) => {
  const gate = held();
  await use([gate.promise], async (chat) => {
    const page = await chat.page();
    await page.ask('Hello');
    await page.shows('Hello');
    await page.until('Ask is off', () => page.isOff('Ask'));
    gate.go({ trouble: 'conversation' });
    await page.until('it is on again', async () => !(await page.isOff('Ask')));
  });
  await use([{ words: 'Hi.', used: { in: 60001, kept: 0, reused: 0, out: 1 } }], async (chat) => {
    const page = await chat.page({ setup: { limit: 50 } });
    await page.ask('Hello');
    await page.shows('Hi.');
    await nap(100);
    assert.ok(await page.isOff('Ask'), 'a full conversation');
    await page.tap('Start again');
    await page.isGone('Hi.');
    await page.until('Ask is on', async () => !(await page.isOff('Ask')));
  });
});

// ---- Deleting a playlist, with its photos or without ----

test('the page asks whether a playlist\'s photos go too', async (use) => {
  await use(removing(), async (chat) => {
    const page = await chat.page();
    const { asking } = await chat.said(page.pass);
    assert.equal(asking.words, ASKS + '2 photos are in it. Delete them too, or keep them on the box? 1 of them is also in Family.');
    assert.deepEqual([asking.only, asking.both, asking.pictures.length], ['Only the playlist', 'The playlist and 2 photos', 2]);
    await page.wake();
    await page.shows(asking.words);
    const names = (await page.buttons()).map((b) => b.name);
    assert.ok(names.includes('Only the playlist') && names.includes('No') && !names.includes('Yes'), names.join());
    await canYes(page, 'The playlist and 2 photos');
    await page.sends('/api/chat/answer', () => page.tap('The playlist and 2 photos'));
    await chat.rest(page.pass);
    assert.deepEqual([chat.on(BEACH_AT), chat.on(CAKE_AT)], [false, false]);
  }, without());
  const asks = async (box) => { let r; await use(removing(), async (chat) => { r = (await chat.said(await chat.ready())).asking; }, box); return [r.words.slice(ASKS.length), r.both]; };
  assert.deepEqual(await asks(boxOf([{ ...TOGO, items: [BEACH_AT, 'photos/00003-clip.mp4'] }], { 'photos/00003-clip.mp4': 'x' })),
    ['1 photo and 1 video are in it. Delete them too, or keep them on the box?', 'The playlist and 1 photo and 1 video']);
  assert.deepEqual(await asks(boxOf([{ ...TOGO, items: [BEACH_AT] }, FAMILY])),
    ['1 photo is in it. Delete it too, or keep it on the box? It is also in Family.', 'The playlist and 1 photo']);
});

test('a playlist with no photos of its own is asked about with Yes and No', async (use) => {
  for (const f of [{ name: 'Snow', items: ['christmas/tree.mp4'], folders: ['christmas'], schedule: [] }, { name: 'Ours', uploads_after: 0, schedule: [] }]) {
    await use(removing(f.name), async (chat) => {
      const page = await chat.page();
      const { asking } = await chat.said(page.pass);
      assert.deepEqual([asking.words, asking.both], ['Delete the playlist ' + f.name + '? This can\'t be undone.', undefined]);
      await page.wake();
      await page.shows(asking.words);
      const names = (await page.buttons()).map((b) => b.name);
      assert.ok(names.includes('Yes') && names.includes('No') && !names.some((n) => /playlist/i.test(n)), names.join());
      refusal(await chat.call('/api/chat/answer', { id: asking.id, yes: true, uploads: true }, page.pass), 400, 'Bad request.');
      await chat.answer(page.pass, true);
      assert.ok(!filterNamed(chat, f.name) && chat.on(BEACH_AT) && chat.on(CAKE_AT));
    }, boxOf([f]));
  }
});

run();
