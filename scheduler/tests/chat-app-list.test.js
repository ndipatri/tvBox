// Tests for lists in the chat's page, on a phone (chat-phone.js), run with
// Node: node scheduler/tests/chat-app-list.test.js
'use strict';
const assert = require('assert');
const { suite, nap } = require('./chat-phone.js');
const { FAMILY, SEE, formOf, NAME, PLAYLISTS, photosOf, SHAPED, shownIn, buttonOf, held } = require('./chat-box.js');

const { test, run } = suite();
const all = (off) => [['Play', off], ['Edit', off], ['Delete', off], ['Play', off], ['Edit', off], ['Turn off', off]];
const listOn = async (chat, options) => {
  const page = await chat.asked(options, 'Show me all playlists');
  await page.shows('Christmas');
  return page;
};

test('Play works in a conversation that is full, and other buttons wait for a new one', (use) => use([{ calls: [PLAYLISTS], used: { in: 60000, kept: 0, reused: 0, out: 1 } }], async (chat) => {
  const page = await listOn(chat);
  assert.equal((await chat.talk(page.pass)).full, true);
  assert.deepEqual(await page.onLists(), [['Play', false], ['Edit', true], ['Delete', true], ['Play', false], ['Edit', true], ['Turn off', true]]);
  await page.tap('Play', 1);
  await page.shows('Playing Christmas until 11:00 PM.');
}, SHAPED));

test('the page draws a list, and sends its taps', (use) => use([{ words: 'Here.', calls: [PLAYLISTS] }], async (chat) => {
  const page = await listOn(chat);
  const texts = await page.texts();
  for (const t of ['Here.', 'Playlists', 'As of 6:00 PM', 'Family', 'Family photos', 'Playing now', 'Christmas']) assert.ok(texts.includes(t), t);
  assert.deepEqual(await page.onLists(), all(false));
  assert.deepEqual([await page.isRed(await page.find('button', 'Delete')), await page.isRed(await page.find('button', 'Edit'))], [true, false]);
  await page.tap('Play', 1);
  await page.shows('Playing Christmas until 11:00 PM.');
  await page.shows('Play the playlist Christmas');
}, SHAPED));

test('a list isn\'t lost over a reload', (use) => use([{ calls: [PLAYLISTS] }, { words: 'Christmas is off.' }], async (chat) => {
  const page = await listOn(chat);
  await page.tab.js('window.before = true');
  await page.tab.reload();
  await page.until('it is loaded again', async () => !(await page.tab.js('window.before')) && (await page.has('Family')));
  await page.tap('Turn off');
  await page.shows('Christmas is off.');
  assert.match(chat.ai.sent[1].read.turns.at(-1).said, /Turn off the playlist Christmas$/);
}));

test('a list\'s words are never HTML', (use) => {
  const odd = '<img src=x onerror=alert(1)>';
  return use([{ words: odd, calls: [['show_list', { title: odd, of: 'playlists', items: [{ name: odd, about: odd, note: odd }] }]] }], async (chat) => {
    const page = await chat.asked();
    await page.find('button', 'Edit');
    assert.equal((await page.texts()).filter((t) => t === odd).length, 5);
    assert.deepEqual([await page.tab.js('document.querySelectorAll("img").length'), page.tab.errors], [0, []]);
  }, { files: { 'filters.json': JSON.stringify({ filters: [{ ...FAMILY, name: odd }] }) } });
});

test('a list of photos shows small pictures', (use) => use([{ calls: [photosOf('photos/00001-beach.jpg', 'photos/00002-cake.jpg', 'christmas/tree.mp4')] }], async (chat) => {
  let going = 0;
  let most = 0;
  const got = [];
  const isPicture = (path) => path.startsWith('/api/uploads/picture');
  const page = await chat.asked({
    meet: async ({ path }) => {
      if (!isPicture(path)) return undefined;
      most = Math.max(most, ++going);
      got.push(decodeURIComponent(path.split('name=')[1]));
      await nap(60);
      const bad = got.length === 1 ? 503 : path.includes('cake') ? 500 : 0;
      if (bad) going -= 1;
      return bad ? { status: bad, body: '{}' } : undefined;
    },
    answered: ({ path }) => { if (isPicture(path)) going -= 1; },
  });
  await page.until('two show', async () => (await page.all('image')).length === 2);
  assert.deepEqual((await page.all('image')).map((x) => x.name), ['beach.jpg', 'tree.mp4']);
  assert.equal(most, 1);
  assert.deepEqual(got, ['00001-beach.jpg', '00001-beach.jpg', '00002-cake.jpg', 'christmas/tree.mp4'], 'a busy box is asked once more');
  assert.ok(await page.has('cake.jpg'), 'the rest of the list stays');
}));

test('a list\'s buttons wait while the box works', (use) => {
  const gate = held();
  const steps = [() => ({ calls: [PLAYLISTS] }), async () => { await gate.promise; return { words: 'Done.' }; }];
  return use(() => steps.shift()(), async (chat) => {
    const page = await listOn(chat);
    assert.deepEqual(await page.onLists(), all(false));
    const good = buttonOf(shownIn(await chat.talk(page.pass))[0], 'Turn off the playlist Christmas');
    await chat.ask(page.pass, 'Something slow');
    await page.wake();
    await page.until('they are off', async () => (await page.onLists()).every(([, off]) => off));
    const r = await chat.call('/api/chat/tap', good, page.pass);
    assert.deepEqual([r.status, r.json.error], [409, 'The box is busy with another request. Try again in a moment.']);
    gate.go();
    await chat.rest(page.pass);
    await page.until('they are on again', async () => (await page.onLists()).every(([, off]) => !off));
  }, SHAPED);
});

test('a tap on a list doesn\'t lose an open form', (use) => use([{ calls: [PLAYLISTS] }, { calls: [formOf([NAME])] }, { words: 'Saved.' }], async (chat) => {
  const page = await listOn(chat);
  const good = buttonOf(shownIn(await chat.talk(page.pass))[0], 'Play the playlist Christmas');
  await chat.said(page.pass, 'Change the name');
  await page.wake();
  await page.shows('Coffee');
  await page.until('they are off', async () => (await page.onLists()).every(([, off]) => off));
  const r = await chat.call('/api/chat/tap', good, page.pass);
  assert.deepEqual([r.status, r.json.error], [409, 'Finish the form first, or tap Not now.']);
  assert.ok((await chat.talk(page.pass)).form, 'it is still there');
  await page.tap('Not now');
  await page.until('they are on again', async () => (await page.onLists()).every(([, off]) => !off));
}, SHAPED));

test('a double tap on a list asks once', (use) => use([{ calls: [PLAYLISTS] }], async (chat) => {
  const gate = held();
  const page = await listOn(chat, { meet: ({ path }) => (path === '/api/chat/tap' ? gate.promise : undefined) });
  const { middle } = await page.reach(await page.find('button', 'Play'));
  await page.tab.touch(middle.x, middle.y);
  await page.tab.touch(middle.x, middle.y);
  await nap(200);
  gate.go();
  await page.shows('Play the playlist Family');
  await nap(400);
  assert.equal(page.tab.asked.filter((r) => r.path === '/api/chat/tap').length, 1);
}, SHAPED));

test('an earlier picture doesn\'t move the page off a list', (use) => {
  const more = Array.from({ length: 12 }, (x, i) => ({ ...FAMILY, name: 'Playlist ' + i }));
  const list = ['show_list', { title: 'Playlists', of: 'playlists', items: more.map(({ name }) => ({ name })) }];
  return use([{ calls: [SEE] }, { calls: [list] }], async (chat) => {
    const gate = held();
    const page = await chat.asked({ meet: ({ path }) => (path.startsWith('/api/chat/picture/') ? gate.promise : undefined) }, 'What is on, and what is there?');
    await page.shows('Playlists');
    const top = async () => { const y = await page.y('Playlists'); return y !== null && y >= 0 && y < 250; };
    await page.until('the list is read from its top', top);
    gate.go();
    await page.until('the picture shows', async () => (await page.all('image', 'A picture from the box')).length);
    await nap(400);
    const y = await page.y('Playlists');
    assert.ok(y > -40 && y < 250, 'it still starts at its top: ' + y);
  }, { files: { 'filters.json': JSON.stringify({ filters: more }) } });
});

run();
