// Tests for the espresso sign (pages/espresso-station/), run with Node:
//   node scheduler/tests/espresso.test.js
// It is opened from a real pages server on this computer, with stand-in
// elements, or in a real browser where it matters how it looks.
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { withBox } = require('./hosted_page.js');
const { openBrowser, nap } = require('./browser.js');
const { png, dotsOf } = require('./chat-phone.js');
const { withChat, formNow, JPEG, sendFile } = require('./chat-box.js');

const TEMPLATE = path.join(__dirname, '..', '..', 'pages', 'espresso-station');
const store = require('../../pages/espresso-station/store.js');
const { chatUrl } = require('../address_code.js');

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
const json = (o) => JSON.stringify(o, null, 2) + '\n';

// The sign, opened at an address with stand-in elements: its own scripts run,
// with a real fetch. el(selector, inside) finds an element, made when first
// asked for, as there is no real page.
function open(address) {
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
  const page = { document: doc, location: new URL(address), fetch, URL, AbortSignal, console };
  vm.createContext(page);
  for (const [, src, code] of template('index.html').matchAll(/<script(?: src="([^"]+)")?>([\s\S]*?)<\/script>/g)) vm.runInContext(src ? template(src) : code, page);
  return { el: (id, inside) => (inside ? doc.getElementById(id).querySelector(inside) : doc.getElementById(id)), doc };
}
async function until(what, ready) {
  for (let i = 0; i < 300 && !ready(); i++) await new Promise((r) => setTimeout(r, 10));
  assert.ok(ready(), what);
}
const says = (message) => (e) => { assert.equal(e.message, message); return true; };

// A page's files on a box, opened in a real browser: use(look), where look(x, y)
// is the colour there, in parts of the top's width and height.
async function inBrowser(files, use_) {
  const browser = await openBrowser();
  const phone = await browser.phone();
  try {
    await withBox(async (box) => {
      const { address } = await box.page('harbor', { 'index.html': template('index.html'), 'qr.js': template('qr.js'), 'store.js': template('store.js'), ...files });
      browser.lead(Number(new URL(address).port));
      const tab = await phone.tab();
      await tab.go('/harbor/');
      const until_ = async (what, ready) => {
        for (let i = 0; i < 400; i++) { if (await tab.js(ready).catch(() => false)) return; await nap(25); }
        assert.fail('waited too long until ' + what);
      };
      await until_('the coffees show', 'document.querySelector("#regular h2").textContent !== ""');
      const look = async (x, y) => {
        const at = await tab.js('(() => { const r = document.querySelector(".hero").getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; })()');
        const clip = { x: Math.floor(at.x + at.width * x), y: Math.floor(at.y + at.height * y), width: 2, height: 2, scale: 1 };
        const [dot] = dotsOf(Buffer.from((await tab.ask('Page.captureScreenshot', { format: 'png', clip })).data, 'base64'));
        return [...dot].slice(0, 3);
      };
      await use_({ tab, look, until: until_ });
    });
  } finally { await phone.away(); await browser.end(); }
}
const named = ([r, g, b]) => (Math.max(r, g, b) < 90 ? 'dark' : r > g && r > b ? 'red' : g > b ? 'green' : 'blue');

test("the sign's template has no cafe's own names or pictures", () => {
  assert.deepEqual(filesIn(TEMPLATE), ['index.html', 'qr.js', 'store.js']);
  const start = template('qr.js').split('(function')[0];
  assert.ok(start.includes('Project Nayuki') && start.includes('MIT License') && start.includes('Permission is hereby granted'), 'the MIT notice');
  for (const f of ['index.html', 'store.js']) assert.ok(!/mochi/i.test(template(f)), f + ' names no cafe');
});

test('a sign on the box says what it is', () => withBox(async (box) => {
  await box.page('harbor', { 'index.html': template('index.html') });
  const [{ about }] = await (await fetch(box.site + '/api/pages')).json();
  assert.match(about, /cafe sign.*decaf.*grind setting/i);
}));

test('a new sign shows its stand-ins, not an error', async () => {
  await withBox(async (box) => {
    const { address } = await box.page('harbor', { 'index.html': 'the sign' });
    assert.deepEqual(await use('readFile')(address, 'cafe.json', fetch), {});
    assert.deepEqual(await use('readFile')(address, 'beans.json', fetch), {});
    const sign = open(address);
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
    const sign = open(address);
    await until('the sign shows it', () => sign.el('oops').textContent);
    assert.ok(sign.el('oops').textContent.startsWith("Couldn't read beans.json"), sign.el('oops').textContent);
    // An answer that isn't the file is no coffees either.
    const broken = async () => new Response('{"error":"x"}', { status: 500 });
    await assert.rejects(use('readFile')(address, 'beans.json', broken), says("Couldn't read beans.json (the box answered 500)."));
  });
});

test("the sign's code is the box's code", () => {
  const to = use('codeAddress');
  assert.equal(to('http://10.0.0.25:8090/mochi-cafe/'), 'http://10.0.0.25/chat');
  assert.equal(to('http://10.0.0.25:8090/mochi-cafe/'), chatUrl('10.0.0.25'));
  assert.equal(to('http://tvbox.local:8090/harbor/index.html'), 'http://tvbox.local/chat');
  const sign = open('http://127.0.0.1:1/harbor/');
  assert.equal(sign.doc.querySelector('.change').href, 'http://127.0.0.1/chat', 'the sign uses it');
});

// Red to 90 of its 400, green to 130, then blue. At 20 the top of the sign has all three.
const STRIPES = { 'photos/cafe-1.png': png(100, 400, (y) => (y < 90 ? [255, 0, 0] : y < 130 ? [0, 255, 0] : [0, 0, 255])),
  'photos/cafe-1.mp4': fs.readFileSync(path.join(__dirname, 'stripes.mp4')) };

test('a sign plays its video', async () => {
  const seen = {};
  for (const [kind, position] of [['png', 20], ['mp4', 20], ['png', 0], ['mp4', 0]]) {
    await inBrowser({ ...STRIPES, 'cafe.json': json({ top: 'HARBOR', bottom: 'CAFE', picture: 'cafe-1.' + kind, position }) }, async ({ tab, look, until }) => {
      if (kind === 'mp4') {
        await until('it plays', 'document.querySelector("video").currentTime > 0.2');
        // Round and round, without sound.
        await until('it is at its end', 'document.querySelector("video").currentTime > 0.7');
        await until('it starts again', 'document.querySelector("video").currentTime < 0.5');
        assert.deepEqual(await tab.js('(({ muted, loop, paused }) => [muted, loop, paused])(document.querySelector("video"))'), [true, true, false]);
      } else await until('it is there', 'document.querySelector("img.picture").naturalWidth > 0');
      assert.equal(await tab.js('[...document.querySelectorAll(".picture")].filter((e) => e.offsetWidth).length'), 1);
      seen[kind + position] = [];
      for (const y of [0.15, 0.55, 0.92]) seen[kind + position].push(named(await look(0.95, y)));
    });
  }
  assert.deepEqual(seen.png20, ['red', 'green', 'blue']);
  assert.deepEqual(seen.mp420, seen.png20);
  assert.deepEqual(seen.mp40, seen.png0);
  assert.notDeepEqual(seen.png0, seen.png20);
});

test('a sign whose video is missing stays whole', () => inBrowser({
  'cafe.json': json({ top: 'HARBOR', bottom: 'CAFE', picture: 'cafe-1.mp4' }), 'beans.json': json({ regular: { name: 'Milano' } }),
}, async ({ tab, look, until }) => {
  await until('the video is given up', 'document.querySelector("video").hidden && document.querySelector(".name").textContent === "HARBOR"');
  assert.deepEqual(await look(0.95, 0.5), [0x2e, 0x3a, 0x33]);
  assert.equal(await tab.js('document.querySelector(".title").offsetWidth > 50 && document.querySelector("#regular h2").textContent'), 'Milano');
  assert.equal(await tab.js('document.querySelector("#oops").textContent'), '');
}));

// A new sign made from the design on a box with a chat, and its form, saved:
// save(changes, photo) has [[section, label, value]], and a photo for the regular.
const withForm = (use_) => withChat([], async (chat) => {
  const pass = await chat.ready();
  assert.equal((await chat.call('/api/pages', { name: 'harbor', design: 'espresso-station' })).status, 201);
  await use_({
    chat,
    sign: async () => {
      const sign = open(chat.box.pagesAt + 'harbor/');
      sign.doc.title = '';
      await until('the sign has read cafe.json', () => sign.doc.title);
      await nap(100); // and beans.json, asked for with it
      assert.equal(sign.el('oops').textContent, '');
      return sign;
    },
    save: async (changes, photo) => {
      assert.equal((await chat.call('/api/chat/edit', { page: 'harbor' }, pass)).status, 200);
      const form = await formNow(chat, pass);
      const byId = new Map(form.components.map((c) => [c.id, c]));
      const idOf = (title, label) => form.components.find((c) => c.component === 'Column' && c.id !== 'root' && byId.get(c.children[0]).text === title)
        .children.find((id) => byId.get(id).label === label);
      const values = Object.fromEntries(changes.map(([title, label, value]) => [idOf(title, label), value]));
      if (photo) values[idOf('Regular', 'The bag')] = (await sendFile(chat, pass, form.id, 'bag.jpg', photo, { part: idOf('Regular', 'The bag') })).json.name;
      const r = await chat.call('/api/chat/form', { id: form.id, message: form.message('save', values) }, pass);
      assert.ok([200, 202].includes(r.status), JSON.stringify(r.json));
      await chat.rest(pass);
    },
  });
}, { pagePicture: async (file) => fs.readFileSync(file) });

test("a whole coffee is changed in the sign's form", () => withForm(async ({ save, sign }) => {
  await save([['Regular', 'Name', 'Hologram'], ['Regular', 'Roaster', 'Counter Culture'], ['Regular', 'Notes', 'berry · chocolate'], ['Regular', 'Grind', 12]], JPEG);
  const now = await sign();
  assert.deepEqual(['h2', '.roaster', '.notes', '.size'].map((part) => now.el('regular', part).textContent), ['Hologram', 'Counter Culture', 'berry · chocolate', '12']);
  assert.match(now.el('regular', '.photo').style.backgroundImage, /^url\("photos\/regular-[\d-]+\.jpg"\), url\("data:/);
  // Its stand-ins for the rest.
  assert.equal(now.el('decaf', 'h2').textContent, 'Coming soon');
  assert.match(now.el('decaf', '.photo').style.backgroundImage, /^url\("data:/);
  assert.equal(now.doc.title, 'Now Serving');
}));

test('a grind can be taken off the sign', () => withForm(async ({ save, sign }) => {
  await save([['Decaf', 'Name', 'Snowfall'], ['Decaf', 'Grind', 7]]);
  assert.deepEqual([(await sign()).el('decaf', '.grind').hidden, (await sign()).el('decaf', '.size').textContent], [false, '7']);
  await save([['Decaf', 'Grind', '']]);
  const now = await sign();
  assert.deepEqual([now.el('decaf', '.grind').hidden, now.el('decaf', 'h2').textContent], [true, 'Snowfall']);
}));

test('a sign made from the design looks like a new one', () => withBox(async (box) => {
  const r = await fetch(box.site + '/api/pages', { method: 'POST', body: JSON.stringify({ name: 'harbor', design: 'espresso-station' }) });
  assert.equal(r.status, 201);
  const address = box.pagesAt + 'harbor/';
  for (const f of ['index.html', 'beans.json', 'cafe.json']) assert.equal((await fetch(address + f)).status, 200, f);
  const sign = open(address);
  sign.doc.title = '';
  await until('the sign has read cafe.json', () => sign.doc.title);
  await new Promise((done) => setTimeout(done, 100));
  assert.equal(sign.doc.title, 'Now Serving');
  assert.equal(sign.el('oops').textContent, '');
  for (const slot of ['regular', 'decaf']) {
    assert.equal(sign.el(slot, 'h2').textContent, 'Coming soon');
    assert.equal(sign.el(slot, '.grind').hidden, true);
  }
}));

test('the design says what may go in every part of the sign', () => {
  const design = JSON.parse(fs.readFileSync(path.join(TEMPLATE, '..', 'designs.json'), 'utf8'))['espresso-station'];
  const parts = Object.entries(design.starts).flatMap(([file, data]) => Object.entries(data)
    .flatMap(([k, v]) => (v && typeof v === 'object' ? Object.keys(v).map((deep) => file + ' ' + k + '.' + deep) : [file + ' ' + k])));
  assert.deepEqual(Object.keys(design.parts).sort(), parts.sort());
});

(async () => {
  for (const [name, fn] of tests) {
    try { await fn(); passed++; } catch (e) { console.error('FAIL: ' + name + '\n  ' + (e.stack || e.message).split('\n').slice(0, 4).join('\n  ')); process.exitCode = 1; }
  }
  console.log(passed + ' passed' + (process.exitCode ? ', some FAILED' : ''));
})();
