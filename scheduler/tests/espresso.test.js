// Tests for the espresso sign and its phone app (pages/espresso-station/),
// run with Node:
//   node scheduler/tests/espresso.test.js
// The saves go through store.js, as the phone app's do, to a real pages
// server on this computer.
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { withBox } = require('./hosted_page.js');

const TEMPLATE = path.join(__dirname, '..', '..', 'pages', 'espresso-station');
const store = require('../../pages/espresso-station/store.js');

let passed = 0;
const tests = [];
function test(name, fn) { tests.push([name, fn]); }

// One of store.js's functions.
function use(name) {
  assert.equal(typeof store[name], 'function', 'store.js has ' + name);
  return store[name];
}
function template(file) {
  assert.ok(fs.existsSync(path.join(TEMPLATE, file)), 'the template has ' + file);
  return fs.readFileSync(path.join(TEMPLATE, file), 'utf8');
}
function filesIn(dir, rel = '') {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? filesIn(path.join(dir, e.name), rel + e.name + '/') : [rel + e.name]).sort();
}
// A phone's storage.
function phone() {
  const kept = new Map();
  return { getItem: (k) => (kept.has(k) ? kept.get(k) : null), setItem: (k, v) => { kept.set(k, String(v)); }, removeItem: (k) => { kept.delete(k); } };
}
const json = (o) => JSON.stringify(o, null, 2) + '\n';
const BEANS = {
  regular: { name: 'Fast Forward', roaster: 'Counter Culture', notes: 'nutty · sweet', grind: 11.5, photo: 'regular-2026-12-07.jpg' },
  decaf: { name: 'CO2 Decaf Colombian', roaster: 'Coffee Bean Direct', notes: 'berry', grind: 6.5, photo: 'decaf-2026-12-07.jpg' },
};
const CAFE = { top: 'MOCHI', bottom: 'CAFE', line: 'ESPRESSO', picture: 'mochi-ride.gif', position: 55 };
const FILES = {
  'beans.json': json(BEANS), 'cafe.json': json(CAFE),
  'photos/regular-2026-12-07.jpg': 'old regular', 'photos/decaf-2026-12-07.jpg': 'old decaf', 'photos/mochi-ride.gif': 'GIF89a old',
};
const photo = (file, body = 'a new photo') => ({ file, body: Buffer.from(body) });
const CHANGED = 'The coffees changed since this page opened. Check them and make your change again.';

// The page mochi-cafe on a box, and the phone app opened on it: save() is
// its save, `sent` the requests it makes ("PUT beans.json").
async function withSign(files, use_) {
  await withBox(async (box) => {
    const { address } = await box.page('mochi-cafe', files);
    const sent = [];
    const watched = (url, options = {}) => {
      if (options.method && options.method !== 'GET') sent.push(options.method + ' ' + String(url).slice(address.length));
      return fetch(url, options);
    };
    const opened = { beans: await use('readFile')(address, 'beans.json', fetch), cafe: await use('readFile')(address, 'cafe.json', fetch) };
    await use_({
      box, address, sent, opened,
      save: (changes, photos) => use('saveBeans')({ base: address, fetch: watched, opened: opened.beans, changes, photos }),
      saveCafe: (changes, picture) => use('saveCafe')({ base: address, fetch: watched, opened: opened.cafe, changes, picture }),
      other: (file, body) => box.put('mochi-cafe', file, typeof body === 'string' ? body : json(body)),
      beans: () => JSON.parse(box.file('mochi-cafe/beans.json')),
      cafe: () => JSON.parse(box.file('mochi-cafe/cafe.json')),
    });
  });
}
// index.html or grind.html, opened at an address with stand-in elements: its
// own scripts run, with a real fetch. el(selector, inside) finds an element,
// made when first asked for, as there is no real page.
function open(file, address, storage = phone(), fetch_ = fetch) {
  const element = () => {
    const parts = new Map();
    return {
      textContent: '', value: '', hidden: false, clientWidth: 0, offsetWidth: 0, dataset: {}, children: [],
      style: { setProperty() {} }, setAttribute() {}, append() {}, remove() {}, replaceChildren() {},
      closest() { return this; }, querySelectorAll: () => [],
      querySelector(sel) { if (!parts.has(sel)) parts.set(sel, element()); return parts.get(sel); },
    };
  };
  const doc = element();
  const byId = new Map();
  Object.assign(doc, {
    getElementById: (id) => { if (!byId.has(id)) byId.set(id, element()); return byId.get(id); },
    addEventListener() {}, fonts: { load: () => Promise.resolve() },
  });
  // A canvas draws nothing, and gives a JPEG that says so.
  doc.createElement = (kind) => (kind !== 'canvas' ? element() : Object.assign(element(), {
    getContext: () => ({ fillRect() {}, drawImage() {} }), toBlob: (done, type) => done(new Blob(['drawn afresh'], { type })),
  }));
  const timers = [];
  const page = { document: doc, location: new URL(file, address), localStorage: storage, fetch: fetch_, URL, AbortSignal, Blob, Uint8Array, Image: function Image() { return element(); },
    createImageBitmap: async () => ({ width: 4000, height: 3000, close() {} }),
    setTimeout: (fn) => { timers.push(fn); }, console };
  vm.createContext(page);
  for (const [, src, code] of template(file).matchAll(/<script(?: src="([^"]+)")?>([\s\S]*?)<\/script>/g)) vm.runInContext(src ? template(src) : code, page);
  return { el: (id, inside) => (inside ? doc.getElementById(id).querySelector(inside) : doc.getElementById(id)), doc, timers };
}
async function until(what, ready) {
  for (let i = 0; i < 300 && !ready(); i++) await new Promise((r) => setTimeout(r, 10));
  assert.ok(ready(), what);
}
const says = (message) => (e) => { assert.equal(e.message, message); return true; };

test("the sign's template has no cafe's own names or pictures", () => {
  assert.deepEqual(filesIn(TEMPLATE), ['grind.html', 'grind.webmanifest', 'icons/grind-180.png', 'icons/grind-192.png',
    'icons/grind-512.png', 'index.html', 'qr.js', 'store.js']);
  const start = template('qr.js').split('(function')[0];
  assert.ok(start.includes('Project Nayuki') && start.includes('MIT License') && start.includes('Permission is hereby granted'), 'the MIT notice');
  for (const f of ['index.html', 'grind.html', 'grind.webmanifest', 'store.js']) assert.ok(!/mochi/i.test(template(f)), f + ' names no cafe');
});

test('a sign on the box says what it is', () => withBox(async (box) => {
  await box.page('harbor', { 'index.html': template('index.html') });
  const [{ about }] = await (await fetch(box.site + '/api/pages')).json();
  assert.match(about, /cafe sign.*decaf.*grind setting/i);
}));

test('the phone app saves the first coffee on a new sign', async () => {
  // A grind not set yet is '' in the file, never 0.
  assert.equal(use('beanOf')({ grind: '' }).grind, null);
  assert.equal(use('beanOf')({ grind: '11.5' }).grind, 11.5);
  await withSign({ 'index.html': 'the sign' }, async (s) => {
    await s.save({ regular: { name: 'Fast Forward', grind: 11.5 } });
    assert.deepEqual(s.beans(), { regular: { name: 'Fast Forward', grind: 11.5 } });
  });
});

test('a new sign shows its stand-ins, not an error', async () => {
  await withBox(async (box) => {
    const { address } = await box.page('harbor', { 'index.html': 'the sign' });
    assert.deepEqual(await use('readFile')(address, 'cafe.json', fetch), {});
    assert.deepEqual(await use('readFile')(address, 'beans.json', fetch), {});
    const sign = open('index.html', address);
    sign.doc.title = '';
    await until('the sign has read cafe.json', () => sign.doc.title);
    await new Promise((r) => setTimeout(r, 100)); // and beans.json, asked for with it
    assert.equal(sign.doc.title, 'Now Serving');
    assert.equal(sign.el('oops').textContent, '');
    for (const slot of ['regular', 'decaf']) assert.equal(sign.el(slot, 'h2').textContent, 'Coming soon');
  });
});

test("a sign whose coffees can't be read says so", async () => {
  await withBox(async (box) => {
    const { address } = await box.page('harbor', { 'index.html': 'the sign', 'beans.json': '{"regular": ' });
    assert.deepEqual(await use('readFile')(address, 'cafe.json', fetch), {});
    await assert.rejects(use('readFile')(address, 'beans.json', fetch), (e) => {
      assert.ok(e.message.startsWith("Couldn't read beans.json"), e.message);
      return true;
    });
    const sign = open('index.html', address);
    await until('the sign shows it', () => sign.el('oops').textContent);
    assert.ok(sign.el('oops').textContent.startsWith("Couldn't read beans.json"), sign.el('oops').textContent);
    // An answer that isn't the file is no coffees either.
    const broken = async () => new Response('{"error":"x"}', { status: 500 });
    await assert.rejects(use('readFile')(address, 'beans.json', broken), says("Couldn't read beans.json (the box answered 500)."));
  });
});

test('the phone app names no other host', () => {
  const app = template('grind.html');
  for (const text of [app, template('store.js')]) {
    assert.ok(!/github\.(com|io)/i.test(text), 'no GitHub');
    assert.ok(!/https?:\/\//.test(text), 'no address at all');
  }
  const policy = /http-equiv="Content-Security-Policy" content="([^"]*)"/.exec(app);
  assert.ok(policy, 'a content security policy');
  const rules = policy[1].split(';').map((r) => r.trim());
  assert.ok(rules.includes("default-src 'none'") && rules.includes("connect-src 'self'") && rules.includes("script-src 'self' 'unsafe-inline'"), policy[1]);
  assert.ok(app.includes('<script src="store.js"></script>'));
});

test('the phone app opens the chat on its own box', () => {
  for (const [at, chat] of [['http://10.0.0.25:8090/mochi-cafe/', 'http://10.0.0.25/chat'], ['http://tvbox.local:8090/bakery/', 'http://tvbox.local/chat']]) {
    assert.equal(open('grind.html', at).el('askbox').href, chat);
  }
  assert.ok(template('grind.html').includes('<a id="askbox">Ask the box</a>'));
});

test('the phone app forgets the key it kept', async () => {
  const storage = phone();
  for (const page of ['mochi-cafe', 'bakery']) storage.setItem('tvbox-page-key:' + page, 'the ' + page + ' key');
  open('grind.html', 'http://127.0.0.1:9/mochi-cafe/', storage);
  assert.equal(storage.getItem('tvbox-page-key:mochi-cafe'), null);
  assert.equal(storage.getItem('tvbox-page-key:bakery'), 'the bakery key');
  // A phone that keeps nothing (a private tab) still opens it.
  const none = { get getItem() { throw new Error('denied'); }, get removeItem() { throw new Error('denied'); } };
  open('grind.html', 'http://127.0.0.1:9/mochi-cafe/', none);
});

test('the phone app saves with nothing set up', async () => {
  await withSign(FILES, async (s) => {
    const app = open('grind.html', s.address);
    await until('the app has read the coffees', () => app.el('regular', 'h2').textContent === 'Fast Forward' && !app.el('cafe', '.pick').disabled);
    app.el('regular', '.up').onclick();
    assert.equal(app.el('save').disabled, false);
    await app.el('save').onclick();
    assert.equal(app.el('said').textContent, 'Saved. The TV shows it within about a minute.');
    assert.equal(s.beans().regular.grind, 12);
    assert.ok(!/\bkeys?\b/i.test(template('grind.html').split('<script')[0]), 'it asks for no key');
  });
  // Without this a browser may hide where a save comes from, and the box refuses it.
  assert.ok(template('grind.html').includes('<meta name="referrer" content="same-origin">'));
});

test('the phone app saves a new regular coffee', async () => {
  await withSign(FILES, async (s) => {
    const file = use('photoName')('regular', new Date(2026, 11, 21, 14, 3, 22), 'jpg');
    assert.equal(file, 'regular-2026-12-21-14-03-22.jpg');
    await s.save({ regular: { name: 'Hologram', roaster: 'Counter Culture', notes: 'berry · chocolate', grind: 12 } }, { regular: photo(file) });
    assert.deepEqual(s.sent.slice(0, 2), ['PUT photos/' + file, 'PUT beans.json'], 'the photo first');
    assert.equal(String(s.box.file('mochi-cafe/photos/' + file)), 'a new photo');
    assert.deepEqual(s.beans(), {
      regular: { name: 'Hologram', roaster: 'Counter Culture', notes: 'berry · chocolate', grind: 12, photo: file },
      decaf: BEANS.decaf,
    });
  });
});

test("the phone app saves the cafe's name and picture", async () => {
  await withSign(FILES, async (s) => {
    const file = 'cafe-2026-12-21-14-03-22.jpg';
    await s.saveCafe({ top: 'HARBOR', position: 50 }, photo(file));
    assert.equal(String(s.box.file('mochi-cafe/photos/' + file)), 'a new photo');
    assert.deepEqual(s.cafe(), Object.assign({}, CAFE, { top: 'HARBOR', position: 50, picture: file }));
    assert.equal(s.box.file('mochi-cafe/photos/mochi-ride.gif'), null, 'the old picture is gone');
    // Another phone's change since then is kept, as for the coffees.
    await assert.rejects(s.saveCafe({ line: 'COFFEE' }), says("The cafe's name or picture changed since this page opened. Check it and make your change again."));
    assert.equal(s.cafe().line, 'ESPRESSO');
  });
});

test('a save after another phone switched the coffee is refused', async () => {
  await withSign(FILES, async (s) => {
    const theirs = Object.assign({}, BEANS, { regular: { name: 'Hologram', grind: 11.5 } });
    // The app itself, opened before the switch, with a change to each coffee.
    const app = open('grind.html', s.address);
    await until('the app has read the coffees', () => app.el('regular', 'h2').textContent === 'Fast Forward' && !app.el('cafe', '.pick').disabled);
    await s.other('beans.json', theirs);
    app.el('regular', '.up').onclick();
    app.el('decaf', '.up').onclick();
    await app.el('save').onclick();
    assert.equal(app.el('said').textContent, CHANGED);
    assert.deepEqual(s.beans(), theirs);
    assert.equal(app.el('regular', 'h2').textContent, 'Hologram', 'it shows what is there now');
    assert.equal(app.el('regular', '.size').textContent, '11.5');
    assert.equal(app.el('decaf', '.size').textContent, '7', 'and keeps the change to the other coffee');
    await assert.rejects(s.save({ regular: { grind: 12 } }, { regular: photo('never.jpg') }), (e) => {
      assert.deepEqual(e.now, theirs, 'what is there now, for the app to show');
      return says(CHANGED)(e);
    });
    assert.deepEqual(s.beans(), theirs);
    assert.deepEqual(s.sent, []);
  });
});

test('a save after another phone changed the same grind is refused', async () => {
  await withSign(FILES, async (s) => {
    const theirs = Object.assign({}, BEANS, { regular: Object.assign({}, BEANS.regular, { grind: 12 }) });
    await s.other('beans.json', theirs);
    await assert.rejects(s.save({ regular: { grind: 11 } }), says(CHANGED));
    assert.deepEqual(s.beans(), theirs);
  });
});

test("a save keeps another phone's change to the other coffee", async () => {
  await withSign(FILES, async (s) => {
    await s.other('beans.json', Object.assign({}, BEANS, { decaf: Object.assign({}, BEANS.decaf, { grind: 7 }) }));
    await s.save({ regular: { grind: 12 } });
    assert.equal(s.beans().regular.grind, 12);
    assert.equal(s.beans().decaf.grind, 7);
  });
});

test('a change saved while a photo is on its way is kept', async () => {
  await withSign(FILES, async (s) => {
    // The other phone's save lands as soon as the photo has gone up.
    const slow = async (url, options = {}) => {
      const r = await fetch(url, options);
      if (options.method === 'PUT' && String(url).includes('photos/')) {
        await s.other('beans.json', Object.assign({}, BEANS, { regular: Object.assign({}, BEANS.regular, { grind: 12 }) }));
      }
      return r;
    };
    await use('saveBeans')({ base: s.address, fetch: slow, opened: s.opened.beans, changes: {}, photos: { decaf: photo('decaf-new.jpg') } });
    assert.equal(s.beans().regular.grind, 12);
    assert.equal(s.beans().decaf.photo, 'decaf-new.jpg');
  });
});

test("another phone's new photo or picture isn't written over", async () => {
  await withSign(FILES, async (s) => {
    const theirs = Object.assign({}, BEANS, { regular: Object.assign({}, BEANS.regular, { photo: 'theirs.jpg' }) });
    await s.other('beans.json', theirs);
    await assert.rejects(s.save({}, { regular: photo('mine.jpg') }), says(CHANGED));
    // The cafe's, saved by another phone while this one's picture goes up.
    const slow = async (url, options = {}) => {
      const r = await fetch(url, options);
      if (options.method === 'PUT' && String(url).includes('photos/')) await s.other('cafe.json', { top: 'THEIRS' });
      return r;
    };
    await assert.rejects(use('saveCafe')({ base: s.address, fetch: slow, opened: s.opened.cafe, changes: {}, picture: photo('mine.jpg') }), /changed since/);
    assert.deepEqual(s.cafe(), { top: 'THEIRS' });
  });
});

test('a change made at the very moment of a save is not lost', async () => {
  await withSign(FILES, async ({ address, opened, other, beans, cafe }) => {
    // The box, where somebody else's save lands just before each of the first `times` of ours.
    const beaten = (file, theirs, times = 1) => async (url, options = {}) => {
      if (options.method === 'PUT' && String(url).endsWith(file) && times-- > 0) await other(file, theirs());
      return fetch(url, options);
    };
    const saveBeans = (changes, fetch) => use('saveBeans')({ base: address, fetch, opened: opened.beans, changes });
    const regular = (grind) => Object.assign({}, beans(), { regular: Object.assign({}, BEANS.regular, { grind }) });
    await saveBeans({ decaf: { grind: 7 } }, beaten('beans.json', () => regular(12)));
    assert.deepEqual([beans().regular.grind, beans().decaf.grind], [12, 7]);
    await other('beans.json', BEANS);
    await assert.rejects(saveBeans({ regular: { grind: 11 } }, beaten('beans.json', () => regular(12))), { message: CHANGED });
    assert.equal(beans().regular.grind, 12);
    await assert.rejects(use('saveCafe')({ base: address, fetch: beaten('cafe.json', () => Object.assign({}, CAFE, { top: 'HARBOR' })), opened: opened.cafe, changes: { bottom: 'BAR' } }), /changed since this page opened/);
    assert.deepEqual([cafe().top, cafe().bottom], ['HARBOR', 'CAFE']);
    // Never on and on: a box that is always being saved to says so in the end.
    let n = 0;
    await other('beans.json', BEANS);
    await assert.rejects(saveBeans({ decaf: { grind: 7 } }, beaten('beans.json', () => regular(20 + (n += 1)), Infinity)), /Somebody else is changing the sign/);
    assert.ok(n < 10, n + ' tries');
  });
  // The first coffees of a new sign, on two phones at once.
  await withSign({}, async ({ address, opened, other, beans }) => {
    let first = true;
    const late = async (url, options = {}) => {
      if (options.method === 'PUT' && first) { first = false; await other('beans.json', { regular: BEANS.regular }); }
      return fetch(url, options);
    };
    await use('saveBeans')({ base: address, fetch: late, opened: opened.beans, changes: { decaf: { name: 'Mine' } } });
    assert.deepEqual([beans().regular.name, beans().decaf.name], ['Fast Forward', 'Mine']);
  });
});

test('a picture gets longer to go up than the words do', async () => {
  await withSign(FILES, async (s) => {
    const real = AbortSignal.timeout;
    const waits = {};
    const timed = (url, options = {}) => { if (options.method === 'PUT') waits[String(url).includes('photos/')] = options.signal.ms; return fetch(url, options); };
    AbortSignal.timeout = (ms) => Object.assign(real.call(AbortSignal, ms), { ms });
    try { await use('saveBeans')({ base: s.address, fetch: timed, opened: s.opened.beans, changes: {}, photos: { regular: photo('new.jpg') } }); } finally { AbortSignal.timeout = real; }
    assert.deepEqual(waits, { true: 120000, false: 15000 });
  });
});

// The phone app opened on a sign with stand-ins for the browser's pictures.
async function appWithPictures(s, fetch_) {
  const app = open('grind.html', s.address, phone(), fetch_);
  await until('the app has read the sign', () => app.el('regular', 'h2').textContent === 'Fast Forward' && !app.el('cafe', '.pick').disabled);
  return app;
}
const FILE_NAME = (slot, ext) => new RegExp('^' + slot + '-\\d{4}(-\\d\\d){5}\\.' + ext + '$');

test('the phone app sends a new photo and picture itself', async () => {
  await withSign(FILES, async (s) => {
    const app = await appWithPictures(s);
    await app.el('regular', '.file').onchange({ target: { files: [new Blob(['HEIC with a place'])], value: 'x' } });
    // A smallest GIF, with a comment that must not go up.
    const gif = Buffer.concat([Buffer.from('GIF89a'), Buffer.from([1, 0, 1, 0, 0, 0, 0]), Buffer.from([0x21, 0xfe, 4]), Buffer.from('home'), Buffer.from([0]),
      Buffer.from([0x2c, 0, 0, 0, 0, 1, 0, 1, 0, 0, 2, 1, 0, 0, 0x3b])]);
    await app.el('cafe', '.file').onchange({ target: { files: [new Blob([gif])], value: 'x' } });
    app.el('cafe', '.in-top').oninput({ target: { value: 'HARBOR' } });
    await app.el('save').onclick();
    assert.equal(app.el('said').textContent, 'Saved. The TV shows it within about a minute.');
    assert.match(s.beans().regular.photo, FILE_NAME('regular', 'jpg'));
    assert.equal(String(s.box.file('mochi-cafe/photos/' + s.beans().regular.photo)), 'drawn afresh');
    assert.match(s.cafe().picture, FILE_NAME('cafe', 'gif'));
    const sent = String(s.box.file('mochi-cafe/photos/' + s.cafe().picture));
    assert.ok(sent.startsWith('GIF89a') && !sent.includes('home'), 'it moves, without its notes');
    assert.equal(s.cafe().top, 'HARBOR');
  });
});

test('the phone app says when only the coffees were saved', async () => {
  await withSign(FILES, async (s) => {
    const app = await appWithPictures(s);
    await s.other('cafe.json', Object.assign({}, CAFE, { top: 'THEIRS' }));
    app.el('regular', '.up').onclick();
    app.el('cafe', '.in-line').oninput({ target: { value: 'COFFEE' } });
    await app.el('save').onclick();
    assert.match(app.el('said').textContent, /^The coffees are saved, but not the rest\. The cafe's name or picture changed/);
    assert.equal(s.beans().regular.grind, 12);
    assert.equal(app.el('cafe', '.t').textContent, 'THEIRS', 'it shows what is there now');
  });
});

test('the photo a save replaces is removed from the box', async () => {
  await withSign(FILES, async (s) => {
    await s.save({ regular: { name: 'Hologram' } }, { regular: photo('regular-new.jpg') });
    assert.deepEqual(await s.box.files('mochi-cafe'),
      ['beans.json', 'cafe.json', 'photos/decaf-2026-12-07.jpg', 'photos/mochi-ride.gif', 'photos/regular-new.jpg']);
  });
});

test('a photo still named elsewhere is kept', async () => {
  const both = { regular: { name: 'A', photo: 'bag.jpg' }, decaf: { name: 'B', photo: 'bag.jpg' } };
  await withSign(Object.assign({}, FILES, { 'beans.json': json(both), 'photos/bag.jpg': 'both' }), async (s) => {
    await s.save({}, { regular: photo('regular-new.jpg') });
    assert.equal(s.beans().regular.photo, 'regular-new.jpg');
    assert.equal(String(s.box.file('mochi-cafe/photos/bag.jpg')), 'both');
  });
  // The cafe's own picture counts too, and nothing goes when cafe.json can't be read.
  for (const cafe of [json({ picture: 'bag.jpg' }), '{"picture": ']) {
    await withBox(async (box) => {
      const { address } = await box.page('sign', { 'beans.json': json({ regular: { name: 'A', photo: 'bag.jpg' } }), 'cafe.json': cafe, 'photos/bag.jpg': 'x' });
      const opened = await use('readFile')(address, 'beans.json', fetch);
      await use('saveBeans')({ base: address, fetch, opened, changes: {}, photos: { regular: photo('new.jpg') } });
      assert.equal(String(box.file('sign/photos/bag.jpg')), 'x', 'kept with cafe.json ' + cafe);
    });
  }
});

test("another phone's new photo is never removed", async () => {
  await withSign(FILES, async (s) => {
    await s.other('photos/decaf-2026-12-21-09-00-00.jpg', 'on its way');
    await s.save({}, { regular: photo('regular-new.jpg') });
    assert.equal(s.box.file('mochi-cafe/photos/regular-2026-12-07.jpg'), null, 'only the replaced one goes');
    assert.equal(String(s.box.file('mochi-cafe/photos/decaf-2026-12-21-09-00-00.jpg')), 'on its way');
  });
});

test("the phone app says when it can't reach the box", async () => {
  // A port nothing listens on: a server's, once it has closed.
  const gone = await new Promise((done) => {
    const server = require('net').createServer().listen(0, '127.0.0.1', () => { const { port } = server.address(); server.close(() => done(port)); });
  });
  const save = use('saveBeans')({ base: 'http://127.0.0.1:' + gone + '/mochi-cafe/', fetch, opened: BEANS, changes: { regular: { grind: 12 } } });
  await assert.rejects(save, says("Couldn't reach the box. Is this phone on the same Wi‑Fi?"));
  // The app, when the box can't be reached for the coffees at first: it says
  // so and keeps trying, even if the cafe's name is saved meanwhile.
  await withSign(FILES, async (s) => {
    let away = true;
    const flaky = (url, options) => (away && String(url).endsWith('beans.json') ? Promise.reject(new TypeError('Failed to fetch')) : fetch(url, options));
    const app = open('grind.html', s.address, phone(), flaky);
    await until('the app says so', () => app.el('said').textContent);
    assert.equal(app.el('said').textContent, "Couldn't reach the box. Is this phone on the same Wi‑Fi?");
    app.timers.length = 0; // the try waiting now is overtaken by the save
    app.el('cafe', '.in-top').oninput({ target: { value: 'HARBOR' } });
    await app.el('save').onclick();
    assert.equal(s.cafe().top, 'HARBOR');
    await until('another try waits', () => app.timers.length);
    away = false;
    app.timers.pop()();
    await until('the coffees are there', () => app.el('regular', 'h2').textContent === 'Fast Forward');
    await until('and the message is gone', () => app.el('said').textContent === '');
  });
});

test('the phone app says why the box refused a save', async () => {
  const full = 'Not enough room on the box for beans.json: 2 GB must stay free.';
  const onPut = (answer) => (url, options = {}) => (options.method === 'PUT' ? answer() : fetch(url, options));
  await withSign(FILES, async (s) => {
    const save = (answer) => use('saveBeans')({ base: s.address, fetch: onPut(answer), opened: s.opened.beans, changes: { regular: { grind: 12 } } });
    await assert.rejects(save(async () => new Response(JSON.stringify({ error: full }), { status: 507 })), says(full));
    await assert.rejects(save(async () => new Response('?', { status: 500 })), says('The box answered 500. Try again.'));
    const elsewhere = 'Open the box by its own address to change it.';
    await assert.rejects(save(async () => new Response(JSON.stringify({ error: elsewhere }), { status: 403 })), says(elsewhere));
    // The app itself shows the reason, and never says it saved.
    for (const [answer, why] of [[async () => new Response(JSON.stringify({ error: full }), { status: 507 }), full],
      [async () => { throw new TypeError('Failed to fetch'); }, "Couldn't reach the box. Is this phone on the same Wi‑Fi?"]]) {
      const app = await appWithPictures(s, onPut(answer));
      app.el('regular', '.up').onclick();
      await app.el('save').onclick();
      assert.equal(app.el('said').textContent, why);
      assert.equal(app.el('save').disabled, false, 'the change still waits');
    }
    // The Wi-Fi going between the read and the save.
    await assert.rejects(save(async () => { throw new TypeError('Failed to fetch'); }), says("Couldn't reach the box. Is this phone on the same Wi‑Fi?"));
    assert.deepEqual(s.beans(), BEANS);
  });
});

// Runs sign.js; `code` is how it ended.
function sign(...args) {
  return new Promise((done) => {
    require('child_process').execFile(process.execPath, [path.join(__dirname, '..', 'sign.js'), ...args], (e, stdout, stderr) =>
      done({ code: e ? e.code : 0, stdout, said: stderr.trim() }));
  });
}

test('a command changes a coffee', async () => {
  await withSign(FILES, async (s) => {
    const r = await sign(s.address, 'regular', '{"grind":12}');
    assert.equal(r.code, 0, r.said);
    const now = Object.assign({}, BEANS, { regular: Object.assign({}, BEANS.regular, { grind: 12 }) });
    assert.deepEqual(s.beans(), now);
    assert.deepEqual(JSON.parse(r.stdout), now);
    // With a photo, which gets a name of its own, as the phone app gives.
    const picture = path.join(s.box.home, 'my bag.PNG');
    fs.writeFileSync(picture, 'a new photo');
    assert.equal((await sign(s.address, 'decaf', '{}', picture)).code, 0);
    const { photo: file } = s.beans().decaf;
    assert.match(file, /^decaf-\d{4}(-\d\d){5}\.png$/);
    assert.equal(String(s.box.file('mochi-cafe/photos/' + file)), 'a new photo');
    assert.equal((await sign(s.address, 'cafe', '{"top":"HARBOR"}')).code, 0);
    assert.deepEqual(s.cafe(), Object.assign({}, CAFE, { top: 'HARBOR' }));
    assert.equal((await sign(s.address, 'cafe', '{}', picture)).code, 0);
    assert.match(s.cafe().picture, /^cafe-.*\.png$/);
  });
});

test('a command that saves nothing says why', async () => {
  let gone;
  await withBox(async (box) => { gone = box.pagesAt + 'mochi-cafe/'; });
  const r = await sign(gone, 'regular', '{"grind":12}');
  assert.deepEqual([r.code, r.said], [1, "Couldn't reach the box. Is this computer on the same Wi‑Fi?"]);
  await withSign(FILES, async (s) => {
    for (const wrong of [['regular', '{"grid":12}'], ['regular', '{"grind":"fine"}'], ['regular', '{"grind":50.5}'], ['regular', '{"name":5}'], ['cafe', '{"name":"x"}'], ['cafe', '{"position":"left"}'],
      ['tea', '{}'], ['regular', 'grind 12'], ['regular', '[]'], ['regular', '{}'], ['regular', '{}', '/nowhere.jpg'], ['regular', '{}', __filename]]) {
      const bad = await sign(s.address, ...wrong);
      assert.equal(bad.code, 2, wrong.join(' ') + ': ' + bad.said);
      assert.ok(bad.said && !bad.said.includes('    at '), bad.said);
    }
    fs.writeFileSync(path.join(s.box.home, 'big.gif'), Buffer.alloc(8e6 + 1));
    assert.equal((await sign(s.address, 'cafe', '{}', path.join(s.box.home, 'big.gif'))).said, 'That GIF is too big. Use one under 8 MB, or a photo.');
    assert.deepEqual(s.beans(), BEANS);
    // No page of that name: said, not made.
    assert.equal((await sign(s.box.pagesAt + 'harbor/', 'regular', '{"grind":12}')).code, 1);
  });
});

test("the sign's code opens the phone app at the box's IP", () => {
  assert.equal(use('codeAddress')('http://10.0.0.25:8090/mochi-cafe/'), 'http://10.0.0.25:8090/mochi-cafe/grind.html');
  assert.ok(template('index.html').includes('espressoStore.codeAddress(location.href)'), 'the sign uses it');
});

const EMPTY = { 'beans.json': { regular: {}, decaf: {} }, 'cafe.json': {} };

test('a sign made from the design looks like a new one', () => withBox(async (box) => {
  const r = await fetch(box.site + '/api/pages', { method: 'POST', body: JSON.stringify({ name: 'harbor', design: 'espresso-station' }) });
  assert.equal(r.status, 201);
  const address = box.pagesAt + 'harbor/';
  for (const f of ['index.html', 'beans.json', 'cafe.json']) assert.equal((await fetch(address + f)).status, 200, f);
  const sign = open('index.html', address);
  sign.doc.title = '';
  await until('the sign has read cafe.json', () => sign.doc.title);
  await new Promise((done) => setTimeout(done, 100));
  assert.equal(sign.doc.title, 'Now Serving');
  assert.equal(sign.el('oops').textContent, '');
  for (const slot of ['regular', 'decaf']) {
    assert.equal(sign.el(slot, 'h2').textContent, 'Coming soon');
    assert.equal(sign.el(slot, '.grind').hidden, true);
  }
  // To the phone app too.
  assert.deepEqual(use('beanOf')((await use('readFile')(address, 'beans.json', fetch)).regular), use('beanOf')(EMPTY['beans.json'].regular));
  assert.deepEqual(use('cafeOf')(await use('readFile')(address, 'cafe.json', fetch)), use('cafeOf')(EMPTY['cafe.json']));
}));

test('the design says what may go in every part of the sign', () => {
  const design = JSON.parse(fs.readFileSync(path.join(TEMPLATE, '..', 'designs.json'), 'utf8'))['espresso-station'];
  const parts = Object.entries(design.starts).flatMap(([file, data]) => Object.entries(data)
    .flatMap(([k, v]) => (v && typeof v === 'object' ? Object.keys(v).map((deep) => file + ' ' + k + '.' + deep) : [file + ' ' + k])));
  assert.deepEqual(Object.keys(design.parts).sort(), parts.sort());
  const read = [...['regular', 'decaf'].flatMap((slot) => Object.keys(use('beanOf')({})).map((k) => 'beans.json ' + slot + '.' + k)), ...Object.keys(use('cafeOf')({})).map((k) => 'cafe.json ' + k)];
  assert.deepEqual(parts.sort(), read.sort(), 'every part store.js reads');
});

(async () => {
  for (const [name, fn] of tests) {
    try { await fn(); passed++; } catch (e) { console.error('FAIL: ' + name + '\n  ' + (e.stack || e.message).split('\n').slice(0, 4).join('\n  ')); process.exitCode = 1; }
  }
  console.log(passed + ' passed' + (process.exitCode ? ', some FAILED' : ''));
})();
