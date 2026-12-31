// Tests for picking photos and videos of the box by their pictures in the
// chat's page, on a phone (chat-phone.js), run with Node:
//   node scheduler/tests/chat-app-pictures.test.js
'use strict';
const assert = require('assert');
const { suite, nap } = require('./chat-phone.js');
const { formOf, photosOf, PICK, PICK_BOX, toldOf, boxOf } = require('./chat-box.js');

const { test, run } = suite();
const PICTURE = '/api/uploads/picture';
const nameIn = (at) => decodeURIComponent(at.split('name=')[1]);
// More uploads than fit on a phone: 00010-p.jpg and on.
const MANY = { files: Object.fromEntries(Array.from({ length: 60 }, (x, i) => ['photos/' + String(i + 10).padStart(5, '0') + '-p' + i + '.jpg', 'x'])) };
const formOn = async (chat, n, options) => {
  const page = await chat.asked(options);
  await page.until('the form shows', async () => (await page.tiles()).length === n);
  return page;
};

test('a picture that was missed is asked for again', (use) => use([{ calls: [formOf([PICK])] }], async (chat) => {
  const asked = [];
  const page = await formOn(chat, 62, { meet: ({ path }) => {
    if (!path.startsWith(PICTURE)) return undefined;
    asked.push(nameIn(path));
    return asked.length === 1 ? 'fail' : undefined;
  } });
  await page.until('the next ones show', async () => (await page.tiles()).filter((t) => t.picture).length > 2);
  const [missed] = asked;
  assert.equal(asked.filter((a) => a === missed).length, 1, 'not again by itself');
  const shows = async () => (await page.tiles()).find((t) => missed.endsWith('-' + t.name)).picture;
  assert.ok(!(await shows()));
  const scroll = async (by) => { for (let i = 0; i < 8; i++) { await page.tab.wheel(by); await nap(60); } };
  await scroll(500);
  await scroll(-500);
  await page.until('it shows', shows);
  assert.equal(asked.filter((a) => a === missed).length, 2);
}, MANY));

test('photos to pick from show as pictures', (use) => use([{ calls: [formOf([PICK])] }, { words: 'Done.' }], async (chat) => {
  const page = await formOn(chat, 3, { meet: ({ path }) => (path.includes('cake.jpg') ? { status: 500, body: '{}' } : undefined) });
  await page.openSection('From GitHub');
  const tiles = await page.until('the pictures show', async () => { const t = await page.tiles(); return t.filter((x) => x.picture).length === 3 && t; });
  assert.deepEqual(tiles.map((t) => [t.name, t.picture, t.on, t.video]), [['party.mp4', true, false, true], ['cake.jpg', false, false, false], ['beach.jpg', true, true, false], ['tree.mp4', true, false, true]]);
  assert.ok(tiles[1].says.includes('cake.jpg'), 'its name, as it has no picture');
  for (const name of ['party.mp4', 'cake.jpg', 'cake.jpg', 'beach.jpg', 'beach.jpg']) await page.tick(name);
  await page.save();
  await chat.rest(page.pass);
  assert.deepEqual(toldOf(chat), { have: { ticked: 2, newly_ticked: ['photos/00003-party.mp4'], no_longer_ticked: [] } });
}, PICK_BOX));

test('the pictures to pick from are in two sections', async (use) => {
  const [mine, theirs] = ['Added on this box', 'From GitHub'];
  const files = { 'photos/00001-beach.jpg': 'x', 'photos/00002-cake.jpg': 'x', 'christmas/tree.mp4': 'x', 'halloween/a.mp4': 'x', 'halloween/b.mp4': 'x' };
  for (const [items, now, open] of [
    [['photos/00001-beach.jpg'], [[mine, '1 of 2 ticked', true], [theirs, '0 of 3 ticked', false]], 2],
    [['christmas/tree.mp4'], [[mine, '0 of 2 ticked', false], [theirs, '1 of 3 ticked', true]], 3],
    [[], [[mine, '0 of 2 ticked', true], [theirs, '0 of 3 ticked', false]], 2],
    [['photos/00001-beach.jpg', 'christmas/tree.mp4'], [[mine, '1 of 2 ticked', true], [theirs, '1 of 3 ticked', true]], 5],
  ]) {
    await use([{ calls: [formOf([PICK])] }], async (chat) => {
      const page = await formOn(chat, open);
      assert.deepEqual(await page.sections(), now);
      for (const [title, , isOpen] of now) if (!isOpen) await page.openSection(title);
      await page.until('all show', async () => (await page.tiles()).length === 5);
    }, boxOf([{ name: 'Family', items, schedule: [] }], files));
  }
});

test('a section\'s title counts the ticks', (use) => use([{ calls: [formOf([PICK])] }, { words: 'Done.' }], async (chat) => {
  const page = await formOn(chat, 3);
  await page.tick('party.mp4');
  await page.until('it is counted', async () => (await page.sections())[0][1] === '2 of 3 ticked');
  assert.equal((await page.sections())[1][1], '0 of 1 ticked');
  await page.openSection('Added on this box'); // closes it
  assert.deepEqual((await page.sections())[0], ['Added on this box', '2 of 3 ticked', false]);
  await page.save();
  await chat.rest(page.pass);
  assert.deepEqual(toldOf(chat), { have: { ticked: 2, newly_ticked: ['photos/00003-party.mp4'], no_longer_ticked: [] } });
}, PICK_BOX));

test('one kind of picture has no sections', (use) => use([{ calls: [formOf([{ ...PICK, only: 'uploads' }])] }], async (chat) => {
  const page = await formOn(chat, 3);
  assert.deepEqual(await page.sections(), []);
}, PICK_BOX));

test('only the pictures in view are made', (use) => {
  const list = ['photos/00001-beach.jpg', 'photos/00002-cake.jpg', 'christmas/tree.mp4'];
  return use([{ calls: [photosOf(...list)] }, { calls: [formOf([PICK])] }], async (chat) => {
    const asked = [];
    let go = () => {};
    let open = false; // from then on each goes at once
    const page = await chat.page({ meet: async ({ path }) => {
      if (!path.startsWith(PICTURE)) return undefined;
      asked.push(nameIn(path));
      if (!open) await new Promise((done) => { go = done; });
      return undefined;
    } });
    const next = async (n) => { go(); await page.until('picture ' + n, () => asked.length === n); };
    await chat.said(page.pass, 'Show my photos');
    await page.wake();
    await page.until('the list asks for one', () => asked.length === 1);
    await chat.said(page.pass, 'Edit the playlist Family');
    await page.wake();
    await page.until('the form shows', async () => (await page.tiles()).length > 50);
    await nap(200);
    assert.equal(asked.length, 1, 'one at a time');
    await next(2);
    await next(3);
    const inForm = (name) => /-p\d+\.jpg$/.test(name);
    assert.ok(inForm(asked[1]) && inForm(asked[2]), 'the form\'s before the rest of the list\'s: ' + asked);
    open = true;
    go();
    await page.until('the list\'s come after', () => asked.includes('christmas/tree.mp4'));
    await nap(300);
    const seen = asked.filter(inForm).length;
    assert.ok(seen >= 4 && seen < 40, 'only those in view: ' + seen);
    await page.tab.wheel(600);
    await page.until('those scrolled to are asked for', () => asked.filter(inForm).length > seen);
    open = false;
    await page.tab.wheel(900);
    await nap(300);
    await page.tap('Not now');
    await page.isGone('In this playlist');
    const now = asked.length;
    open = true;
    go();
    await nap(400);
    assert.equal(asked.length, now, 'none of a closed form\'s');
  }, MANY);
});

run();
