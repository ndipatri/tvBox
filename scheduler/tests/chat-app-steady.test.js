// Tests that the chat's page holds still and lets go when it should, on a
// phone (chat-phone.js), run with Node: node scheduler/tests/chat-app-steady.test.js
'use strict';
const assert = require('assert');
const { suite, nap, png, TEXT } = require('./chat-phone.js');
const { held, SEE, PIN, formOf, STOPS } = require('./chat-box.js');

const { test, run } = suite();
const LONG = Array.from({ length: 60 }, (x, i) => 'Line ' + (i + 1)).join('\n');
const LIMIT = 'The most to spend a day, in dollars';
const settings = async (page) => {
  await page.tap('Settings');
  await page.until('Settings is open', async () => (await page.on()) === 'setup');
};

test('a conversation with a picture stays where it is read', (use) => {
  const gate = held();
  let asked = 0;
  return use([{ calls: [SEE] }, { words: LONG }, { calls: [SEE] }, { words: 'Done.' }], async (chat) => {
    const page = await chat.asked({}, 'First words');
    await page.wake();
    await page.until('the picture shows', async () => (await page.all('image')).length > 0);
    await page.ask('Look again');
    await page.shows('Look again');
    await nap(500);
    const { top, bottom } = await page.room();
    for (let i = 0; i < 6; i++) { await page.tab.wheel(-900, 195, (top + bottom) / 2); await nap(60); }
    await nap(200);
    const at = Math.round(await page.y('First words'));
    assert.ok(at > 0, 'the first words are in view: ' + at);
    for (let i = 0; i < 10; i++) { await nap(250); assert.equal(Math.round(await page.y('First words')), at, 'while the box works'); }
    gate.go();
  }, { snapshot: async () => { if (++asked > 1) await gate.promise; return { jpeg: png(96, 54), turned: 0 }; } });
});

test('a key and a PIN don\'t stay in the page', (use) => use([], async (chat) => {
  const page = await chat.page();
  await settings(page);
  await page.type('The key', 'sk-ant-made-up');
  await page.type('The PIN now', PIN);
  await page.type('A new PIN, 6 to 12 digits, or empty to keep it', '999111');
  await page.tap('Take the chat off this box');
  await page.until('it is set up again', async () => (await page.all('heading', 'Set up the chat')).length > 0);
  assert.deepEqual([await page.holds('The key'), await page.holds('PIN, 6 to 12 digits')], ['', '']);
}));

test('words typed after Ask are kept', (use) => use([{ words: 'Hi.' }], async (chat) => {
  let hold = null;
  const page = await chat.page({ answered: async ({ path }) => { if (hold && path === '/api/chat/talk') await hold.promise; } });
  await page.type(TEXT, 'One');
  hold = held();
  await page.sends('/api/chat/ask', () => page.tap('Ask'));
  await page.until('the box took it', async () => (await page.kept('tvbox-chat-words')) !== 'One');
  await page.type(TEXT, 'and next');
  const late = hold;
  hold = null;
  late.go();
  await page.shows('Hi.');
  assert.deepEqual([await page.holds(TEXT), await page.kept('tvbox-chat-words')], ['and next', 'and next']);
}));

test('a limit that is no number is refused', (use) => use([], async (chat) => {
  const page = await chat.page();
  await settings(page);
  await page.type('The PIN now', PIN);
  await page.type(LIMIT, '1e999');
  await page.sends('/api/chat/setup', () => page.tap('Save'));
  await page.until('Save can be tapped again', async () => !(await page.isOff('Save')));
  await page.shows('Choose a daily limit from $0.50 to $50.');
  assert.equal(await page.on(), 'setup');
}));

test('a clock goes with its form', (use) => use([{ calls: [formOf([STOPS], { stops: '21:00' })] }], async (chat) => {
  const page = await chat.asked();
  await page.tapThing(await page.find('button', /^Stops/));
  await page.find('button', 'OK');
  const { form } = await chat.talk(page.pass);
  await chat.call('/api/chat/form/close', { id: form.createSurface.surfaceId }, page.pass); // on the same phone's other tab
  await page.wake();
  await page.until('the clock is gone', async () => (await page.all('button', 'OK')).length === 0);
  await page.until('the conversation is back', async () => (await page.on()) === 'talk');
  assert.deepEqual(page.tab.errors, []);
}));

test('a slider shows the number it sends', (use) => use([{ calls: [formOf([{ id: 'r', component: 'Slider', label: 'Ratio', path: '/r', min: 0, max: 0.01 }], { r: 0.004 })] }], async (chat) => {
  const page = await chat.asked();
  await page.shows('Ratio');
  assert.equal(await page.sliderAt('Ratio'), '0.004');
}));

test('a slider can be moved to its very end', (use) => use([{ calls: [formOf([{ id: 'r', component: 'Slider', label: 'Ratio', path: '/r', min: 0, max: 10.125 }], { r: 4 })] }, { words: 'Saved.' }], async (chat) => {
  const page = await chat.asked();
  await page.shows('Ratio');
  const { x, y, width, height } = await page.reach(await page.find('slider', 'Ratio'));
  await page.tab.touch(x + width - 4, y + height / 2);
  await page.until('it is at its end', async () => (await page.sliderAt('Ratio')) === 10.125);
  await page.save();
  await page.shows('Saved.');
  assert.ok(chat.results(1)[0].parts[0].includes('{"r":10.125}'));
}));

test('a picture of the TV that was missed is asked for again', (use) => use([{ calls: [SEE] }, { words: 'Here.' }], async (chat) => {
  let away = true;
  const page = await chat.asked({ meet: ({ path }) => (away && path.startsWith('/api/chat/picture') ? 'fail' : undefined) });
  await page.shows('Here.');
  await nap(300);
  assert.equal((await page.all('image')).length, 0);
  away = false;
  await settings(page);
  await page.tap('Back to the chat');
  await page.until('the picture shows', async () => (await page.all('image')).length > 0);
}));

// A page that glides takes no taps, but the browser puts the keyboard in the field.
test('a field tapped while the page glides takes what is typed', (use) => {
  const fields = Array.from({ length: 30 }, (x, i) => ({ id: 'f' + i, component: 'TextField', label: 'Field ' + (i + 1) + '.', path: '/f' + i }));
  return use([{ calls: [formOf(fields)] }], async (chat) => {
    const page = await chat.asked();
    await page.shows('Field 1.');
    await nap(400);
    const finger = (type, y) => page.tab.ask('Input.dispatchTouchEvent', { type, touchPoints: y ? [{ x: 195, y }] : [] });
    const inField = () => page.tab.js('(() => { let at = document.activeElement; while (at.shadowRoot && at.shadowRoot.activeElement) at = at.shadowRoot.activeElement; return at.tagName === "INPUT"; })()');
    const flick = async (way) => {
      await finger('touchStart', 400 + way * 120);
      for (let y = 80; y > -120; y -= 40) { await finger('touchMove', 400 + way * y); await nap(12); }
      await finger('touchEnd');
      await nap(60);
    };
    // A tap may land between two fields, and some browsers take one that stops a glide for nothing more.
    for (let tries = 0; !(await inField()); tries++) {
      assert.ok(tries < 12, 'a field is tapped');
      if (tries < 4) await flick(tries % 2 ? -1 : 1); else await nap(400);
      await page.tab.touch(195, 400 + (tries % 3) * 25);
      await nap(150);
    }
    await nap(400);
    await page.tab.write('typed');
    await page.until('the app has it', async () => /typed/.test(await page.kept('tvbox-chat-form') || ''));
  });
});

test('an answer is read out', (use) => use([{ words: 'Christmas is on.' }], async (chat) => {
  const page = await chat.page();
  await page.ask('What is on?');
  await page.shows('Christmas is on.');
  const tree = (await page.tab.ask('Accessibility.getFullAXTree')).nodes;
  const byId = new Map(tree.map((n) => [n.nodeId, n]));
  const live = (n) => Boolean(n) && ((n.properties || []).some((p) => p.name === 'live' && p.value.value === 'polite') || live(byId.get(n.parentId)));
  const said = (text) => tree.filter((n) => n.role.value === 'StaticText' && n.name.value === text);
  assert.ok(said('Christmas is on.').some(live), 'the answer');
  assert.ok(!said('What is on?').some(live), 'not what the person said');
}));

// The keyboard closes when a button is tapped, and the phone gives its room back to the page.
test('an answer can be seen once the keyboard closes', (use) => use([{ calls: [formOf([STOPS])] }], async (chat) => {
  const page = await chat.page();
  await page.type(TEXT, 'Show me the form');
  await page.keyboard(true);
  await page.tap('Ask');
  await page.keyboard(false);
  await page.fills();
  await page.shows('Stops');
  const { top, bottom } = await page.room();
  const at = await page.y('Stops');
  assert.ok(at > top && at < bottom, 'the form is in view: ' + [top, at, bottom]);
}));

test('a tapped button doesn\'t open the keyboard again', (use) => use([{ words: 'Hi.' }], async (chat) => {
  const page = await chat.page();
  await page.type(TEXT, 'Hello');
  await page.keyboard(true);
  await page.tap('Ask');
  await page.shows('Hi.');
  await nap(500);
  assert.equal((await page.texts()).filter((t) => t === 'Hello').length, 1, 'the field is empty for a screen reader too');
  assert.equal(await page.tab.js('/^(INPUT|TEXTAREA)$/.test((document.activeElement.shadowRoot && document.activeElement.shadowRoot.activeElement || document.activeElement).tagName)'), false);
}));

test('the app fills the screen however the field was left', (use) => use([], async (chat) => {
  const page = await chat.page();
  await page.type(TEXT, 'Hello');
  await page.keyboard(true);
  await nap(1300);
  await page.tab.js('(async () => { const f = document.activeElement.shadowRoot && document.activeElement.shadowRoot.activeElement || document.activeElement; f.blur(); await new Promise((over) => setTimeout(over, 80)); f.focus(); })()');
  await nap(200);
  await page.keyboard(false);
  await page.fills();
  assert.equal(await page.kept('tvbox-chat-words'), 'Hello');
}));

run();
