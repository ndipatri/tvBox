// Tests for the chat's page as a person uses it on a phone: choosing one photo
// or video, and the form of a page, opened from an address too. Run with Node:
//   node scheduler/tests/chat-app-page.test.js
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { suite, png, FILMS, nap } = require('./chat-phone.js');
const { waiting, held, PIN } = require('./chat-box.js');

const { test, run } = suite();

const CHOOSE = { calls: [['choose_video', { for: 'the page harbor' }]] };
const VIDEOS = { files: { 'christmas/snow.mp4': 'x', 'photos/00003-party.mp4': 'x', 'photos/00004-a.jpg': 'x', 'photos/00005-b.jpg': 'x', 'photos/00006-c.jpg': 'x' } };
const SIGN = fs.readFileSync(path.join(__dirname, '..', '..', 'pages', 'espresso-station', 'index.html'), 'utf8');
const BEANS = { regular: { name: 'Milano', roaster: 'Old Mill', notes: 'cocoa', grind: 11, photo: '' }, decaf: { name: 'Snowfall', roaster: 'Old Mill', notes: 'plum', grind: 7, photo: '' } };
const CAFE = { top: 'HARBOR', bottom: 'CAFE', line: 'Good morning', picture: 'cafe-1.png', position: 20 };
// Red at its top, green in its middle and blue at its foot, four times as tall as wide.
const STRIPES = png(100, 400, (y) => (y < 140 ? [220, 20, 20] : y < 260 ? [20, 220, 20] : [20, 20, 220]));
const EXACT = png(587, 500); // the shape of the sign's top
const signOn = (chat) => chat.box.page('mochi-cafe', { 'index.html': SIGN, 'beans.json': JSON.stringify(BEANS), 'cafe.json': JSON.stringify(CAFE), 'photos/cafe-1.png': STRIPES });
const ADDRESS = '/chat#edit=mochi-cafe';
const PICTURE = 'Picture or video';
const MOVE = 'Move the picture';
const TOP = { smallPicture: async () => STRIPES, pageShot: async () => { throw new Error('no browser here'); } };

// The tiles to choose one of: [name, chosen].
const choices = async (page) => (await page.all('radio')).map((x) => [x.name, Boolean(x.on)]);
const chosen = async (page) => (await choices(page)).filter(([, on]) => on).map(([name]) => name);
const choose = async (page, name) => page.tapThing(await page.find('radio', name));
// Opens a section of them: the n-th of that title.
const open = async (page, title, n = 0) => {
  const section = await page.until('there is ' + title, async () => (await page.tab.tree())
    .filter((x) => x.canOpen && x.name.includes(title) && /to choose from|chosen$/.test(x.name))[n]);
  if (section.open) return;
  await page.tapThing(section);
  await nap(350);
};
const valueOf = async (page, label) => {
  const { createSurface } = (await page.chat.talk(page.pass)).form;
  return JSON.parse(await page.kept('tvbox-chat-form')).values[createSurface.components.find((c) => c.label === label).id];
};
const opened = async (chat, options = {}) => {
  await signOn(chat);
  return Object.assign(await chat.page({ at: ADDRESS, ...options }), { chat });
};
const colourOf = async (page, name) => {
  const { dots, width, height } = await page.drawn(await page.find('image', name));
  const sum = dots.reduce((all, dot) => all.map((v, i) => v + dot[i]), [0, 0, 0]);
  return { colour: ['red', 'green', 'blue'][sum.indexOf(Math.max(...sum))], shape: width / height };
};

// ---- One photo or video ----

test('one video is chosen from the box', (use) => use([CHOOSE], async (chat) => {
  const page = await chat.asked();
  await page.shows('Choose a video for the page harbor');
  await open(page, 'From GitHub');
  assert.deepEqual((await choices(page)).map(([name]) => name).sort(), ['party.mp4', 'snow.mp4', 'tree.mp4']);
  await choose(page, /snow/i);
  await page.until('it is chosen', async () => (await chosen(page)).length === 1);
  await choose(page, /tree/i);
  await page.until('the other is', async () => /tree/i.test((await chosen(page)).join()));
  assert.equal((await chosen(page)).length, 1);
  await page.find('image', 'The one you chose');
  await page.sends('/api/chat/form', () => page.tap('Use this video'));
  await chat.rest(page.pass);
  assert.match(chat.results(1)[0].parts[0], /"video":"christmas\/tree\.mp4"/);
}, VIDEOS));

test('a video from the phone takes the place of one from the box', (use) => use([CHOOSE], async (chat) => {
  const page = await chat.asked();
  await open(page, 'From GitHub');
  await choose(page, /snow/i);
  await page.pick('Video', FILMS.tall);
  await page.until('it is on the box', async () => (await page.files()).some((f) => f.name === 'tall.mp4') && waiting(chat).length === 1);
  await page.until('nothing on the box is chosen', async () => !(await chosen(page)).length);
  const [one] = waiting(chat);
  await page.pick('Video', FILMS.wide);
  await page.until('only the last is there', async () => (await page.files()).map((f) => f.name).join() === 'wide.mp4');
  await page.until('the box let go of the one before', () => waiting(chat).length === 1 && waiting(chat)[0] !== one);
  const [two] = waiting(chat);
  // It is still chosen when the page is loaded again.
  await page.tab.reload();
  await page.until('it is there again', async () => (await page.files()).map((f) => f.name).join() === 'wide.mp4');
  await page.sends('/api/chat/form', () => page.tap('Use this video'));
  await chat.rest(page.pass);
  assert.ok(chat.results(1)[0].parts[0].includes(two));
}, VIDEOS));

test('one from the box takes the place of one from the phone', (use) => use([CHOOSE], async (chat) => {
  const page = await chat.asked();
  await page.pick('Video', FILMS.tall);
  await page.until('it is on the box', () => waiting(chat).length === 1);
  await open(page, 'From GitHub');
  await choose(page, /snow/i);
  await page.until('the box let go of it', () => waiting(chat).length === 0);
  await page.until('it is off the page', async () => !(await page.files()).length);
  assert.match((await chosen(page)).join(), /snow/i);
  // Tapped again, none is.
  await choose(page, /snow/i);
  await page.until('none is chosen', async () => !(await chosen(page)).length);
  await page.tap('Use this video');
  await page.shows('Choose a video first.');
  assert.equal(chat.ai.sent.length, 1);
}, VIDEOS));

test('what was chosen last stays chosen', (use) => use([CHOOSE], async (chat) => {
  let drops = 0;
  const page = await chat.page({ meet: ({ path: at }) => (at.startsWith('/api/chat/file/drop') ? (drops++, 'fail') : undefined) });
  await page.ask('Do it');
  await page.shows('Choose a video for the page harbor');
  await open(page, 'From GitHub');
  await choose(page, /snow/i);
  await page.pick('Video', FILMS.tall);
  await page.until('it is on the box', async () => (await page.files()).some((f) => f.name === 'tall.mp4') && waiting(chat).length === 1);
  await choose(page, /snow/i);
  // The Wi-Fi drops, so the box still has the phone's.
  await page.until('the box was asked to let go', () => drops > 0);
  await page.until('the tile is chosen', async () => /snow/i.test((await chosen(page)).join()));
  await page.tab.reload();
  await page.until('the form is there again', async () => (await chosen(page)).length === 1);
  assert.match((await chosen(page)).join(), /snow/i);
  assert.deepEqual(await page.files(), []);
}, VIDEOS));

test('a tile tapped while a file is on its way is kept', (use) => use([CHOOSE], async (chat) => {
  const gate = held();
  const page = await chat.page({ meet: ({ path: at }) => (at.startsWith('/api/chat/file?') ? gate.promise : undefined) });
  await page.ask('Do it');
  await open(page, 'From GitHub');
  await choose(page, /snow/i);
  await page.pick('Video', FILMS.tall);
  await page.until('it is going', async () => (await page.files()).length === 1);
  await choose(page, /snow/i);
  await page.until('the file is off the page', async () => !(await page.files()).length);
  assert.match((await chosen(page)).join(), /snow/i);
  gate.go();
}, VIDEOS));

test('sixty videos can be chosen from', (use) => use([CHOOSE], async (chat) => {
  const page = await chat.asked();
  await open(page, 'From GitHub');
  await page.until('they are there', async () => (await choices(page)).length > 3);
  await choose(page, 'v1.mp4');
  await page.until('it is chosen', async () => (await chosen(page)).join() === 'v1.mp4');
}, { files: Object.fromEntries(Array.from({ length: 60 }, (x, i) => ['christmas/v' + (i + 1) + '.mp4', 'x'])) }));

test('moving the slider moves the picture', (use) => use([], async (chat) => {
  const page = await opened(chat);
  await open(page, 'Added on this box', 2); // the third field for a picture is the top of the sign
  await choose(page, 'beach.jpg');
  for (const [key, colour] of [['Home', 'red'], ['End', 'blue']]) {
    await slide(page, key);
    await page.until('the picture is moved to its ' + colour + ' end', async () => (await colourOf(page, 'The one you chose')).colour === colour);
  }
  const { shape } = await colourOf(page, 'The one you chose');
  const { shape: sign } = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'pages', 'designs.json'), 'utf8'))['espresso-station'].form[2].fields[0];
  assert.ok(Math.abs(shape - sign) < 0.02, shape + ' is the shape of the sign\'s top');
}, TOP));

test('another picture starts in the middle', (use) => use([], async (chat) => {
  const page = await opened(chat);
  assert.equal(await page.sliderAt(MOVE), 20);
  assert.equal((await colourOf(page, 'The one there now')).colour, 'red');
  await open(page, 'Added on this box', 2);
  await choose(page, 'beach.jpg');
  await page.until('the slider is in the middle', async () => await page.sliderAt(MOVE) === 50);
  assert.equal((await colourOf(page, 'The one you chose')).colour, 'green');
  assert.equal(await valueOf(page, MOVE), 50);
  // Chosen no more, the one there is as it was.
  await choose(page, 'beach.jpg');
  await page.until('the slider is back', async () => await page.sliderAt(MOVE) === 20);
  await page.find('image', 'The one there now');
}, TOP));

test('a picture that fits has nothing to move', (use) => use([], async (chat) => {
  const FITS = 'This fits the space exactly.';
  await chat.box.page('mochi-cafe', { 'index.html': SIGN, 'beans.json': JSON.stringify(BEANS), 'cafe.json': JSON.stringify(CAFE), 'photos/cafe-1.png': EXACT });
  const page = await chat.page({ at: ADDRESS });
  await page.shows(FITS);
  assert.deepEqual(await page.all('slider'), []);
  await open(page, 'Added on this box', 2);
  await choose(page, 'beach.jpg');
  await page.isGone(FITS);
  assert.equal(await page.sliderAt(MOVE), 50);
  await choose(page, 'beach.jpg');
  await page.shows(FITS);
  await page.type('First line of the name', 'NEW YEAR');
  await page.save();
  await chat.rest(page.pass);
  const { top, position } = JSON.parse(chat.box.file('mochi-cafe/cafe.json'));
  assert.deepEqual([top, position], ['NEW YEAR', 20]);
}, { ...TOP, smallPicture: async (file) => (/cafe-1/.test(JSON.stringify(file)) ? EXACT : STRIPES) }));

// Moves the slider to one end, by dragging.
async function slide(page, key) {
  const thing = await page.find('slider', MOVE);
  const at = await page.reach(thing);
  await page.tab.touch(key === 'Home' ? at.x + 4 : at.x + at.width - 4, at.middle.y);
  await nap(120);
}

// ---- The form of a page ----

test("a page's form is filled in and saved on the phone", (use) => use([], async (chat) => {
  const page = await opened(chat);
  await page.type('Grind', '12');
  await page.save();
  await page.shows('Saved: Regular, grind.');
  assert.deepEqual(JSON.parse(chat.box.file('mochi-cafe/beans.json')), { ...BEANS, regular: { ...BEANS.regular, grind: 12 } });
  assert.deepEqual(JSON.parse(chat.box.file('mochi-cafe/cafe.json')), CAFE);
}, TOP));

// ---- From an address ----

test("an address opens a page's form", (use) => use(() => { throw new Error('nothing is sent'); }, async (chat) => {
  const page = await opened(chat);
  await page.shows('The page mochi-cafe');
  assert.equal(await page.holds('Small line'), 'Good morning');
  assert.equal(chat.ai.sent.length, 0);
  assert.equal(await page.tab.js('location.hash.includes("edit")'), false);
  assert.equal(await page.kept('tvbox-chat-edit'), null);
  // Closed, it stays so, also when the page is loaded again.
  await page.tap('Not now');
  await page.isGone('The page mochi-cafe');
  await page.tab.reload();
  await page.until('the chat opens', async () => (await page.on()) === 'talk');
  await nap(500);
  assert.equal(await page.has('The page mochi-cafe'), false);
  // And in a tab that is open.
  await page.tab.js('location.hash = "#edit=mochi-cafe"');
  await page.shows('The page mochi-cafe');
  assert.deepEqual(page.tab.errors, []);
}, TOP));

test('an address asks for the PIN first', (use) => use([], async (chat) => {
  await chat.ready();
  const page = await opened(chat, { new: true, waits: false });
  await page.until('it asks for the PIN', async () => (await page.on()) === 'enter');
  await page.tab.reload(); // as the app does for a new version
  await page.until('it asks for the PIN', async () => (await page.on()) === 'enter');
  await page.type('PIN', PIN);
  await page.tap('Open the chat');
  await page.shows('The page mochi-cafe');
  assert.equal(chat.ai.sent.length, 0);
}, TOP));

test('an address leaves an open form alone', (use) => use([CHOOSE], async (chat) => {
  await signOn(chat);
  const page = await chat.page();
  await chat.call('/api/chat/edit', { page: 'mochi-cafe' }, page.pass);
  await page.wake();
  await page.shows('The page mochi-cafe');
  await page.type('Small line', 'Snow today');
  const id = (await chat.talk(page.pass)).form.createSurface.surfaceId;
  await page.tab.js('location.hash = "#edit=mochi-cafe"');
  await page.shows('Finish the form first, or tap Not now.');
  assert.equal((await chat.talk(page.pass)).form.createSurface.surfaceId, id);
  assert.equal(await page.holds('Small line'), 'Snow today');
}, TOP));

test('an address waits while the box is busy', (use) => {
  const answer = held();
  return use([answer.promise], async (chat) => {
    const other = await chat.page();
    await signOn(chat);
    await chat.ask(other.pass, 'Wait');
    const page = await chat.page({ new: true, waits: false, at: ADDRESS });
    await page.until('it asks for the PIN', async () => (await page.on()) === 'enter');
    await page.type('PIN', PIN);
    await page.tap('Open the chat');
    await page.shows('The box is busy with another request. Try again in a moment.');
    answer.go({ words: 'Done.' });
    await page.shows('The page mochi-cafe');
    await page.isGone('The box is busy with another request. Try again in a moment.');
  }, TOP);
});

run();
