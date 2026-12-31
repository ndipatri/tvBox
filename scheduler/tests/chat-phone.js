// A phone with the chat's page open in a real browser (browser.js), used as a
// person does: by the words on it. For the chat-app-*.test.js files, whose box
// and AI are in chat-box.js. Not a test itself.
'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const { openBrowser, nap } = require('./browser.js');
const { withChat } = require('./chat-box.js');

const AT = process.env.TVBOX_CHAT_AT || '/chat';
const PASS = 'tvbox-chat-pass';
const TEXT = 'What would you like?'; // the chat's own field

// ---- Files to pick, and pictures the box gives ----

const CRC = Array.from({ length: 256 }, (x, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (bytes) => { let c = 0xffffffff; for (const b of bytes) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
// A picture of one colour, as a PNG, with a note in the file.
function png(width, height, [r, g, b] = [200, 90, 30], note = '') {
  const piece = (type, body) => {
    const all = Buffer.concat([Buffer.from(type), body]);
    const ends = Buffer.alloc(8);
    ends.writeUInt32BE(body.length, 0);
    ends.writeUInt32BE(crc(all), 4);
    return Buffer.concat([ends.subarray(0, 4), all, ends.subarray(4)]);
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(width, 0);
  head.writeUInt32BE(height, 4);
  head.set([8, 2, 0, 0, 0], 8);
  const line = Buffer.concat([Buffer.from([0]), Buffer.alloc(width * 3, Buffer.from([r, g, b]))]);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), piece('IHDR', head), piece('tEXt', Buffer.from('Comment\0' + note)), piece('IDAT', zlib.deflateSync(Buffer.alloc(line.length * height, line))), piece('IEND', Buffer.alloc(0))]);
}
// The colours in a picture of the screen: [r, g, b] of each dot.
function dotsOf(bytes) {
  let at = 8;
  let wide = 0;
  let each = 3;
  const packed = [];
  while (at < bytes.length) {
    const long = bytes.readUInt32BE(at);
    const type = bytes.toString('latin1', at + 4, at + 8);
    const body = bytes.subarray(at + 8, at + 8 + long);
    if (type === 'IHDR') { wide = body.readUInt32BE(0); each = body[9] === 6 ? 4 : 3; }
    if (type === 'IDAT') packed.push(body);
    at += long + 12;
  }
  const raw = zlib.inflateSync(Buffer.concat(packed));
  const row = wide * each;
  const dots = [];
  let above = Buffer.alloc(row);
  for (let from = 0; from < raw.length; from += row + 1) {
    const line = Buffer.from(raw.subarray(from + 1, from + 1 + row));
    for (let i = 0; i < row; i++) {
      const [a, b, c] = [i < each ? 0 : line[i - each], above[i], i < each ? 0 : above[i - each]];
      const near = [a, b, c].map((v) => Math.abs(a + b - c - v));
      line[i] += [0, a, b, (a + b) >> 1, near[0] <= near[1] && near[0] <= near[2] ? a : near[1] <= near[2] ? b : c][raw[from]];
    }
    for (let i = 0; i < row; i += each) dots.push([line[i], line[i + 1], line[i + 2]]);
    above = line;
  }
  return dots;
}
// The width and height of a JPEG.
function jpegSize(bytes) {
  for (let i = 2; i < bytes.length; i += 2 + bytes.readUInt16BE(i + 2)) if (bytes[i + 1] >= 0xc0 && bytes[i + 1] <= 0xc2) return [bytes.readUInt16BE(i + 7), bytes.readUInt16BE(i + 5)];
  return null;
}
const FILMS = { tall: path.join(__dirname, 'films', 'tall.mp4'), wide: path.join(__dirname, 'films', 'wide.mp4') };

// ---- The phone ----

function phoneOn(tab, folder, more) {
  const until = async (what, ready, ms = 10000) => {
    const end = Date.now() + ms;
    for (;;) {
      const got = await ready();
      if (got) return got;
      if (Date.now() > end) throw new Error('waited too long until ' + what + '. The page has:\n' + (await tab.tree()).map((x) => '    ' + [x.role, x.name, x.value, x.says, x.off && 'off', x.on && 'on'].filter(Boolean).join(' | ')).join('\n').slice(0, 4000) + '\n  and said: ' + tab.errors.join(' / '));
      await nap(25);
    }
  };
  const isApp = () => tab.js('Boolean(document.querySelector("flutter-view, flt-glass-pane"))');
  const texts = async () => (await tab.tree()).filter((x) => x.role === 'StaticText').map((x) => x.name);
  // The app gives a field's label as the field's name only.
  const has = async (text) => (await tab.tree()).some((x) => ['StaticText', 'textbox'].includes(x.role) && x.name === text);
  const matches = (name) => (x) => (name instanceof RegExp ? name.test(x.name) : x.name === name);
  const all = async (role, name) => (await tab.tree()).filter((x) => [].concat(role).includes(x.role) && (name === undefined || matches(name)(x)));
  const find = (role, name, n = 0) => until('there is ' + [].concat(role).join(' or ') + ' ' + name + (n ? ' (' + (n + 1) + ')' : ''), async () => (await all(role, name))[n]);

  // Brings something to where a finger can reach it: where it is then.
  async function reach(thing) {
    if (!(await isApp())) {
      await tab.ask('DOM.scrollIntoViewIfNeeded', { backendNodeId: thing.node });
      return thing.at();
    }
    let was = null;
    for (let i = 0; i < 60; i++) {
      const at = await thing.at();
      assert.ok(at, thing.name + ' is still there');
      const { top, bottom } = await room();
      const still = was && Math.abs(was.y - at.y) < 0.5;
      const inside = at.middle.y > top + 8 && at.middle.y < bottom - 8;
      const fixed = ['Start again', 'Settings', 'Ask', TEXT].includes(thing.name);
      if (still && (inside || fixed)) return at;
      if (still) await tab.wheel(Math.max(-400, Math.min(400, at.middle.y - (top + bottom) / 2)), 195, (top + bottom) / 2);
      was = at;
      await nap(40);
    }
    throw new Error(thing.name + ' can\'t be reached');
  }
  // The part of the app that scrolls: in the conversation, what is between the bar at its top and the field at its foot.
  async function room() {
    const [bar, field] = await Promise.all([all('heading', 'Ask the box'), all('textbox', TEXT)]);
    const [above, below] = await Promise.all([bar[0], field[0]].map((x) => x && x.at()));
    return { top: above ? above.bottom : 0, bottom: below ? below.y : tab.size.height };
  }
  // As a finger does: nothing happens on something that is off.
  async function tapThing(thing) {
    const { middle } = await reach(thing);
    await tab.touch(middle.x, middle.y);
  }
  const tap = async (name, n = 0) => tapThing(await find('button', name, n));
  const buttons = async () => (await all('button')).map((b) => ({ name: b.name, off: b.off }));
  const isOff = async (name) => { const b = (await all('button', name))[0]; return !b || b.off; };

  // A field with its label: what it holds, and what is said to be wrong with it.
  const field = (label) => find('textbox', label);
  const FOCUSED = '(document.activeElement.shadowRoot && document.activeElement.shadowRoot.activeElement || document.activeElement)';
  // Taps a field, as a person does before typing in it.
  async function goInto(label) {
    await tapThing(await field(label));
    await until(label + ' has the keyboard', () => tab.js('/^(INPUT|TEXTAREA)$/.test(' + FOCUSED + '.tagName) && (!' + FOCUSED + '.getAttribute("aria-label") || ' + FOCUSED + '.getAttribute("aria-label").startsWith(' + JSON.stringify(label) + '))'));
    await nap(60);
  }
  // What a field holds. The app tells the browser only about the one with the keyboard.
  async function holds(label) {
    if (!(await isApp())) return (await field(label)).value;
    await goInto(label);
    return tab.js(FOCUSED + '.value');
  }
  const clear = async () => {
    await tab.key('a', { code: 'KeyA', vk: 65, modifiers: 2, commands: ['selectAll'] });
    await tab.key('Backspace', { vk: 8, commands: ['deleteBackward'] });
  };
  async function type(label, text) {
    await goInto(label);
    await clear();
    if (text) await tab.write(text);
    await nap(60);
  }

  // Does it, and waits until a request it made to that address was answered.
  async function sends(at, does) {
    const answered = () => tab.asked.filter((r) => r.path.split('?')[0] === at && r.over).length;
    const before = answered();
    await does();
    await until(at + ' was asked', () => answered() > before);
  }
  const save = (name = 'Save') => sends('/api/chat/form', () => tap(name));
  // The page asks the box for the conversation again, as when the phone is opened.
  const wake = () => sends('/api/chat/talk', () => tab.leaveAndComeBack());
  // The buttons of the lists in the conversation: [name, off].
  const onLists = async () => (await buttons()).filter((b) => /^(Play|Edit|Delete|Turn on|Turn off)$/.test(b.name)).map((b) => [b.name, b.off]);
  // Whether its words are red.
  async function isRed(thing) {
    const { x, y, width, height } = await reach(thing);
    const { data } = await tab.ask('Page.captureScreenshot', { format: 'png', clip: { x, y: y + await tab.js('scrollY'), width, height, scale: 1 } });
    return dotsOf(Buffer.from(data, 'base64')).filter(([r, g, b]) => r > 150 && r > g + 60 && r > b + 40).length > 8;
  }

  // ---- Parts that differ between a page of HTML and the app ----

  // A menu: a <select>, or a button that opens one and has its label and what is picked.
  const menuOf = async (label) => find(['combobox', 'button'], await isApp() ? new RegExp('^' + escaped(label) + '(,? |$)') : label);
  async function picked(label) {
    const menu = await menuOf(label);
    return menu.role === 'combobox' && menu.value ? menu.value : menu.name.slice(label.length).replace(/^,? /, '');
  }
  async function offered(label) {
    if (!(await isApp())) return inSelect(await menuOf(label), 'return [...this.options].map((o) => o.textContent)');
    await openMenu(label);
    const items = [];
    await throughMenu((got) => { for (const x of got) if (!items.includes(x.name)) items.push(x.name); });
    await tab.key('Escape', { vk: 27 });
    await until('the menu closes', async () => !(await all('menuitem')).length);
    return items;
  }
  async function openMenu(label) {
    await tapThing(await menuOf(label));
    await until('the menu opens', async () => { const got = await all('menuitem'); return got.length > 0 && got.every((x) => x.name); });
    await nap(350);
  }
  // Shows `sees` the items of the open menu, which has only those in view, from its top down, until it answers something.
  async function throughMenu(sees) {
    const now = async () => (await all('menuitem')).filter((x) => x.name);
    const { middle: { x: across } } = await (await now())[0].at();
    const turn = async (by) => { await tab.wheel(by, across, tab.size.height / 2); await nap(80); };
    const known = (got) => got.map((x) => x.name).join('|');
    for (const by of [-300, 300]) {
      for (let was = '', still = 0; still < 3;) {
        const got = await now();
        const found = by > 0 && await sees(got);
        if (found) return found;
        still = known(got) === was ? still + 1 : 0;
        was = known(got);
        await turn(by);
      }
    }
    return null;
  }
  const inSelect = async (menu, body, ...args) => {
    const { object } = await tab.ask('DOM.resolveNode', { backendNodeId: menu.node });
    return (await tab.ask('Runtime.callFunctionOn', { objectId: object.objectId, functionDeclaration: 'function (...a) { ' + body + ' }', arguments: args.map((value) => ({ value })), returnByValue: true })).result.value;
  };
  async function choose(label, option) {
    if (!(await isApp())) return void assert.ok(await inSelect(await menuOf(label), 'const o = [...this.options].find((x) => x.textContent === a[0]); if (!o) return false; this.value = o.value; this.dispatchEvent(new Event("change")); return true;', option), option + ' is offered');
    await openMenu(label);
    const middle = await throughMenu(async (got) => {
      const item = got.find((x) => x.name === option);
      const at = item && await item.at();
      return at && at.middle.y > 40 && at.middle.y < tab.size.height - 40 ? at.middle : null;
    });
    assert.ok(middle, option + ' is offered');
    await tab.ask('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [middle] });
    await tab.ask('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await until('the menu closes', async () => !(await all('menuitem')).length);
    return undefined;
  }
  const sliderAt = async (label) => { const s = await find('slider', label); return Number(await inSelect(s, 'return this.getAttribute("aria-valuetext") || this.value')); };
  // The time a field holds, as 9:00 PM.
  async function time(label) {
    if (await isApp()) return picked(label);
    const at = await tab.js('(() => { const l = [...document.querySelectorAll("label")].find((x) => x.textContent === ' + JSON.stringify(label) + '); return document.getElementById(l.htmlFor).value; })()');
    return at && (Number(at.slice(0, 2)) % 12 || 12) + at.slice(2) + (at < '12' ? ' AM' : ' PM');
  }
  async function setTime(label, hhmm, ends = 'OK') {
    if (!(await isApp())) return tab.js('(() => { const l = [...document.querySelectorAll("label")].find((x) => x.textContent === ' + JSON.stringify(label) + '); const i = document.getElementById(l.htmlFor); i.value = ' + JSON.stringify(hhmm) + '; i.dispatchEvent(new Event("input")); })()');
    await tapThing(await menuOf(label));
    await find('button', 'OK');
    await nap(350);
    if (hhmm) {
      const inClock = async (role, name) => { const { middle } = await (await find(role, name)).at(); await tab.touch(middle.x, middle.y); await nap(120); };
      await inClock('button', /text input/i);
      await nap(250);
      const [h, m] = hhmm.split(':').map(Number);
      const fields = await until('the clock has its fields', async () => { const got = (await all('textbox')).filter((x) => /hour|minute/i.test(x.name)); return got.length === 2 && got; });
      for (const [i, value] of [h % 12 || 12, String(m).padStart(2, '0')].entries()) {
        const { middle } = await fields[i].at();
        await tab.touch(middle.x, middle.y);
        await nap(150);
        await clear();
        await tab.write(String(value));
        await nap(80);
      }
      await inClock(['button', 'radio', 'checkbox'], h < 12 ? 'AM' : 'PM');
    }
    const { middle } = await (await find('button', ends)).at();
    await tab.touch(middle.x, middle.y);
    await until('the clock closes', async () => !(await all('button', 'OK')).length);
    return undefined;
  }
  // The pictures to tick: { name, on, picture, video, tap() }.
  async function tiles() {
    const tree = await tab.tree();
    const starts = tree.map((x, i) => [x, i]).filter(([x]) => x.role === 'checkbox');
    return starts.map(([x, i], n) => {
      const next = n + 1 < starts.length ? starts[n + 1][1] : tree.findIndex((y, j) => j > i && ['button', 'textbox', 'DisclosureTriangle'].includes(y.role));
      const mine = tree.slice(i + 1, next < 0 ? undefined : next);
      return { name: x.name, on: x.on, says: mine.filter((y) => y.role === 'StaticText').map((y) => y.name), picture: mine.some((y) => y.role === 'image'), video: mine.some((y) => y.name === 'Video' && y.role === 'StaticText'), tap: () => tapThing(x) };
    });
  }
  const tick = async (name) => tapThing(await find('checkbox', name));
  // The sections of pictures: [title, count, open].
  const headings = async () => (await tab.tree()).filter((x) => x.canOpen && /\d+ of \d+ ticked$/.test(x.name));
  const sections = async () => (await headings()).map((x) => { const [, title, count] = /^(?:[▾▸] )?(.*?),? (\d+ of \d+ ticked)$/.exec(x.name); return [title, count, x.open]; });
  const openSection = async (title) => { await tapThing((await headings()).find((x) => x.name.includes(title))); await nap(350); };

  // Picks files in the field with that label. Each is a path, or { name, bytes } to make.
  async function pick(label, ...files) {
    const paths = files.map((f) => { if (typeof f === 'string') return f; const p = path.join(folder, f.name); if (f.bytes) fs.writeFileSync(p, f.bytes); else { fs.closeSync(fs.openSync(p, 'w')); fs.truncateSync(p, f.size); } return p; });
    const opens = await isApp() ? await find('button', new RegExp('^' + escaped(label))) : (await until(label + ' can be picked for', async () => (await tab.tree()).find((x) => x.role === 'button' && x.name.startsWith(label))));
    await tab.pickIn(() => tapThing(opens), paths);
  }
  // The files in the form: { name, note }.
  async function files() {
    const tree = await tab.tree();
    const outs = tree.map((x, i) => [x, i]).filter(([x]) => x.role === 'button' && x.name.startsWith('Take out '));
    return outs.map(([x, i], n) => {
      const from = n ? outs[n - 1][1] : 0;
      const note = tree.slice(from, i).find((y) => y.role === 'StaticText' && /so it won't show/.test(y.name));
      return { name: x.name.slice('Take out '.length), note: note ? note.name : '' };
    });
  }

  const on = async () => {
    const tree = await tab.tree();
    const here = (role, name) => tree.some((x) => x.role === role && x.name === name);
    if (here('heading', 'Set up the chat') || here('heading', 'Settings')) return 'setup';
    return here('textbox', 'PIN') ? 'enter' : here('textbox', TEXT) ? 'talk' : '';
  };
  return Object.assign(more, {
    tab, until, texts, has, all, find, tap, tapThing, reach, buttons, isOff, field, holds, type, picked, offered, choose, sliderAt, time, setTime, tiles, tick, sections, openSection, pick, files, on, isApp, room,
    shows: (text) => until('it says ' + text, () => has(text)),
    isGone: (text) => until('it no longer says ' + text, async () => !(await has(text))),
    ask: async (text) => { await type(TEXT, text); await tap('Ask'); },
    sends, save, wake, onLists, isRed, dotsOf,
    kept: (key) => tab.js('sessionStorage.getItem(' + JSON.stringify(key) + ')'),
    // How far down the screen some words are.
    y: async (text) => { const x = (await tab.tree()).find((t) => t.role === 'StaticText' && t.name === text); const at = x && await x.at(); return at ? at.y : null; },
  });
}
const escaped = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// ---- Running the tests ----

// The tests of a file, with one browser: { test, run }. A test is given
// `use(steps, does, more)`: withChat, whose `does` gets the chat with `chat.page(options)`
// (a phone that opens the chat, set up unless `new: true`).
function suite() {
  const tests = [];
  const test = (name, fn) => tests.push([name, fn]);
  async function run() {
    let passed = 0;
    const only = process.argv[2];
    const browser = await openBrowser();
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'tvbox-picked-'));
    // With TVBOX_SEE set to a folder, what the phones of a failed test showed is kept there.
    let last = [];
    const seen = async (name) => {
      if (!process.env.TVBOX_SEE) return;
      for (const [i, { png: picture, tree }] of last.entries()) {
        const to = path.join(process.env.TVBOX_SEE, name.replace(/\W+/g, '-') + '-' + i);
        fs.writeFileSync(to + '.png', picture);
        fs.writeFileSync(to + '.txt', tree);
      }
    };
    const look = async (tab) => ({
      png: Buffer.from((await tab.ask('Page.captureScreenshot', { format: 'png' })).data, 'base64'),
      tree: (await tab.tree()).map((x) => [x.role, x.name, x.value, x.says, x.off && 'off', x.on && 'on'].filter(Boolean).join(' | ')).join('\n'),
    });
    const use = (steps, does, more = {}) => withChat(steps, async (chat) => {
      const phones = [];
      const tabs = [];
      browser.lead(Number(new URL(chat.box.site).port));
      // Another page of the phone `of`, or of a new one. `lost`: what it kept for this visit is gone.
      chat.page = async ({ setup, new: fresh, of, first = '', waits = true, at = AT, ...options } = {}) => {
        const phone = of ? of.phone : await browser.phone();
        if (!of) phones.push(phone);
        const pass = of ? of.pass : fresh ? null : await chat.ready(setup);
        const tab = await phone.tab({ first: (pass && !of ? 'try { if (!localStorage.getItem("' + PASS + '")) localStorage.setItem("' + PASS + '", "' + pass + '"); } catch (e) {}\n' : '') + first, ...options });
        tabs.push(tab);
        await tab.go(at);
        const page = phoneOn(tab, folder, { phone, pass });
        if (waits) await page.until('the chat opens', async () => (await page.on()) === (pass ? 'talk' : 'setup'));
        return page;
      };
      // One whose conversation or form is there: `says` is asked for it first.
      chat.asked = async (options = {}, says) => {
        const page = await chat.page(options);
        await chat.said(page.pass, says);
        await page.wake();
        return page;
      };
      try { await does(chat); } catch (e) {
        if (process.env.TVBOX_SEE) last = await Promise.all(tabs.map((t) => look(t)));
        throw e;
      } finally { browser.lead(0); for (const p of phones) await p.away(); }
    }, Object.assign({ snapshot: async () => ({ jpeg: png(96, 54), turned: 90 }), smallPicture: async () => png(40, 60) }, more));
    try {
      for (const [name, fn] of tests.filter(([n]) => !only || n.includes(only))) {
        const began = Date.now();
        try { await fn(use, browser); passed++; } catch (e) { await seen(name); console.error('FAIL: ' + name + '\n  ' + (e.stack || e.message).split('\n').slice(0, 60).join('\n  ')); process.exitCode = 1; }
        if (process.env.TVBOX_TEST_TIMES) console.log((Date.now() - began) + ' ms ' + name);
      }
    } finally {
      await browser.end();
      fs.rmSync(folder, { recursive: true, force: true });
    }
    console.log(passed + ' passed' + (process.exitCode ? ', some FAILED' : ''));
  }
  return { test, run: () => run().catch((e) => { console.error('FAIL: ' + (e.stack || e)); process.exit(1); }) };
}

module.exports = { suite, png, jpegSize, FILMS, TEXT, nap };
