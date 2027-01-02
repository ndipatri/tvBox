// Tests for the form of a page the box hosts (scheduler/page_form.js), as the
// chat shows and saves it, run with Node:
//   node scheduler/tests/page_form.test.js
// A script stands in for ffmpeg; what it makes is in page_video.test.js.
'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const forms = require('../form.js');
const { KINDS, fieldsOf, formOf } = require('../page_form.js');
const {
  withChat, until, words, last, refusal, JPEG, formNow, mcpUse, sendFile, waiting, uploads, held,
} = require('./chat-box.js');

const CLIP = Buffer.from('\0\0\0\x18ftypisom a film of the party'); // no film starts as text does
let passed = 0;
const tests = [];
function test(name, fn) { tests.push([name, fn]); }

const DESIGNS = path.join(__dirname, '..', '..', 'pages');
const SIGN = fs.readFileSync(path.join(DESIGNS, 'espresso-station', 'index.html'), 'utf8');
const ALL = JSON.parse(fs.readFileSync(path.join(DESIGNS, 'designs.json'), 'utf8'));
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'page-form-'));

// ---- A box with a sign, and a phone ----

const BEANS = {
  regular: { name: 'Milano', roaster: 'Old Mill', notes: 'cocoa', grind: 11, photo: 'bag.jpg' },
  decaf: { name: 'Snowfall', roaster: 'Old Mill', notes: 'plum', grind: 7, photo: 'bag.jpg' },
  extra: 'kept',
};
const CAFE = { top: 'HARBOR', bottom: 'CAFE', line: 'Good morning', picture: 'cafe-1.jpg', position: 20 };
const SNOWY = 'christmas/snowy window.mp4';
const json = (v) => JSON.stringify(v);
const SIGN_FILES = { 'index.html': SIGN, 'beans.json': json(BEANS), 'cafe.json': json(CAFE), 'photos/bag.jpg': 'bag', 'photos/cafe-1.jpg': 'cafe' };
const EDIT = { calls: [['edit_page', { page: 'mochi-cafe' }]] };

// A script in ffmpeg's place, and one in ffprobe's that says how long every video is.
function film({ script = 'echo made > "$out"', seconds = 2 } = {}) {
  const at = fs.mkdtempSync(path.join(dir, 'bin-'));
  const write = (name, text) => { fs.writeFileSync(path.join(at, name), '#!/bin/bash\n' + text + '\n', { mode: 0o755 }); return path.join(at, name); };
  return {
    ffmpeg: write('ffmpeg', 'for a in "$@"; do out="$a"; done\n' + script),
    ffprobe: write('ffprobe', `while [ -e "$(dirname "$0")/hold" ]; do sleep 0.02; done; echo '{"streams":[{"index":0,"codec_type":"video","duration":"${seconds}","avg_frame_rate":"30/1"}]}'`),
    holdProbe: () => { fs.writeFileSync(path.join(at, 'hold'), ''); return () => fs.rmSync(path.join(at, 'hold')); },
    go: () => fs.writeFileSync(path.join(at, 'go'), ''),
  };
}
let shots = 0;
// Goes on once the test says go.
const WAITS = 'echo out_time_us=800000; while [ ! -e "$(dirname "$0")/go" ]; do sleep 0.02; done; echo made > "$out"';

// Runs use(chat, pass) on a box with the sign mochi-cafe and a phone.
function withSign(use, { steps = [], pages = { 'mochi-cafe': SIGN_FILES }, videos = film(), files = {}, ...more } = {}) {
  return withChat(steps, async (chat) => {
    for (const [name, of] of Object.entries(pages)) await chat.box.page(name, of);
    await use(chat, await chat.ready());
  }, {
    files: { [SNOWY]: '\0\0\0 a film', ...files }, pageVideo: videos,
    pagePicture: async (file) => Buffer.from('made from ' + fs.readFileSync(file, 'latin1').slice(0, 30)),
    pageShot: async () => { const file = path.join(dir, 'shot-' + shots++); fs.writeFileSync(file, 'the page'); return { file }; }, ...more,
  });
}
const openPage = (chat, pass, page = 'mochi-cafe') => chat.call('/api/chat/edit', { page }, pass);
const opened = async (chat, pass, page) => {
  const r = await openPage(chat, pass, page);
  assert.equal(r.status, 200, json(r.json));
  return formIn(chat, pass);
};
// The open form, by its sections' titles and its fields' labels: at('Decaf', 'Grind') is the part's id.
async function formIn(chat, pass) {
  const form = await formNow(chat, pass);
  const byId = new Map(form.components.map((c) => [c.id, c]));
  const section = (title) => form.components.find((c) => c.component === 'Column' && c.id !== 'root' && byId.get(c.children[0]).text === title);
  const part = (title, label) => section(title).children.map((id) => byId.get(id)).find((c) => c.label === label);
  const { dataModel } = (await chat.talk(pass)).form.createSurface;
  return Object.assign(form, { part, holds: (title, label) => forms.at(dataModel, part(title, label).value['@path']) });
}
// What is put in, as [[section, label, value]], and Save.
const message = (form, changes) => form.message('save', Object.fromEntries(changes.map(([title, label, value]) => [form.part(title, label).id, value])));
const send = (chat, pass, form, changes) => chat.call('/api/chat/form', { id: form.id, message: message(form, changes) }, pass);
const saved = async (chat, pass, form, changes) => {
  const r = await send(chat, pass, form, changes);
  assert.ok([200, 202].includes(r.status), json(r.json));
  return chat.rest(pass);
};
const dataOf = (chat, file, page = 'mochi-cafe') => { const b = chat.box.file(page + '/' + file); return b && JSON.parse(b); };
const photosOn = async (chat, page = 'mochi-cafe') => (await chat.box.files(page)).filter((f) => f.startsWith('photos/'));
const versionsOf = async (chat, page = 'mochi-cafe') => (await chat.call('/api/pages/versions?name=' + page)).json.map((v) => v.version);
const everything = (chat) => fs.readdirSync(path.join(chat.box.root, 'pages'), { recursive: true }).map(String).sort();
const NOW = '2026-12-21-18-00-00'; // by the box's clock
const GRIND = ['Decaf', 'Grind', 6.5];

// ---- What a design says ----

test("a design's form fits its data", () => {
  for (const [name, { form, parts, starts }] of Object.entries(ALL)) {
    if (!form) continue;
    const fields = fieldsOf(form);
    assert.deepEqual(fields.map((f) => f.at).sort(), Object.keys(parts).sort(), name);
    assert.equal(new Set(form.map((s) => s.title)).size, form.length, 'each section has its own title');
    for (const f of fields) {
      const { label, at, kind, title, id, file, keys, ...rest } = f;
      assert.ok(label && KINDS[kind], at + ' is of a kind there is');
      assert.ok(Object.keys(rest).every((k) => KINDS[kind].includes(k)), at);
      if (f.place) assert.equal(fields.find((g) => g.at === f.place).kind, 'slider');
    }
    for (const data of [starts, {}]) {
      const read = forms.read(formOf(form, name, data).given, { items: [], playlists: [] }, true);
      assert.ok(!read.wrong, read.wrong);
    }
  }
  const sign = fs.readFileSync(path.join(DESIGNS, 'espresso-station', 'index.html'), 'utf8');
  assert.match(sign, /<meta name="tvbox-form" content="espresso-station">/);
});

test('another design has its own form', () => {
  const at = fs.mkdtempSync(path.join(dir, 'designs-'));
  fs.writeFileSync(path.join(at, 'designs.json'), json({ 'menu-board': {
    starts: { 'menu.json': { soup: { name: '', price: '' } } },
    parts: { 'menu.json soup.name': 'Its name.', 'menu.json soup.price': 'Its price.' },
    form: [{ title: 'Soup', fields: [
      { label: 'Name', at: 'menu.json soup.name', kind: 'words', most: 30 }, { label: 'Price', at: 'menu.json soup.price', kind: 'number', min: 0, max: 100 },
    ] }],
  } }));
  fs.mkdirSync(path.join(at, 'menu-board'));
  fs.writeFileSync(path.join(at, 'menu-board', 'index.html'), '<meta name="description" content="A menu."><meta name="tvbox-form" content="menu-board">');
  return withSign(async (chat, pass) => {
    assert.equal((await chat.call('/api/pages', { name: 'lunch', design: 'menu-board' })).status, 201);
    await chat.box.put('lunch', 'menu.json', json({ soup: { name: 'Leek', price: 6 } }));
    const form = await opened(chat, pass, 'lunch');
    assert.deepEqual(form.components.filter((c) => c.value).map((c) => c.label), ['Name', 'Price']);
    assert.deepEqual([form.holds('Soup', 'Name'), form.holds('Soup', 'Price')], ['Leek', 6]);
    await saved(chat, pass, form, [['Soup', 'Price', 6.5]]);
    assert.deepEqual(dataOf(chat, 'menu.json', 'lunch'), { soup: { name: 'Leek', price: 6.5 } });
  }, { designsDir: at, pages: {} });
});

// ---- Opening it ----

test("a page's form is shown filled in", () => withSign(async (chat, pass) => {
  await chat.said(pass, 'Change the cafe sign');
  const form = await formIn(chat, pass);
  assert.deepEqual(['Name', 'Roaster', 'Notes', 'Grind'].map((l) => form.holds('Decaf', l)), ['Snowfall', 'Old Mill', 'plum', 7]);
  assert.deepEqual(['First line of the name', 'Second line of the name', 'Small line', 'Move the picture'].map((l) => form.holds('The cafe', l)), ['HARBOR', 'CAFE', 'Good morning', 20]);
  assert.deepEqual([form.part('Decaf', 'The bag').now, form.part('The cafe', 'Picture or video').now], ['mochi-cafe/photos/bag.jpg', 'mochi-cafe/photos/cafe-1.jpg']);
  const top = form.part('The cafe', 'Picture or video');
  assert.deepEqual([top.mover, top.middle], [form.part('The cafe', 'Move the picture').id, 50]);
  assert.ok(top.options.some((o) => o.value === SNOWY) && form.part('Decaf', 'The bag').options.every((o) => /\.jpg$/.test(o.value)), 'videos only where one can go');
  // The pictures it has now, in their order, with a still for a video.
  const shown = await Promise.all([0, 1, 2, 3].map((n) => chat.call('/api/chat/form/picture/' + n, undefined, pass)));
  assert.deepEqual(shown.map((r) => [r.status, r.status === 200 && String(r.bytes)]), [[200, 'bag'], [200, 'bag'], [200, 'cafe'], [404, false]]);
  assert.equal(chat.ai.sent.length, 1);
}, { steps: [EDIT] }));

test('a video on the page shows as a still in its form', () => withSign(async (chat, pass) => {
  const form = await opened(chat, pass);
  assert.equal(form.part('The cafe', 'Picture or video').now, 'mochi-cafe/photos/top.mp4');
  const still = await chat.call('/api/chat/form/picture/2', undefined, pass);
  assert.deepEqual([still.status, String(still.bytes)], [200, 'small top.mp4']);
}, { pages: { 'mochi-cafe': { ...SIGN_FILES, 'cafe.json': json({ ...CAFE, picture: 'top.mp4' }), 'photos/top.mp4': 'film' } } }));

test('a page without a form says so', async () => {
  const pages = {
    harbor: { 'index.html': '<title>Harbor</title>' },
    older: { ...SIGN_FILES, 'index.html': SIGN.replace(/<meta name="tvbox-form".*/, '') },
    broken: { ...SIGN_FILES, 'beans.json': '{ not json' },
  };
  const whys = {
    harbor: /^The page harbor has no form\. Use read_page/,
    older: /^The page older is from before its design, espresso-station, had a form\. Use read_page/,
    broken: /^beans\.json isn't JSON/,
    gone: /^There's no page called gone\. list_pages says/,
  };
  for (const [page, why] of Object.entries(whys)) {
    await withSign(async (chat, pass) => {
      const talk = await chat.said(pass);
      assert.deepEqual([talk.form, last(talk)], [null, 'Done.']);
      const [got, after] = chat.results();
      assert.ok(got.error);
      assert.match(got.parts[0], why);
      assert.match(got.parts[0], /Nothing was shown\.$/);
      assert.match(after.parts[0], /^Not done: the form comes first/);
      assert.ok((await openPage(chat, pass, page)).status >= 400);
      assert.equal((await chat.talk(pass)).form, null);
    }, { pages, steps: [{ calls: [['edit_page', { page }], ['switch_playlist', { name: 'Family', on: false }]] }] });
  }
});

test("nothing after a page's form is done", () => withSign(async (chat, pass) => {
  await chat.said(pass);
  assert.equal(chat.ai.sent.length, 1, 'the AI isn\'t asked again');
  await saved(chat, pass, await formIn(chat, pass), [GRIND]);
  await chat.said(pass, 'And now?');
  const [shown, after] = chat.results(1);
  assert.ok(!shown.error);
  assert.match(shown.parts[0], /^Shown\./);
  assert.match(after.parts[0], /^Not done: the form comes first/);
}, { steps: [{ calls: [['edit_page', { page: 'mochi-cafe' }], ['switch_playlist', { name: 'Family', on: false }]] }] }));

test("many phones don't fill the box", () => {
  const gate = held();
  return withSign(async (chat) => {
    const [slow, withForm, quietest, ...others] = Array.from({ length: 50 }, () => chat.phone());
    const began = chat.clock.ms;
    for (const [i, pass] of [quietest, ...others].entries()) {
      chat.clock.ms = began + 10000 + i * 1000;
      await chat.said(pass, 'Hello');
    }
    // The quietest of all is being worked on, and the next quietest has only a form.
    chat.clock.ms = began + 2000;
    const { id } = await opened(chat, withForm);
    chat.clock.ms = began + 1000;
    await chat.ask(slow, 'Something slow');
    chat.clock.ms = began + 120000;
    const another = chat.phone();
    assert.deepEqual((await chat.talk(another)).messages, []);
    gate.go({ words: 'At last.' });
    assert.equal(last(await chat.rest(slow)), 'At last.');
    assert.equal(last(await chat.said(another, 'And me?')), 'Hi.');
    assert.equal((await chat.talk(withForm)).form.createSurface.surfaceId, id, 'the form is still open');
    for (const pass of [slow, another, ...others]) assert.ok((await chat.talk(pass)).messages.length, 'the rest are as they were');
    assert.deepEqual((await chat.talk(quietest)).messages, [], 'the quietest starts empty');
  }, { steps: (read) => (/Something slow/.test(read.turns.at(-1).said) ? gate.promise : { words: 'Hi.' }) });
});

test('an empty conversation makes room first', () => withSign(async (chat) => {
  const phones = Array.from({ length: 49 }, () => chat.phone());
  for (const pass of phones) {
    chat.clock.ms += 1000;
    await chat.said(pass, 'Hello');
  }
  chat.clock.ms += 1000;
  await chat.talk(chat.phone());
  chat.clock.ms += 1000;
  await chat.said(chat.phone(), 'Hello');
  assert.ok((await chat.talk(phones[0])).messages.length, 'the quietest is still there');
}, { steps: () => ({ words: 'Hi.' }) }));

test('a request from no phone opens no form', () => withSign(async (chat, pass) => {
  assert.equal((await openPage(chat, null)).status, 400);
  assert.equal((await chat.talk(pass)).form, null);
}));

test("a page's form doesn't open over another, nor while the box is busy", () => withSign(async (chat, pass) => {
  const first = await opened(chat, pass);
  refusal(await openPage(chat, pass), 409, 'Finish the form first, or tap Not now.');
  assert.equal((await formNow(chat, pass)).id, first.id);
  const other = await chat.phone();
  const both = await Promise.all([openPage(chat, other), openPage(chat, other)]);
  // The other comes while the box looks, or once the form is there.
  const [one, two] = both.map((r) => r.status).sort();
  assert.ok(one === 200 && [409, 503].includes(two), 'two at once open one: ' + one + ', ' + two);
}));

test('what the AI is owed is not lost by a page\'s form', () => withSign(async (chat, pass) => {
  // A question waits for Yes as the form is opened.
  await chat.said(pass, 'Delete beach');
  assert.ok((await chat.talk(pass)).asking);
  const { id } = await opened(chat, pass);
  assert.ok((await chat.talk(pass)).messages.some((m) => /You didn't tap Yes/.test(m.text)));
  await chat.call('/api/chat/form/close', { id }, pass);
  await chat.said(pass, 'And now?');
  const turn = chat.ai.sent.at(-1).read.turns.at(-1);
  assert.match(turn.results[0].parts[0], /didn't say yes/);
  assert.match(turn.said, /The form of the page mochi-cafe was closed, and nothing was changed\./);
}, { steps: [{ calls: [['remove_uploads', { names: ['photos/00001-beach.jpg'] }]] }] }));

test("the AI is told of a page's form that a question closed", () => withSign(async (chat, pass) => {
  await opened(chat, pass);
  await chat.said(pass, 'Play Christmas');
  assert.match(chat.ai.sent.at(-1).read.turns.at(-1).said, /The form of the page mochi-cafe was closed, and nothing was changed\.[^]*Play Christmas/);
  await chat.said(pass, 'Thanks');
  assert.doesNotMatch(chat.ai.sent.at(-1).read.turns.at(-1).said, /was closed/);
}));

test("a page's form may be the last answer there is room for", () => {
  let n = 0;
  return withSign(async (chat, pass) => {
    const talk = await chat.said(pass);
    assert.ok(talk.form, json(words(talk)));
    assert.equal(chat.ai.sent.length, 15);
  }, { steps: () => (++n < 15 ? { calls: [['get_playlists', {}]] } : EDIT) });
});

// ---- Saving it ----

test("a page's form is saved without the AI", () => withSign(async (chat, pass) => {
  const form = await opened(chat, pass);
  const talk = await saved(chat, pass, form, [GRIND]);
  assert.deepEqual(dataOf(chat, 'beans.json'), { ...BEANS, decaf: { ...BEANS.decaf, grind: 6.5 } });
  assert.deepEqual(dataOf(chat, 'cafe.json'), CAFE);
  assert.deepEqual(words(talk), ['Save\nDecaf, grind: 6.5', 'Saved: Decaf, grind.', '']);
  const [{ id }] = talk.messages.at(-1).pictures;
  assert.equal((await chat.call('/api/chat/picture/' + id, undefined, pass)).status, 200);
  assert.equal(chat.ai.sent.length, 0);
  assert.ok(chat.lines.includes('Chat: the form of the page mochi-cafe was saved.'));
  assert.ok(!chat.lines.some((l) => /6\.5/.test(l)), 'not what was filled in');
}, { spent: 2 }));

test("a page's form fills a page with no data", () => withSign(async (chat, pass) => {
  const form = await opened(chat, pass, 'harbor');
  await saved(chat, pass, form, [['Regular', 'Name', ' Fast  Forward '], ['Regular', 'Grind', 11.5]]);
  assert.deepEqual(dataOf(chat, 'beans.json', 'harbor'), { regular: { name: 'Fast Forward', grind: 11.5 } });
  assert.equal(dataOf(chat, 'cafe.json', 'harbor'), null);
}, { pages: { harbor: { 'index.html': SIGN } } }));

test('what a field can\'t show stays as it is', () => withSign(async (chat, pass) => {
  const form = await opened(chat, pass);
  assert.deepEqual([form.holds('Regular', 'Grind'), form.holds('Regular', 'Name').length, form.holds('The cafe', 'Move the picture')], ['', 80, 50]);
  await saved(chat, pass, form, [['Regular', 'Notes', 'fig']]);
  assert.deepEqual(dataOf(chat, 'beans.json').regular, { ...BEANS.regular, grind: 'fine', name: 'n'.repeat(80), notes: 'fig' });
}, { pages: { 'mochi-cafe': { ...SIGN_FILES, 'beans.json': json({ ...BEANS, regular: { ...BEANS.regular, grind: 'fine', name: 'n'.repeat(80) } }), 'cafe.json': '{"position":""}' } } }));

test("a video is chosen in a page's form", async () => {
  const videos = film({ script: WAITS });
  await withSign(async (chat, pass) => {
    const form = await opened(chat, pass);
    assert.equal((await send(chat, pass, form, [['The cafe', 'Picture or video', SNOWY], ['The cafe', 'Move the picture', 50]])).status, 202);
    await until('it says how far it is', async () => (await chat.talk(pass)).doing === 'Putting the video on the page, 40%');
    assert.deepEqual([dataOf(chat, 'cafe.json'), await photosOn(chat)], [CAFE, ['photos/bag.jpg', 'photos/cafe-1.jpg']]);
    videos.go();
    const talk = await chat.rest(pass);
    assert.ok(words(talk).includes('Saved: The cafe, picture or video and move the picture.'), json(words(talk)));
    const name = 'cafe-' + NOW + '.mp4';
    assert.deepEqual(dataOf(chat, 'cafe.json'), { ...CAFE, picture: name, position: 50 });
    assert.deepEqual(await photosOn(chat), ['photos/bag.jpg', 'photos/' + name]);
  }, { videos });
});

test('a photo from the phone goes on the page, made afresh', () => withSign(async (chat, pass) => {
  const form = await opened(chat, pass);
  const bag = form.part('Decaf', 'The bag').id;
  const top = form.part('The cafe', 'Picture or video').id;
  const one = (await sendFile(chat, pass, form.id, 'a.jpg', JPEG, { part: bag })).json.name;
  const two = (await sendFile(chat, pass, form.id, 'b.jpg', JPEG, { part: top })).json.name;
  await saved(chat, pass, form, [['Decaf', 'The bag', one], ['The cafe', 'Picture or video', two]]);
  assert.match(String(chat.box.file('mochi-cafe/photos/decaf-' + NOW + '.jpg')), /^made from .*a bag of coffee/);
  assert.deepEqual(await photosOn(chat), ['photos/bag.jpg', 'photos/cafe-' + NOW + '.jpg', 'photos/decaf-' + NOW + '.jpg']);
  assert.deepEqual(waiting(chat), []);
  assert.ok(!everything(chat).some((f) => f.includes('from-')), 'nothing is left of the save');
}));

test('two saves in a second have two names', () => withSign(async (chat, pass) => {
  const { box } = chat;
  await box.put('mochi-cafe', 'photos/decaf-' + NOW + '.jpg', 'someone else\'s');
  const form = await opened(chat, pass);
  await saved(chat, pass, form, [['Decaf', 'The bag', 'photos/00001-beach.jpg']]);
  assert.equal(dataOf(chat, 'beans.json').decaf.photo, 'decaf-' + NOW + '-2.jpg');
  assert.equal(String(box.file('mochi-cafe/photos/decaf-' + NOW + '.jpg')), 'someone else\'s');
}));

test('a form saved with nothing changed changes nothing', () => withSign(async (chat, pass) => {
  const before = await versionsOf(chat);
  const talk = await saved(chat, pass, await opened(chat, pass), []);
  assert.equal(last(talk), 'Nothing was changed.');
  assert.equal(talk.form, null);
  assert.deepEqual(await versionsOf(chat), before);
  assert.equal(String(chat.box.file('mochi-cafe/beans.json')), json(BEANS));
}));

test("the AI knows what a page's form changed", () => withSign(async (chat, pass) => {
  await saved(chat, pass, await opened(chat, pass), [GRIND]);
  await chat.said(pass, 'Is it right?');
  const { said } = chat.ai.sent.at(-1).read.turns.at(-1);
  assert.match(said, /The form of the page mochi-cafe was saved\. Now: \{"beans\.json decaf\.grind":6\.5\}/);
  assert.match(said, /Is it right\?$/);
}));

// ---- Other people's changes ----

const changedByOther = (chat, name) => mcpUse(chat, 'change_page_data', { name: 'mochi-cafe', file: 'beans.json', changes: [{ at: ['regular', 'name'], was: 'Milano', now: name }] });

test('a page changed since its form was opened', () => withSign(async (chat, pass) => {
  const form = await opened(chat, pass);
  assert.ok(!(await changedByOther(chat, 'Hologram')).isError);
  const before = String(chat.box.file('mochi-cafe/beans.json'));
  refusal(await send(chat, pass, form, [['Regular', 'Grind', 12], GRIND]), 409, 'Regular was changed since this form opened. Ask for it again.');
  assert.equal(String(chat.box.file('mochi-cafe/beans.json')), before);
  assert.ok((await chat.talk(pass)).form, 'the form is still there');
}));

test("a page's form keeps a change beside it", () => withSign(async (chat, pass) => {
  const form = await opened(chat, pass);
  await changedByOther(chat, 'Hologram');
  await saved(chat, pass, form, [GRIND]);
  const beans = dataOf(chat, 'beans.json');
  assert.deepEqual([beans.regular.name, beans.decaf.grind], ['Hologram', 6.5]);
}));

test('a page changed while its video is made keeps that change', async () => {
  const videos = film({ script: WAITS });
  await withSign(async (chat, pass) => {
    const form = await opened(chat, pass);
    await send(chat, pass, form, [['The cafe', 'Picture or video', SNOWY]]);
    await chat.box.put('mochi-cafe', 'cafe.json', json({ ...CAFE, top: 'NEW' }));
    videos.go();
    const talk = await chat.rest(pass);
    assert.equal(last(talk), 'The cafe was changed since this form opened. Ask for it again. Nothing was changed.');
    assert.deepEqual([dataOf(chat, 'cafe.json').top, await photosOn(chat)], ['NEW', ['photos/bag.jpg', 'photos/cafe-1.jpg']]);
  }, { videos });
});

// ---- When it can't be saved ----

test('a video that is too long leaves the form open', () => withSign(async (chat, pass) => {
  const form = await opened(chat, pass);
  const before = everything(chat);
  refusal(await send(chat, pass, form, [GRIND, ['The cafe', 'Picture or video', SNOWY]]), 400, 'That video is 3:00 long. Use one of 2 minutes at most.');
  assert.equal((await formNow(chat, pass)).id, form.id);
  assert.equal(dataOf(chat, 'beans.json').decaf.grind, 7);
  assert.deepEqual(everything(chat), before);
  await saved(chat, pass, form, [GRIND]);
  assert.equal(dataOf(chat, 'beans.json').decaf.grind, 6.5, 'and can still be saved');
}, { videos: film({ seconds: 180 }) }));

test('too little room is said with the form still open', () => {
  const room = { free: 1e12 };
  return withSign(async (chat, pass) => {
    const form = await opened(chat, pass);
    room.free = 10 * 1000 * 1000;
    refusal(await send(chat, pass, form, [['The cafe', 'Picture or video', SNOWY]]), 507, "There isn't enough room on the box for that video.");
    room.free = 1000;
    refusal(await send(chat, pass, form, [['Decaf', 'The bag', 'photos/00001-beach.jpg']]), 507, "There isn't enough room on the box for that.");
    assert.ok((await chat.talk(pass)).form);
  }, { freeBytes: () => room.free });
});

test("a page's form that fails partway changes nothing", () => withSign(async (chat, pass) => {
  const form = await opened(chat, pass);
  const before = everything(chat);
  const talk = await saved(chat, pass, form, [GRIND, ['Decaf', 'The bag', 'photos/00001-beach.jpg'], ['The cafe', 'Picture or video', SNOWY]]);
  assert.equal(last(talk), "The box couldn't read that video. Nothing was changed.");
  assert.deepEqual(everything(chat).filter((f) => f !== '.making'), before);
  assert.deepEqual([dataOf(chat, 'beans.json'), dataOf(chat, 'cafe.json')], [BEANS, CAFE]);
  assert.ok(chat.lines.some((l) => /^Chat: the form of the page mochi-cafe wasn't saved/.test(l)));
  // Another can be made after it.
  assert.equal((await openPage(chat, pass)).status, 200);
}, { videos: film({ script: 'echo half > "$out"; exit 1' }) }));

test("a page that can't be written is as it was", () => withSign(async (chat, pass) => {
  const form = await opened(chat, pass);
  const real = fs.renameSync;
  fs.renameSync = (from, to) => { if (String(to).endsWith('cafe.json')) throw Object.assign(new Error('EIO: i/o error'), { code: 'EIO' }); return real(from, to); };
  let talk;
  try { talk = await saved(chat, pass, form, [GRIND, ['Decaf', 'The bag', 'photos/00001-beach.jpg'], ['The cafe', 'Small line', 'Hi']]); } finally { fs.renameSync = real; }
  assert.match(last(talk), /Nothing was changed\.$/);
  assert.deepEqual([dataOf(chat, 'beans.json'), dataOf(chat, 'cafe.json'), await photosOn(chat)], [BEANS, CAFE, ['photos/bag.jpg', 'photos/cafe-1.jpg']]);
}));

test('a video that takes too long is given up', () => withSign(async (chat, pass) => {
    const form = await opened(chat, pass);
    const talk = await saved(chat, pass, form, [['The cafe', 'Picture or video', SNOWY]]);
    assert.equal(last(talk), 'That video took the box too long. Try a shorter one. Nothing was changed.');
    assert.deepEqual([dataOf(chat, 'cafe.json'), await photosOn(chat)], [CAFE, ['photos/bag.jpg', 'photos/cafe-1.jpg']]);
    assert.deepEqual(everything(chat).filter((f) => /^\.making./.test(f)), []);
    assert.equal((await openPage(chat, pass)).status, 200, 'the box is free again');
  }, { videos: { ...film({ script: 'echo half > "$out"; exec sleep 60' }), timeout: 300 } }));

// ---- A save goes on ----

test("Start again doesn't stop a save", async () => {
  const videos = film({ script: WAITS });
  await withSign(async (chat, pass) => {
    const form = await opened(chat, pass);
    const film2 = (await sendFile(chat, pass, form.id, 'a.mp4', CLIP, { part: form.part('The cafe', 'Picture or video').id })).json.name;
    const photo = (await sendFile(chat, pass, form.id, 'b.jpg', JPEG, { part: form.part('Decaf', 'The bag').id })).json.name;
    const sent = await send(chat, pass, form, [['The cafe', 'Picture or video', film2], ['Decaf', 'The bag', photo], GRIND]);
    assert.equal(sent.status, 202, json(sent.json));
    await until('the video is being made', async () => /40%/.test((await chat.talk(pass)).doing));
    await chat.call('/api/chat/again', {}, pass);
    const BUSY = 'The box is busy with another request. Try again in a moment.';
    const other = await chat.phone();
    refusal(await chat.ask(other), 409, BUSY);
    refusal(await openPage(chat, other), 503, BUSY);
    refusal(await chat.ask(pass), 409, BUSY);
    videos.go();
    await until('it is saved', () => chat.lines.includes('Chat: the form of the page mochi-cafe was saved.'));
    assert.deepEqual([dataOf(chat, 'beans.json').decaf.grind, dataOf(chat, 'beans.json').decaf.photo, dataOf(chat, 'cafe.json').picture], [6.5, 'decaf-' + NOW + '.jpg', 'cafe-' + NOW + '.mp4']);
    assert.deepEqual(words(await chat.talk(pass)), [], 'the new conversation has none of it');
    await until('the box is free', async () => (await chat.ask(other)).status === 202);
    await chat.rest(other);
  }, { videos });
});

test('a form closed as it is saved is saved or closed, not both', async () => {
  for (const first of ['save', 'close']) {
    await withSign(async (chat, pass) => {
      const form = await opened(chat, pass);
      const close = () => chat.call('/api/chat/form/close', { id: form.id }, pass);
      const save = () => send(chat, pass, form, [GRIND, ['The cafe', 'Picture or video', SNOWY]]);
      const both = first === 'save' ? [save(), close()] : [close(), save()];
      const got = await Promise.all(both);
      const [s, c] = first === 'save' ? got : got.reverse();
      const talk = await chat.rest(pass);
      assert.ok((s.status === 202) !== (c.status === 200), s.status + ' and ' + c.status);
      assert.equal(talk.form, null);
      assert.deepEqual([dataOf(chat, 'beans.json').decaf.grind, dataOf(chat, 'cafe.json').picture], s.status === 202 ? [6.5, 'cafe-' + NOW + '.mp4'] : [7, 'cafe-1.jpg']);
      assert.equal((await openPage(chat, pass)).status, 200, 'the box is free');
      const again = await formIn(chat, pass);
      assert.equal((await send(chat, pass, again, [['The cafe', 'Picture or video', SNOWY]])).status, 202, 'and can make a video');
      await chat.rest(pass);
    });
  }
});

test('a file taken out as the form is saved is asked for again', () => {
  const videos = film();
  return withSign(async (chat, pass) => {
    const form = await opened(chat, pass);
    const { name } = (await sendFile(chat, pass, form.id, 'a.mp4', CLIP, { part: form.part('The cafe', 'Picture or video').id })).json;
    const letGo = videos.holdProbe();
    const sent = send(chat, pass, form, [['The cafe', 'Picture or video', name]]);
    await until('the box looks at it', async () => (await chat.talk(pass)).doing === 'Looking…');
    await chat.call('/api/chat/file/drop', { form: form.id, name }, pass);
    letGo();
    const s = await sent;
    assert.equal(s.status, 409, json(s.json));
    assert.ok((await chat.talk(pass)).form);
    assert.equal(dataOf(chat, 'cafe.json').picture, 'cafe-1.jpg');
    assert.equal((await send(chat, pass, form, [GRIND])).status, 202, 'the box is free');
    await chat.rest(pass);
  }, { videos });
});

test('a folder that can\'t be deleted holds up nothing', () => withSign(async (chat, pass) => {
  const { rmSync } = fs;
  fs.rmSync = (at, ...more) => { if (/\.making[/\\]/.test(String(at))) throw new Error('EIO'); return rmSync(at, ...more); };
  try {
    const talk = await saved(chat, pass, await opened(chat, pass), [['The cafe', 'Picture or video', SNOWY]]);
    assert.doesNotMatch(last(talk), /Nothing was changed/);
    assert.equal(dataOf(chat, 'cafe.json').picture, 'cafe-' + NOW + '.mp4');
    assert.ok(chat.lines.some((l) => /couldn't clear away/.test(l)));
  } finally { fs.rmSync = rmSync; }
  assert.equal((await send(chat, pass, await opened(chat, pass), [['The cafe', 'Picture or video', 'photos/00001-beach.jpg']])).status, 202);
  await chat.rest(pass);
  assert.equal((await send(chat, pass, await opened(chat, pass), [['The cafe', 'Picture or video', SNOWY]])).status, 202, 'another video can be made');
  await chat.rest(pass);
}));

test('a part that is null is filled in', () => withSign(async (chat, pass) => {
  await saved(chat, pass, await opened(chat, pass), [GRIND]);
  assert.deepEqual(dataOf(chat, 'beans.json'), { ...BEANS, decaf: { grind: 6.5 } });
}, { pages: { 'mochi-cafe': { ...SIGN_FILES, 'beans.json': json({ ...BEANS, decaf: null }) } } }));

test('a form makes no file too big to open again', () => {
  const big = json({ ...BEANS, extra: Array(300000).fill(1) }); // each on its own line once written
  return withSign(async (chat, pass) => {
    const talk = await saved(chat, pass, await opened(chat, pass), [GRIND]);
    assert.match(last(talk), /too big/);
    assert.equal(String(chat.box.file('mochi-cafe/beans.json')), big);
  }, { pages: { 'mochi-cafe': { ...SIGN_FILES, 'beans.json': big } } });
});

// ---- What is replaced ----

test('a picture still named elsewhere is kept', () => withSign(async (chat, pass) => {
  await saved(chat, pass, await opened(chat, pass), [['Regular', 'The bag', 'photos/00001-beach.jpg']]);
  assert.deepEqual(await photosOn(chat), ['photos/bag.jpg', 'photos/cafe-1.jpg', 'photos/regular-' + NOW + '.jpg']);
}));

test('a replaced picture can be brought back', () => withSign(async (chat, pass) => {
  // The page was made just now, so no version would be kept of it otherwise.
  const before = await versionsOf(chat);
  await saved(chat, pass, await opened(chat, pass), [['The cafe', 'Picture or video', 'photos/00001-beach.jpg']]);
  assert.ok(!(await photosOn(chat)).includes('photos/top.mp4'));
  const [version] = (await versionsOf(chat)).filter((v) => !before.includes(v));
  assert.equal((await chat.call('/api/pages/restore', { name: 'mochi-cafe', version })).status, 200);
  assert.deepEqual([dataOf(chat, 'cafe.json').picture, String(chat.box.file('mochi-cafe/photos/top.mp4'))], ['top.mp4', 'film']);
}, { pages: { 'mochi-cafe': { ...SIGN_FILES, 'cafe.json': json({ ...CAFE, picture: 'top.mp4' }), 'photos/top.mp4': 'film' } } }));

test('words changed again and again push out no earlier version', () => withSign(async (chat, pass) => {
  const before = await versionsOf(chat);
  for (const grind of [6, 6.5, 8]) await saved(chat, pass, await opened(chat, pass), [['Decaf', 'Grind', grind]]);
  assert.equal(dataOf(chat, 'beans.json').decaf.grind, 8);
  assert.deepEqual(await versionsOf(chat), before);
}));

// ---- The field for one picture ----

const video = { calls: [['choose_video', { for: 'the page harbor' }]] };
const PIECES = { files: { 'photos/00003-party.mp4': 'x', 'photos/00004-a.jpg': 'x', 'photos/00005-b.jpg': 'x', 'photos/00006-c.jpg': 'x' } };

test("a choice the form didn't offer is refused", () => withSign(async (chat, pass) => {
  const form = await opened(chat, pass);
  const bag = form.part('Decaf', 'The bag');
  for (const value of ['christmas/gone.mp4', SNOWY, [SNOWY], ['photos/00001-beach.jpg', 'photos/00002-cake.jpg'], 'chat-' + '0'.repeat(32), 3, null]) {
    const r = await send(chat, pass, form, [['Decaf', 'The bag', value]]);
    assert.equal(r.status, 400, json(value));
    assert.ok((await chat.talk(pass)).form);
  }
  refusal(await sendFile(chat, pass, form.id, 'a.mp4', CLIP, { part: bag.id }), 400, 'Pick a photo here.');
  // One picked for another field.
  const { name } = (await sendFile(chat, pass, form.id, 'a.mp4', CLIP, { part: form.part('The cafe', 'Picture or video').id })).json;
  assert.equal((await send(chat, pass, form, [['Decaf', 'The bag', name]])).status, 400);
  assert.deepEqual(dataOf(chat, 'beans.json'), BEANS);
}));

test('the AI can\'t use the field for one picture', () => withSign(async (chat, pass) => {
  const talk = await chat.said(pass);
  assert.equal(talk.form, null);
  assert.match(chat.results()[0].parts[0], /^video: the box has no PicturePicker/);
  assert.ok(!JSON.stringify(chat.ai.sent[0].read.tools || chat.ai.sent[0]).includes('PicturePicker'));
}, { steps: [{ calls: [['show_form', { components: [
  { id: 'root', component: 'Column', children: ['video', 'save'] }, { id: 'video', component: 'PicturePicker', label: 'V', path: '/v', takes: 'videos' },
  { id: 'save', component: 'Button', child: 't', event: { name: 'save' } }, { id: 't', component: 'Text', text: 'Save' },
] }]] }] }));

test('a video is chosen in the chat', () => withSign(async (chat, pass) => {
  await chat.said(pass, 'Put a video on harbor');
  const form = await formNow(chat, pass);
  assert.ok(form.components.some((c) => c.text === 'Choose a video for the page harbor'));
  const field = form.components.find((c) => c.component === 'PicturePicker');
  assert.deepEqual(field.options.map((o) => o.value).sort(), ['christmas/snowy window.mp4', 'christmas/tree.mp4', 'photos/00003-party.mp4']);
  const offered = JSON.parse((await mcpUse(chat, 'what_can_play', {})).content[0].text).items.map((i) => i.name);
  assert.ok(offered.includes(SNOWY));
  assert.equal((await chat.call('/api/chat/form', { id: form.id, message: form.message('use', { video: SNOWY }) }, pass)).status, 202);
  const talk = await chat.rest(pass);
  const [told] = chat.results(1);
  assert.match(told.parts[0], /"video":"christmas\/snowy window\.mp4".* put_video takes that name.* change_playlist_items takes it/);
  assert.ok(words(talk).some((w) => /^Use this video\nVideo: snowy window/i.test(w)), json(words(talk)));
  assert.equal(String(chat.box.file('harbor/top.mp4')), 'made\n');
  assert.equal(last(talk), 'Done.');
}, { ...PIECES, pages: { harbor: { 'index.html': 'hi' } }, steps: [video, { calls: [['put_video', { name: 'harbor', file: 'top.mp4', video: SNOWY }]] }] }));

test('a video from the phone is chosen in the chat', async () => {
  const then = {
    put_video: (name) => ['put_video', { name: 'harbor', file: 'top.mp4', video: name }],
    add_uploads: (name) => ['add_uploads', { files: [name], playlists: ['Family'] }],
  };
  for (const [tool, call] of Object.entries(then)) {
    const answers = [() => video, (read) => ({ calls: [call(/chat-[0-9a-f]{32}/.exec(json(read.turns))[0])] })];
    await withSign(async (chat, pass) => {
      await chat.said(pass);
      const form = await formNow(chat, pass);
      const { name } = (await sendFile(chat, pass, form.id, 'party.mov', CLIP, { part: 'video' })).json;
      await chat.call('/api/chat/form', { id: form.id, message: form.message('use', { video: name }) }, pass);
      await chat.rest(pass);
      assert.match(chat.results(1)[0].parts[0], new RegExp(name + '.*put_video takes that name.*add_uploads takes it'));
      assert.ok(!json(chat.ai.sent).includes('ftypisom'), 'none of its bytes');
      assert.ok(!chat.results(2)[0].error, json(chat.results(2)));
      if (tool === 'put_video') assert.equal(String(chat.box.file('harbor/top.mp4')), 'made\n');
      else assert.deepEqual(uploads(chat), ['00003-party.mov']);
    }, { pages: { harbor: { 'index.html': 'hi' } }, steps: (read) => (answers.shift() || (() => ({ words: 'Done.' })))(read) });
  }
});

test('no video is chosen', () => withSign(async (chat, pass) => {
  await chat.said(pass);
  const form = await formNow(chat, pass);
  refusal(await chat.call('/api/chat/form', { id: form.id, message: form.message('use') }, pass), 400, 'Video: Choose a video first.');
  assert.ok((await chat.talk(pass)).form);
  await chat.call('/api/chat/form/close', { id: form.id }, pass);
  await chat.said(pass, 'Never mind');
  assert.match(chat.results(1)[0].parts[0], /closed|didn't fill/i);
  assert.ok(!chat.box.file('harbor/top.mp4'));
}, { steps: [video], pages: { harbor: { 'index.html': 'hi' } } }));

test('only the last file picked for one picture is kept', () => withSign(async (chat, pass) => {
  await chat.said(pass);
  const { id } = await formNow(chat, pass);
  const one = (await sendFile(chat, pass, id, 'a.mp4', CLIP, { part: 'video' })).json.name;
  refusal(await sendFile(chat, pass, id, 'x.jpg', JPEG, { part: 'video' }), 400, 'Pick a video here.');
  assert.deepEqual(waiting(chat), [one], 'a bad try loses nothing');
  const two = (await sendFile(chat, pass, id, 'b.mp4', CLIP, { part: 'video' })).json.name;
  assert.deepEqual(waiting(chat), [two]);
}, { steps: [video] }));

(async () => {
  const only = process.argv[2];
  for (const [name, fn] of tests.filter(([n]) => !only || n.includes(only))) {
    try { await fn(); passed++; } catch (e) { console.error('FAIL: ' + name + '\n  ' + ((e.cause && e.cause.stack || '') + e.stack).split('\n').slice(0, 14).join('\n  ')); process.exitCode = 1; }
  }
  fs.rmSync(dir, { recursive: true, force: true });
  console.log(passed + ' passed' + (process.exitCode ? ', some FAILED' : ''));
  process.exit();
})();
