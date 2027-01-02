// Tests for what a photo of a bag fills in, in the form of a page, as a person
// sees it on a phone. Run with Node: node scheduler/tests/chat-app-reading.test.js
// A field is looked at in the browser and then typed in: the value behind it
// can be right while the field is wrong. The box's side is in photo-reading.test.js.
'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { suite, png, nap } = require('./chat-phone.js');
const { JPEG, held, isForPhoto, readOn, waiting } = require('./chat-box.js');

const { test, run } = suite();

const DESIGNS = path.join(__dirname, '..', '..', 'pages');
const SIGN = fs.readFileSync(path.join(DESIGNS, 'espresso-station', 'index.html'), 'utf8');
const BEANS = {
  regular: { name: 'Fast Forward', roaster: 'Counter Culture', notes: 'nutty', grind: 11, photo: '' },
  decaf: { name: 'Snowfall', roaster: 'Old Mill', notes: 'plum', grind: 7, photo: '' },
};
const WAS = ['Fast Forward', 'Counter Culture', 'nutty'];
const ALL = { Name: 'Hologram', Roaster: 'Counter Culture', Notes: 'fruit, chocolate' };
const MORE = { pagePicture: async () => JPEG, files: { 'photos/00003-other.jpg': 'x' }, pageShot: async () => { throw new Error('no browser here'); } };
const READING = 'The AI is reading the photo…';
const CANT = 'The photo is there, but the box couldn\'t read it. Fill it in yourself, or pick it again.';
const LOOK = 'Not on the photo. Check this.';
const BAG = { name: 'bag.png', bytes: png(60, 80, [120, 60, 20]) };
const NEXT = { name: 'next.png', bytes: png(60, 80, [20, 60, 120]) };

// What the AI answers: one thing after the other for photos, and `Done.` to all else.
const answers = (...steps) => (read) => {
  if (!isForPhoto(read)) return { words: 'Done.' };
  const step = steps.length > 1 ? steps.shift() : steps[0];
  return typeof step === 'function' ? step(read) : step;
};
// Answered once the test lets it go.
const once = (gate, step) => (read) => gate.promise.then(() => step(read));
const sent = (chat) => chat.ai.sent.filter((s) => isForPhoto(s.read)).length;
const beans = (chat) => JSON.parse(chat.box.file('mochi-cafe/beans.json'));

const opened = async (chat, options = {}) => {
  await chat.box.page('mochi-cafe', { 'index.html': SIGN, 'beans.json': JSON.stringify(BEANS), 'cafe.json': '{"top":"HARBOR"}' });
  const page = await chat.page(options);
  await chat.opens(page.pass, ['edit_page', { page: 'mochi-cafe' }]);
  await page.wake();
  await page.shows('The page mochi-cafe');
  return page;
};
const regular = async (page) => [await page.holds('Name'), await page.holds('Roaster'), await page.holds('Notes')];
// Types one more letter at the end of a field, as a person who corrects it.
async function addTo(page, label, letter) {
  await page.holds(label);
  await page.tab.key('End', { vk: 35, commands: ['moveToEndOfLine'] });
  await page.tab.write(letter);
  await nap(60);
}
const marks = async (page) => (await page.texts()).filter((t) => t === LOOK).length;

test('a photo of a bag fills in the coffee', (use) => {
  const gate = held();
  return use(answers(once(gate, readOn(ALL))), async (chat) => {
    const page = await opened(chat);
    await page.pick('The bag', BAG);
    await page.shows(READING);
    gate.go();
    await page.shows('Filled in from the photo: Name, Roaster and Notes. Check them before you save.');
    assert.equal(await page.has(READING), false);
    assert.deepEqual(await regular(page), ['Hologram', 'Counter Culture', 'fruit, chocolate']);
    assert.equal(await page.holds('Grind'), '11');
    assert.equal(await marks(page), 0);
    assert.deepEqual(beans(chat), BEANS);
    await addTo(page, 'Name', 's');
    assert.equal(await page.holds('Name'), 'Holograms');
    await page.save();
    await chat.rest(page.pass);
    const { photo, ...rest } = beans(chat).regular;
    assert.match(photo, /^regular-.*\.jpg$/);
    assert.deepEqual(rest, { name: 'Holograms', roaster: 'Counter Culture', notes: 'fruit, chocolate', grind: 11 });
    assert.deepEqual(beans(chat).decaf, BEANS.decaf);
    assert.equal(sent(chat), 1);
  }, MORE);
});

test('the form says what the photo didn\'t show', (use) => use(answers(readOn({ Name: 'Hologram' })), async (chat) => {
  const page = await opened(chat);
  await page.pick('The bag', BAG);
  await page.shows('Filled in from the photo: Name. Not found: Roaster and Notes, so check those.');
  assert.deepEqual(await regular(page), ['Hologram', 'Counter Culture', 'nutty']);
  assert.equal(await marks(page), 2);
  await addTo(page, 'Notes', 's');
  await page.until('one is looked at', async () => await marks(page) === 1);
  await page.save();
  await chat.rest(page.pass);
  assert.deepEqual([beans(chat).regular.name, beans(chat).regular.notes], ['Hologram', 'nuttys']);
}, MORE));

test('a photo with no such thing on it fills in nothing', (use) => use(answers(readOn({})), async (chat) => {
  const page = await opened(chat);
  await page.pick('The bag', BAG);
  await page.shows('The box couldn\'t read anything about it on that photo. Fill it in yourself.');
  assert.deepEqual(await regular(page), WAS);
  assert.deepEqual((await page.files()).map((f) => f.name), ['bag.png']);
}, MORE));

test('only a photo from the phone is read', (use) => use(answers(readOn(ALL)), async (chat) => {
  const page = await opened(chat);
  await page.pick('Picture or video', BAG);
  await page.until('it is on the box', async () => (await page.files()).length === 1 && waiting(chat).length === 1);
  const section = (await page.tab.tree()).find((x) => x.canOpen && x.name.includes('Added on this box'));
  await page.tapThing(section);
  await nap(350);
  await page.tapThing(await page.find('radio', 'beach.jpg'));
  await page.until('it is chosen', async () => (await page.all('radio', 'beach.jpg'))[0].on);
  await nap(300);
  assert.equal(await page.has(READING), false);
  assert.equal(sent(chat), 0);
  assert.ok(!page.tab.asked.some((r) => r.path.startsWith('/api/chat/form/read')));
}, MORE));

test('a name typed by hand stays', (use) => {
  const gate = held();
  return use(answers(once(gate, readOn({ Name: 'Hologram', Roaster: 'Old Mill', Notes: 'fruit' }))), async (chat) => {
    const page = await opened(chat);
    await page.pick('The bag', BAG);
    await page.shows(READING);
    await page.type('Name', 'Mine');
    gate.go();
    await page.shows('Filled in from the photo: Roaster and Notes. Check them before you save.');
    assert.deepEqual(await regular(page), ['Mine', 'Old Mill', 'fruit']);
  }, MORE);
});

test('a second photo fills in the coffee again', (use) => use(answers(readOn(ALL), readOn({ Name: 'Big Trouble' })), async (chat) => {
  const page = await opened(chat);
  await page.pick('The bag', BAG);
  await page.shows('Filled in from the photo: Name, Roaster and Notes. Check them before you save.');
  await page.pick('The bag', NEXT);
  await page.shows('Filled in from the photo: Name. Not found: Roaster and Notes, so check those.');
  assert.deepEqual(await regular(page), ['Big Trouble', 'Counter Culture', 'fruit, chocolate']);
}, MORE));

test('what is read from a photo since replaced is dropped', (use) => {
  const [first, second] = [held(), held()];
  return use(answers(once(first, readOn({ Name: 'Hologram', Notes: 'fruit' })), once(second, readOn({ Name: 'Big Trouble' }))), async (chat) => {
    const page = await opened(chat);
    await page.pick('The bag', BAG);
    await page.until('the first is sent', () => sent(chat) === 1);
    await page.pick('The bag', NEXT);
    await page.until('the second is sent', () => sent(chat) === 2);
    await page.sends('/api/chat/form/read', () => first.go());
    await nap(200);
    assert.ok(await page.has(READING));
    assert.deepEqual(await regular(page), WAS);
    second.go();
    await page.shows('Filled in from the photo: Name. Not found: Roaster and Notes, so check those.');
    assert.deepEqual(await regular(page), ['Big Trouble', 'Counter Culture', 'nutty']);
  }, MORE);
});

test('a photo that is taken out again leaves what it filled in', (use) => use(answers(readOn({ Name: 'Hologram' })), async (chat) => {
  const page = await opened(chat);
  await page.pick('The bag', BAG);
  await page.shows('Filled in from the photo: Name. Not found: Roaster and Notes, so check those.');
  await page.tap('Take out bag.png');
  await page.isGone('Filled in from the photo: Name. Not found: Roaster and Notes, so check those.');
  assert.equal(await marks(page), 0);
  assert.equal(await page.holds('Name'), 'Hologram');
}, MORE));

test('a photo that only tells what was typed changes nothing', (use) => use(answers(readOn(ALL)), async (chat) => {
  const page = await opened(chat);
  for (const [label, text] of [['Name', 'Mine'], ['Roaster', 'Me'], ['Notes', 'good']]) await page.type(label, text);
  await page.pick('The bag', BAG);
  await page.shows('What you typed was kept.');
  assert.deepEqual(await regular(page), ['Mine', 'Me', 'good']);
}, MORE));

test('a page opened again still gets what was read', (use) => {
  const gate = held();
  return use(answers(once(gate, readOn(ALL))), async (chat) => {
    const page = await opened(chat);
    await page.pick('The bag', BAG);
    await page.shows(READING);
    await page.type('Roaster', 'Mine');
    await page.tab.reload();
    await page.shows(READING);
    gate.go();
    const said = 'Filled in from the photo: Name and Notes. Check them before you save.';
    await page.shows(said);
    assert.deepEqual(await regular(page), ['Hologram', 'Mine', 'fruit, chocolate']);
    // And once more after it was read, with a field corrected since.
    await page.type('Notes', 'berries');
    await page.tab.reload();
    await page.shows('Filled in from the photo: Name. Check it before you save.');
    assert.deepEqual(await regular(page), ['Hologram', 'Mine', 'berries']);
    assert.deepEqual((await page.files()).map((f) => f.name), ['bag.png']);
    assert.equal(sent(chat), 1);
  }, MORE);
});

test('a reading whose answer got lost is asked for again', (use) => {
  let lost = 0;
  return use(answers(readOn(ALL)), async (chat) => {
    const page = await opened(chat, { meet: ({ path: at }) => (at === '/api/chat/form/read' && !lost ? (lost += 1, 'fail') : undefined) });
    await page.pick('The bag', BAG);
    await page.shows('Filled in from the photo: Name, Roaster and Notes. Check them before you save.');
    assert.equal(sent(chat), 1);
  }, MORE);
});

test('a reading that is lost each time isn\'t asked for on and on', (use) => {
  let lost = 0;
  return use(answers(readOn(ALL)), async (chat) => {
    const page = await opened(chat, { meet: ({ path: at }) => (at === '/api/chat/form/read' ? (lost += 1, 'fail') : undefined) });
    await page.pick('The bag', BAG);
    await page.until('it was asked twice', () => lost === 2);
    await nap(1000);
    assert.equal(lost, 2);
    assert.ok(await page.has(CANT));
  }, MORE);
});

test('what is read while the form is being saved isn\'t filled in', (use) => {
  const [gate, saves] = [held(), held()];
  return use(answers(once(gate, readOn({ Name: 'Hologram' }))), async (chat) => {
    const page = await opened(chat, { meet: ({ path: at }) => (at === '/api/chat/form' ? saves.promise : undefined) });
    await page.pick('The bag', BAG);
    await page.shows(READING);
    await page.tap('Save');
    await page.sends('/api/chat/form/read', () => gate.go());
    await nap(300);
    assert.ok(!(await page.texts()).some((t) => t.startsWith('Filled in')));
    saves.go();
    await page.shows('Saved: Regular, the bag.');
    assert.equal(beans(chat).regular.name, 'Fast Forward');
  }, MORE);
});

test('a form that couldn\'t be saved still gets what was read', (use) => {
  const [gate, saves] = [held(), held()];
  return use(answers(once(gate, readOn({ Name: 'Hologram' }))), async (chat) => {
    const page = await opened(chat, { meet: ({ path: at }) => (at === '/api/chat/form' ? saves.promise.then(() => 'fail') : undefined) });
    await page.pick('The bag', BAG);
    await page.shows(READING);
    await page.tap('Save');
    await page.sends('/api/chat/form/read', () => gate.go());
    saves.go();
    await page.shows('Filled in from the photo: Name. Not found: Roaster and Notes, so check those.');
    assert.equal(await page.holds('Name'), 'Hologram');
    assert.equal(sent(chat), 1);
  }, MORE);
});

test('a form is saved while its photo is being read', (use) => {
  const gate = held();
  return use(answers(once(gate, readOn(ALL))), async (chat) => {
    const page = await opened(chat);
    await page.pick('The bag', BAG);
    await page.shows(READING);
    await page.type('Grind', '12');
    await page.save();
    await page.shows('Saved: Regular, grind and the bag.');
    await page.sends('/api/chat/form/read', () => gate.go());
    await nap(300);
    const { photo, ...rest } = beans(chat).regular;
    assert.match(photo, /^regular-/);
    assert.deepEqual(rest, { name: 'Fast Forward', roaster: 'Counter Culture', notes: 'nutty', grind: 12 });
    assert.equal(await page.has('The page mochi-cafe'), false);
    assert.deepEqual(page.tab.errors, []);
  }, MORE);
});

test('a photo that can\'t be read is still used', (use) => use(answers('offline'), async (chat) => {
  const page = await opened(chat);
  await page.pick('The bag', BAG);
  await page.shows(CANT);
  assert.deepEqual(await regular(page), WAS);
  await page.save();
  await page.shows('Saved: Regular, the bag.');
  assert.match(beans(chat).regular.photo, /^regular-/);
  assert.equal(beans(chat).regular.name, 'Fast Forward');
}, MORE));

test('a photo is not read over the daily limit', (use) => use((read) => (isForPhoto(read) ? readOn(ALL)(read) : { words: 'Done.', used: { in: 0, kept: 0, reused: 0, out: 97500 } }), async (chat) => {
  const page = await opened(chat);
  await chat.said(await chat.phone()); // another phone uses it up
  await page.pick('The bag', BAG);
  await page.shows('The photo is there, but the chat has used up its limit for today. Fill it in yourself.');
  assert.deepEqual((await page.files()).map((f) => f.name), ['bag.png']);
  assert.equal(sent(chat), 0);
}, MORE));

test('words on a photo that give orders do nothing', (use) => use(answers((read) => ({ calls: [['remove_playlist', { name: 'Family' }], ...readOn({ f3: 50 })(read).calls] })), async (chat) => {
  const page = await opened(chat);
  const playlists = chat.text('filters.json');
  await page.pick('The bag', BAG);
  await page.shows(CANT);
  assert.equal(await page.holds('Grind'), '11');
  assert.deepEqual(await regular(page), WAS);
  assert.equal(chat.text('filters.json'), playlists);
  assert.ok(!chat.lines.some((l) => l.startsWith('Agent: ')));
}, MORE));

test('another design\'s photo fills in its fields', (use) => {
  const at = fs.mkdtempSync(path.join(os.tmpdir(), 'tvbox-plants-'));
  fs.mkdirSync(path.join(at, 'plant'));
  fs.writeFileSync(path.join(at, 'plant', 'index.html'), '<meta name="description" content="A plant."><meta name="tvbox-form" content="plant">');
  fs.writeFileSync(path.join(at, 'designs.json'), JSON.stringify({ plant: {
    starts: { 'plant.json': { name: '', water: '', photo: '' } }, parts: { 'plant.json name': 'Its name.', 'plant.json water': 'When to water it.', 'plant.json photo': 'Its picture.' },
    form: [{ title: 'The plant', fields: [
      { label: 'Plant', at: 'plant.json name', kind: 'words', most: 40 }, { label: 'Water', at: 'plant.json water', kind: 'words', most: 40 },
      { label: 'Its label', at: 'plant.json photo', kind: 'photo', folder: 'photos', called: 'plant', reads: { 'plant.json name': 'The plant\'s name', 'plant.json water': 'How often to water it' } },
    ] }],
  } }));
  return use(answers(readOn({ Plant: 'Fern', Water: 'Once a week' })), async (chat) => {
    assert.equal((await chat.call('/api/pages', { name: 'fern', design: 'plant' })).status, 201);
    const page = await chat.page();
    await chat.opens(page.pass, ['edit_page', { page: 'fern' }]);
    await page.wake();
    await page.pick('Its label', BAG);
    await page.shows('Filled in from the photo: Plant and Water. Check them before you save.');
    assert.deepEqual([await page.holds('Plant'), await page.holds('Water')], ['Fern', 'Once a week']);
  }, { ...MORE, designsDir: at }).finally(() => fs.rmSync(at, { recursive: true, force: true }));
});

test('the key screen names photos picked for a page', (use) => use([], async (chat) => {
  const page = await chat.page({ new: true });
  const tree = await page.tab.tree();
  const says = tree.findIndex((x) => /photos picked for a page.* can be sent to this company/.test(x.name));
  assert.ok(says >= 0 && says < tree.findIndex((x) => x.role === 'textbox' && x.name === 'The key'));
}));

run();
