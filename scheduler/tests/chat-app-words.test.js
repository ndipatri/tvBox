// Tests for what the chat's app shows and how it is read, copied and filled in,
// on a phone (chat-phone.js), run with Node: node scheduler/tests/chat-app-words.test.js
'use strict';
const assert = require('assert');
const { suite, png, nap, TEXT } = require('./chat-phone.js');
const { FAMILY, KEY, PIN, text, button, formOf, NAME, GRIND, STARTS, STOPS, FIRST_DAY, PICTURES, PICK, PICK_BOX, photosOf, listOf, FAMILY_ITEM } = require('./chat-box.js');

const { PARTS } = require('../form.js');

const { test, run } = suite();
const told = (chat, n = 1) => chat.results(n)[0].parts[0];
const NEEDED = [{ call: 'required', message: 'Pick one.' }];
const answersOf = (...words) => words.map((w) => ({ label: w, value: w.toLowerCase() }));
const FIXED = { cafe: { 'bag.png': png(120, 90, [30, 90, 200]) } };

// A form with every part the box has, each with everything it may have.
const EVERY = [
  text('says', 'Fill in what you like.'), { ...text('small', 'All of it can stay as it is.'), variant: 'caption' }, { id: 'line', component: 'Divider' },
  { id: 'bag', component: 'Image', url: 'cafe/bag.png', description: 'The bag now' },
  { ...NAME, placeholder: 'Milano' }, { id: 'notes', component: 'TextField', variant: 'longText', label: 'Notes', path: '/notes', placeholder: 'Chocolate, cherry' }, GRIND,
  { id: 'card', component: 'Card', child: 'row_words' }, { id: 'row_words', component: 'Row', children: ['left_words', 'right_words'] }, text('left_words', 'Side by'), text('right_words', 'side'),
  { id: 'decaf', component: 'CheckBox', label: 'Decaf too', path: '/decaf' },
  { id: 'size', component: 'ChoicePicker', label: 'Size', path: '/size', options: answersOf('Small', 'Large'), checks: NEEDED },
  { id: 'days', component: 'ChoicePicker', variant: 'multipleSelection', label: 'Days', path: '/days', options: answersOf('Monday', 'Tuesday') },
  { id: 'roast', component: 'ChoicePicker', label: 'Roast', path: '/roast', options: answersOf('Light', 'Dark') },
  { id: 'share', component: 'Slider', label: 'Milk', path: '/milk', min: 0, max: 10, steps: 10 },
  STARTS, FIRST_DAY, { id: 'photo', component: 'PhotoPicker', label: 'A photo', path: '/photo' }, PICTURES, PICK,
];
const HELD = { regular: { name: 'Milano', grind: 11 }, notes: 'Cherry', decaf: true, size: ['small'], days: ['monday'], roast: ['dark'], milk: 4, starts: '17:00', first: '12-01' };
const NAMES = {
  textbox: ['Coffee', 'Notes', 'Grind', TEXT], checkbox: ['Decaf too', 'Monday', 'Tuesday', 'party.mp4', 'cake.jpg', 'beach.jpg'], radio: ['Small', 'Large'], slider: ['Milk'],
};
const fullForm = async (chat, options) => {
  chat.box.page('cafe', FIXED.cafe);
  const page = await chat.page(options);
  await chat.said(page.pass, 'Show my photos');
  await chat.said(page.pass, 'Now a form');
  await page.wake();
  await page.shows('Fill in what you like.');
  return page;
};
const everything = [{ words: 'Here they are 🎄', calls: [photosOf('photos/00001-beach.jpg', 'photos/00002-cake.jpg')] }, { words: 'Fill it in.', calls: [formOf(EVERY, HELD)] }];

test('the app asks nobody but the box', (use) => use(everything, async (chat) => {
  const page = await fullForm(chat);
  await page.shows('Here they are 🎄');
  for (const words of ['All of it can stay as it is.', 'The bag now', 'Size', 'Days', 'Roast', 'Milk', 'Starts', 'First day', 'A photo', 'Photos and videos', 'In this playlist']) await page.shows(words);
  for (const [role, names] of Object.entries(NAMES)) for (const name of names) await page.find(role, name);
  assert.equal(await page.picked('Roast'), 'Dark');
  assert.equal(await page.time('Starts'), '5:00 PM');
  assert.equal(await page.sliderAt('Milk'), 4);
  assert.equal(await page.holds('Notes'), 'Cherry');
  assert.deepEqual([...new Set(page.tab.asked.filter((r) => !/^(data|blob):/.test(r.url)).map((r) => r.host))], ['tvbox.local']);
  assert.deepEqual(page.tab.errors, []);
}, PICK_BOX));

test('the form with everything has every part there is', () => {
  const [, { components }] = formOf(EVERY);
  assert.deepEqual([...new Set(components.map((c) => c.component))].sort(), [...PARTS].sort());
});

// Something unseen over a field would take the keyboard away again on a slow phone.
test('nothing lies over a field', (use) => use(everything, async (chat) => {
  const page = await fullForm(chat);
  for (const name of ['Coffee', 'Notes', 'Grind']) {
    const { middle } = await page.reach(await page.find('textbox', name));
    assert.equal(await page.tab.js('(() => { const e = document.elementFromPoint(' + middle.x + ', ' + middle.y + '); return e.getAttribute("aria-label") || e.outerHTML.slice(0, 200); })()'), name);
  }
}, PICK_BOX));

test('a screen reader finds everything by name', (use) => use(everything, async (chat) => {
  const nameless = async (page) => {
    const parts = (await page.tab.tree()).filter((x) => ['button', 'textbox', 'checkbox', 'radio', 'slider', 'image', 'link', 'menuitem', 'combobox', 'switch'].includes(x.role));
    assert.ok(parts.length > 1);
    assert.deepEqual(parts.filter((x) => !x.name).map((x) => x.role), []);
  };
  const first = await chat.page({ new: true });
  await nameless(first);
  const page = await fullForm(chat);
  const other = await chat.page({ new: true, waits: false });
  await other.until('it asks for the PIN', async () => (await other.on()) === 'enter');
  await nameless(other);
  await page.reach(await page.find('checkbox', 'party.mp4')); // those in view are asked for
  await page.until('the pictures are there', async () => (await page.all('image')).length >= 6);
  await nameless(page);
  const on = async (role, name) => (await page.find(role, name)).on;
  assert.deepEqual([await on('checkbox', 'Decaf too'), await on('checkbox', 'Monday'), await on('checkbox', 'Tuesday'), await on('radio', 'Small'), await on('radio', 'Large'), await on('checkbox', 'beach.jpg'), await on('checkbox', 'cake.jpg')], [true, true, false, true, false, true, false]);
  assert.ok(await page.isOff('Edit'), 'a list\'s buttons are off while a form is open');
  await page.type('Coffee', '');
  await page.tap('Save');
  await page.shows('Give the coffee\'s name.');
  await page.until('it is said to be wrong', async () => (await page.field('Coffee')).wrong);
  assert.equal((await page.field('Notes')).wrong, false);
}, PICK_BOX));

// ---- Copying ----

const ANSWER = 'Christmas is on until 7:00 PM.';
test('an answer is copied', (use) => use([{ words: ANSWER }], async (chat) => {
  const page = await chat.asked({ first: 'document.addEventListener("copy", () => { const e = document.activeElement; window.copied = e && e.value ? e.value.slice(e.selectionStart, e.selectionEnd) : String(getSelection()); }, true);\n' });
  await page.shows(ANSWER);
  assert.equal(await page.tab.js('isSecureContext'), false);
  const at = await (await page.find('StaticText', ANSWER)).at();
  const copied = (words) => page.until(words + ' is copied', async () => (await page.tab.js('window.copied')) === words);
  // With a finger: held on a word, then Copy.
  await page.tab.touch(at.x + 30, at.y + 14, 700);
  await page.tap('Copy');
  await copied('Christmas');
  await page.shows('Copied');
  // With a mouse and a keyboard.
  await page.tab.drag({ x: at.x + 1, y: at.y + 14 }, { x: at.right + 20, y: at.bottom - 8 });
  await nap(100);
  const control = { key: 'Control', code: 'ControlLeft', windowsVirtualKeyCode: 17 };
  await page.tab.ask('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...control, modifiers: 2 });
  await page.tab.key('c', { code: 'KeyC', vk: 67, modifiers: 2 });
  await page.tab.ask('Input.dispatchKeyEvent', { type: 'keyUp', ...control });
  await copied(ANSWER);
}));

test('a key is pasted', (use) => use([], async (chat) => {
  const page = await chat.page({ new: true });
  const hold = async (letter, does) => page.tab.key(letter, { code: 'Key' + letter.toUpperCase(), vk: letter.toUpperCase().charCodeAt(0), modifiers: 2, commands: [does] });
  await page.tab.js('{ const from = document.createElement("textarea"); from.id = "from"; from.value = ' + JSON.stringify(KEY) + '; document.body.append(from); from.focus(); from.select(); } 1');
  await hold('c', 'copy');
  await page.tab.js('document.getElementById("from").remove()');
  await page.type('The key', '');
  await hold('v', 'paste');
  assert.equal(await page.holds('The key'), KEY);
  await page.type('PIN, 6 to 12 digits', PIN);
  await page.tap('Set up the chat');
  await page.shows('The chat is set up.');
}));

// ---- Words as they are ----

test('signs in words change nothing', (use) => {
  const odd = '**bold** # title <b>b</b>';
  const steps = [{ words: odd, calls: [listOf({ ...FAMILY_ITEM, name: odd, about: odd })] }, { calls: [formOf([{ ...NAME, label: odd }, { ...text('small', odd), variant: 'caption' }])] }];
  return use(steps, async (chat) => {
    const page = await chat.page();
    await chat.said(page.pass, 'A list');
    await chat.said(page.pass, 'A form');
    await page.wake();
    await page.field(odd);
    assert.equal((await page.texts()).filter((t) => t === odd).length, 4, 'the answer, the item twice and the small print');
  }, { files: { 'filters.json': JSON.stringify({ filters: [{ ...FAMILY, name: odd }] }) } });
});

// ---- Fields ----

const formWith = async (chat, label) => { const page = await chat.asked(); await page.shows(label); return page; };

test('a number field holding 0 shows it', (use) => use([{ calls: [formOf([GRIND], { regular: { grind: 0 } })] }, { words: 'Done.' }], async (chat) => {
  const page = await formWith(chat, 'Grind');
  assert.equal(await page.holds('Grind'), '0');
  await page.type('Grind', '7,5');
  assert.equal(await page.holds('Grind'), '7,5');
  await page.save();
  await chat.rest(page.pass);
  assert.ok(told(chat).includes('{"regular.grind":7.5}'), told(chat));
}));

test('a slider stops between whole numbers', (use) => use([{ calls: [formOf([{ id: 'milk', component: 'Slider', label: 'Milk', path: '/milk', min: 0, max: 10 }], { milk: 2.5 })] }, { words: 'Done.' }], async (chat) => {
  const page = await formWith(chat, 'Milk');
  assert.equal(await page.sliderAt('Milk'), 2.5);
  await page.save();
  await chat.rest(page.pass);
  assert.ok(told(chat).includes('{"milk":2.5}'), told(chat));
}));

test('a short choice shows its answers', (use) => {
  const pick = (id, label, count, more) => ({ id, component: 'ChoicePicker', label, path: '/' + id, options: answersOf(...Array.from({ length: count }, (x, i) => label + ' ' + (i + 1))), ...more });
  return use([{ calls: [formOf([pick('a', 'Short', 3, { checks: NEEDED }), pick('b', 'Long', 7, { checks: NEEDED }), pick('c', 'Free', 3)])] }], async (chat) => {
    const page = await formWith(chat, 'Short');
    assert.deepEqual((await page.all('radio')).map((x) => [x.name, x.on]), [['Short 1', false], ['Short 2', false], ['Short 3', false]]);
    assert.deepEqual([await page.picked('Long'), await page.picked('Free')], ['Pick one', 'Pick one']);
    assert.deepEqual((await page.offered('Long')).length, 8);
  });
});

test('a form says nothing is wrong before it is sent', (use) => use([{ calls: [formOf([{ ...NAME, checks: [{ call: 'required', message: 'Give it a name.' }] }])] }], async (chat) => {
  const page = await formWith(chat, 'Coffee');
  await nap(200);
  assert.ok(!(await page.has('Give it a name.')));
  await page.tap('Save');
  await page.shows('Give it a name.');
  await page.type('Coffee', 'Milano');
  await page.isGone('Give it a name.');
}));

test('a clock closed without picking changes nothing', (use) => use([{ calls: [formOf([STOPS], { stops: '21:00' })] }, { words: 'Done.' }], async (chat) => {
  const page = await formWith(chat, 'Stops');
  await page.setTime('Stops', null, 'Cancel');
  assert.equal(await page.time('Stops'), '9:00 PM');
  await page.save();
  await chat.rest(page.pass);
  assert.ok(told(chat).includes('{"stops":"21:00"}'), told(chat));
}));

run();
