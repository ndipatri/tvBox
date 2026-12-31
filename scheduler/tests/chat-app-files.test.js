// Tests for photos and videos picked on the phone in a form of the chat's page
// (chat-phone.js), run with Node: node scheduler/tests/chat-app-files.test.js
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { suite, png, jpegSize, FILMS } = require('./chat-phone.js');
const {
  FAMILY, words, last, refusal, held, filterNamed, formNow, TWO_PHOTOS, PARTY, MB, filesDir, waiting, uploads, sendFile, CLIP, TOO_BIG,
} = require('./chat-box.js');

const { test, run } = suite();
const LABEL = 'Photos and videos';
const FILE = '/api/chat/file';
const tall = (name) => ({ name, bytes: png(300, 400) });
const wide = (name) => ({ name, bytes: png(400, 300) });
const film = (name, way = 'tall') => ({ name, bytes: fs.readFileSync(FILMS[way]) });
const called = async (page) => (await page.files()).map((f) => f.name);
// A phone with a form open that takes photos and videos.
const formOn = async (chat, options) => {
  const page = await chat.asked(options);
  await page.shows(LABEL);
  return page;
};
// Picks some and waits until the box has them all.
const send = async (page, ...files) => {
  const before = page.tab.asked.filter((r) => r.path.startsWith(FILE + '?')).length;
  await page.pick(LABEL, ...files);
  await page.until('the box has them', async () => page.tab.asked.filter((r) => r.path.startsWith(FILE + '?') && r.status === 200 && r.over).length === before + files.length && !(await page.isOff('Save')));
};

test('photos picked while one is being sent all go', (use) => use([{ calls: [TWO_PHOTOS] }, { words: 'Done.' }], async (chat) => {
  const gate = held();
  const page = await chat.asked({ meet: ({ path: at }) => (at.startsWith('/api/chat/photo') ? gate.promise : undefined) });
  await page.shows('Regular');
  await page.pick('Regular', tall('one.png'));
  await page.pick('Decaf', tall('two.png'));
  await page.until('Save is off', () => page.isOff('Save'));
  await page.tap('Save');
  assert.equal(chat.ai.sent.length, 1, 'not before the photos are there');
  gate.go();
  await page.until('both show', async () => (await page.all('image', 'The photo you picked')).length === 2 && !(await page.isOff('Save')));
  await page.save();
  await chat.rest(page.pass);
  assert.match(JSON.stringify(chat.ai.sent.at(-1).read.turns.at(-1)), /Regular[^}]*chat-[0-9a-f]{32}[^}]*Decaf[^}]*chat-[0-9a-f]{32}/);
}));

test('photos and videos picked in a form go to the AI by name', (use) => use([PARTY, { words: 'Three.' }], async (chat) => {
  const page = await formOn(chat);
  await send(page, tall('a.jpg'), tall('b.heic'), film('c.mov'));
  await page.save();
  await chat.rest(page.pass);
  const [{ parts }] = chat.results();
  const names = parts[0].match(/chat-[0-9a-f]{32} is a (photo|video)/g);
  assert.deepEqual(names.map((n) => n.split(' ').at(-1)), ['photo', 'photo', 'video']);
  assert.deepEqual(JSON.parse(/filled in: (\{.*?\}\})/.exec(parts[0])[1]).values.pictures, names.map((n) => n.split(' ')[0]));
  assert.ok(!JSON.stringify(chat.ai.sent.at(-1).read).includes('ftyp'));
  assert.match(words(await chat.talk(page.pass)).join('\n'), /Photos and videos: 2 photos and 1 video/);
}));

test('a picked photo is sent at the TV\'s size', (use) => use([PARTY], async (chat) => {
  const page = await formOn(chat);
  await send(page, { name: 'Beach.PNG', bytes: png(4000, 3000, undefined, 'where it was taken') });
  const [name] = waiting(chat);
  const bytes = fs.readFileSync(path.join(filesDir(chat), name));
  assert.deepEqual(jpegSize(bytes), [1920, 1440]);
  assert.ok(!bytes.includes('where it was taken'));
  assert.match(page.tab.asked.find((r) => r.path.startsWith(FILE + '?')).path, /name=Beach\.jpg$/);
}));

test('the page says which files won\'t show', (use) => use([PARTY], async (chat) => {
  const page = await formOn(chat);
  await send(page, wide('wide.jpg'), tall('tall.jpg'), film('wide.mp4', 'wide'), film('tall.mp4'));
  const no = 'It is landscape, and the TV faces portrait, so it won\'t show.';
  const files = await page.until('the notes show', async () => { const f = await page.files(); return f.length === 4 && f[2].note && f; });
  assert.deepEqual(files.map((r) => [r.name, r.note]), [['wide.jpg', no], ['tall.jpg', ''], ['wide.mp4', no], ['tall.mp4', '']]);
}, { files: { 'screen.json': '{"orientation":"portrait"}' } }));

test('a picked file can be taken out', (use) => use([PARTY, { words: 'One.' }], async (chat) => {
  const page = await formOn(chat);
  await send(page, tall('a.jpg'), tall('b.jpg'));
  const [first] = JSON.parse(await page.kept('tvbox-chat-form')).values.pictures;
  assert.equal(waiting(chat).length, 2);
  await page.sends('/api/chat/file/drop', () => page.tap('Take out a.jpg'));
  assert.deepEqual(await called(page), ['b.jpg']);
  assert.equal(waiting(chat).length, 1);
  await page.save();
  await chat.rest(page.pass);
  assert.equal(chat.results()[0].parts[0].match(/is a photo/g).length, 1);
  assert.ok(!chat.results()[0].parts[0].includes(first));
}));

test('picked files are still there after a reload', (use) => use([PARTY, { words: 'Two.' }], async (chat) => {
  const page = await formOn(chat);
  await send(page, tall('a.jpg'), tall('b.jpg'));
  await page.tab.js('window.before = true');
  await page.tab.reload();
  await page.until('it is loaded again', async () => !(await page.tab.js('window.before')) && (await page.files()).length === 2);
  assert.deepEqual(await called(page), ['a.jpg', 'b.jpg']);
  await page.save();
  await chat.rest(page.pass);
  assert.equal(chat.results()[0].parts[0].match(/is a photo/g).length, 2);
}));

test('picked files are listed when the phone forgot them', (use) => use([PARTY], async (chat) => {
  const page = await formOn(chat);
  await send(page, tall('a.jpg'), tall('b.jpg'));
  await page.tab.close();
  const again = await chat.page({ of: page });
  assert.equal(await again.tab.js('Object.keys(sessionStorage).filter((k) => k !== "tvbox-chat-form").length'), 0);
  await again.until('the form shows', async () => (await again.files()).length === 2);
  await again.sends('/api/chat/file/drop', () => again.tap('Take out a.jpg'));
  assert.deepEqual([await called(again), waiting(chat).length], [['b.jpg'], 1]);
}));

test('a video over 200 MB is refused', (use) => use([PARTY], async (chat) => {
  const page = await formOn(chat);
  await page.pick(LABEL, { name: 'long.mov', size: 200 * MB + 1 });
  await page.shows('long.mov: ' + TOO_BIG);
  assert.deepEqual([page.tab.asked.filter((r) => r.path.startsWith(FILE)).length, await called(page)], [0, []]);
  const { id } = await formNow(chat, page.pass);
  refusal(await sendFile(chat, page.pass, id, 'long.mov', CLIP, { said: 200 * MB + 1 }), 413, TOO_BIG);
  assert.deepEqual(waiting(chat), []);
}));

test('a file taken out as it arrives is let go', (use) => {
  const late = held();
  let there;
  const arrived = new Promise((r) => { there = r; });
  return use([PARTY], async (chat) => {
    const page = await formOn(chat, { answered: ({ path: at }) => { if (!at.startsWith(FILE + '?')) return undefined; there(); return late.promise; } });
    await page.pick(LABEL, film('clip.mp4'));
    await arrived;
    assert.equal(waiting(chat).length, 1);
    await page.sends('/api/chat/file/drop', () => page.tap('Take out clip.mp4'));
    late.go();
    await page.until('Save is on', async () => !(await page.isOff('Save')));
    assert.deepEqual([await called(page), waiting(chat)], [[], []]);
  });
});

test('a long video can be given up', (use) => {
  let started;
  const sending = new Promise((r) => { started = r; });
  return use([PARTY], async (chat) => {
    // The video never gets to the box.
    const page = await formOn(chat, { meet: ({ path: at }) => { if (!at.startsWith(FILE + '?')) return undefined; started(); return new Promise(() => {}); } });
    await page.pick(LABEL, film('long.mov'));
    await sending;
    await page.sends('/api/chat/form/close', () => page.tap('Not now'));
    assert.equal((await chat.rest(page.pass)).form, null);
    await page.isGone(LABEL);
    assert.deepEqual(waiting(chat), []);
  });
});

test('files picked in the chat go in a playlist', (use) => {
  const add = ({ turns }) => ({ calls: [['add_uploads', { files: JSON.stringify(turns.at(-1)).match(/chat-[0-9a-f]{32}(?= is)/g) || [], playlists: ['Party', 'family'] }]] });
  return use((read) => [PARTY, add(read), { words: 'Added.' }][(read.turns.length - 1) / 2], async (chat) => {
    const page = await formOn(chat);
    await send(page, tall('Beach Day.jpg'), film('Clip.MP4'));
    await page.save();
    assert.equal(last(await chat.rest(page.pass)), 'Added.');
    assert.deepEqual(uploads(chat), ['00003-beach-day.jpg', '00004-clip.mp4']);
    assert.ok(fs.readFileSync(path.join(chat.box.root, 'photos/00004-clip.mp4')).equals(fs.readFileSync(FILMS.tall)));
    assert.deepEqual(waiting(chat), []);
    const { items } = (await chat.call('/api/items')).json;
    assert.deepEqual(items.slice(2).map((i) => i.playlists.sort()), [['Family', 'Party'], ['Family', 'Party']]);
    assert.deepEqual(filterNamed(chat, 'Family').items, ['photos/00001-beach.jpg', 'photos/00003-beach-day.jpg', 'photos/00004-clip.mp4']);
    assert.ok(chat.lines.some((l) => /^Uploaded photos\/00004-clip\.mp4 \(0\.0 MB\) from the chat for Party and Family$/.test(l)), chat.lines.join('\n'));
  }, { files: { 'filters.json': JSON.stringify({ filters: [FAMILY, { name: 'Party', items: [], schedule: [] }] }) } });
});

run();
