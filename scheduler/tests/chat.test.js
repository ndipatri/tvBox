// Tests for asking the box for things in plain words (scheduler/chat.js, its
// Port, its adapters and its page), run with Node:
//   node scheduler/tests/chat.test.js
// Each asks a real website on a temporary folder over HTTP. The AI companies
// are stand-ins (chat_companies.js): nothing leaves this computer.
'use strict';
const assert = require('assert');
const fs = require('fs');
const http = require('http');
const path = require('path');
const vm = require('vm');
const { withBox } = require('./hosted_page.js');
const { standIn } = require('./chat_companies.js');
const { chatAdapters } = require('../website.js');
const { createChat, FIRST } = require('../chat.js');
const { createMcp } = require('../mcp.js');
const port = require('../chat-port.js');
const forms = require('../form.js');
const { SAYS: PARTS_SAID } = require('../chat-form.js');
const { SHOW_LIST } = require('../list.js');

let passed = 0;
const tests = [];
function test(name, fn) { tests.push([name, fn]); }

// ---- A box with a chat ----

const PROVIDERS = chatAdapters(() => {});
const [ANTHROPIC, OPENAI] = PROVIDERS;
const OPUS = ANTHROPIC.models.find((m) => m.id === 'claude-opus-5-6'); // whose prices the sums below are in
const KEY = 'sk-ant-test-1234';
const PIN = '482913';
const REPLY = 120000;
const ADDRESS = { anthropic: 'https://api.anthropic.com/', openai: 'https://api.openai.com/' };
const evening = [{ from: '12-01', to: '12-31', times: [{ start: '17:00', stop: '23:00' }] }];
const FAMILY = { name: 'Family', items: ['photos/00001-beach.jpg'], schedule: evening };
const FILES = {
  'christmas/tree.mp4': 'x', 'photos/00001-beach.jpg': 'x', 'photos/00002-cake.jpg': 'x', status: 'Christmas\n',
  'filters.json': JSON.stringify({ filters: [FAMILY] }),
  'github-filters.json': JSON.stringify({ filters: [{ name: 'Christmas', anyOf: ['christmas'], except: [], schedule: evening }] }),
};
const MONDAY = '2026-12-21';
const PLAY = ['play', { playlists: ['Christmas'], until: 60 }];
const BEACH = ['remove_uploads', { names: ['photos/00001-beach.jpg'] }];
const SEE = ['see_tv', {}];
const BEACH_ASK = 'Delete beach.jpg? This can\'t be undone.';

// Runs `use(chat)` on a box. `steps`: what the AI answers, one after the
// other (then `Done.`), or a function that gives each. `more`: `files` and
// options for withBox, `check` (trouble for a key that is checked), `chat`
// (options for the chat itself), `offered` (only the companies the page offers).
async function withChat(steps, use, { files = {}, check = null, chat: forChat = {}, spent, offered = false, ...more } = {}) {
  const lines = [];
  const list = Array.isArray(steps) ? [...steps] : null;
  const ai = standIn((read, one) => (list ? list.shift() || { words: 'Done.' } : steps(read, one)), { check });
  const clock = { ms: 0, day: new Date(2026, 11, 21, 18, 0) };
  const waits = []; // what was waited for: { ms, over() }
  const wait = (ms, signal) => new Promise((resolve, reject) => {
    const w = { ms, over: resolve };
    waits.push(w);
    if (signal) signal.addEventListener('abort', () => { w.stopped = true; reject(new Error('stopped')); });
    if (ms < 30000) resolve();
  });
  const given = Object.assign({}, FILES, spent === undefined ? {} : { 'chat-spent.json': JSON.stringify({ [MONDAY]: spent }) }, files);
  await withBox(async (box) => {
    const chat = {
      box, ai, lines, waits, clock,
      on: (file) => fs.existsSync(path.join(box.root, file)),
      text: (file) => fs.readFileSync(path.join(box.root, file), 'utf8'),
      picked: () => { try { return JSON.parse(fs.readFileSync(path.join(box.root, 'override.json'), 'utf8')); } catch (e) { return null; } },
      spentToday: (day = MONDAY) => { try { return JSON.parse(fs.readFileSync(path.join(box.root, 'chat-spent.json'), 'utf8'))[day] || 0; } catch (e) { return 0; } },
      // One request: { status, json, headers, bytes }.
      call: (at, body, pass, headers = {}) => new Promise((resolve, reject) => {
        const req = http.request(box.site + at, {
          method: body === undefined ? 'GET' : 'POST',
          headers: Object.assign({ 'Content-Type': 'application/json' }, pass ? { 'X-Chat-Pass': pass } : {}, headers),
        }, (res) => {
          const parts = [];
          res.on('data', (d) => parts.push(d));
          res.on('end', () => {
            const bytes = Buffer.concat(parts);
            let json = null;
            try { json = JSON.parse(bytes); } catch (e) { /* not JSON */ }
            resolve({ status: res.statusCode, headers: res.headers, bytes, json });
          });
        });
        req.on('error', reject);
        if (body !== undefined) req.write(JSON.stringify(body));
        req.end();
      }),
      setup: (body = {}, pass) => chat.call('/api/chat/setup', Object.assign({ provider: 'anthropic', model: OPUS.id, key: KEY, pin: PIN, limit: 2 }, body), pass),
      // Sets it up, and gives the phone's pass.
      ready: async (body) => {
        const r = await chat.setup(body);
        assert.equal(r.status, 200, JSON.stringify(r.json));
        return r.json.pass;
      },
      phone: async () => (await chat.call('/api/chat/pin', { pin: PIN })).json.pass,
      ask: (pass, text = 'Do it') => chat.call('/api/chat/ask', { text }, pass),
      talk: async (pass) => {
        const r = await chat.call('/api/chat/talk', undefined, pass);
        assert.equal(r.status, 200, JSON.stringify(r.json));
        return r.json;
      },
      // The conversation, once the box is done with it or waits for a Yes.
      rest: async (pass) => {
        const { doing, ...talk } = await until('the box is done', async () => { const t = await chat.talk(pass); return !t.doing && t; });
        return Object.assign(talk, { doing });
      },
      said: async (pass, text) => {
        const r = await chat.ask(pass, text);
        assert.equal(r.status, 202, JSON.stringify(r.json));
        return chat.rest(pass);
      },
      // Yes or No to what the page asks, and what came of it.
      answer: async (pass, yes, uploads) => {
        const { asking } = await chat.talk(pass);
        assert.ok(asking, 'the page asks');
        const r = await chat.call('/api/chat/answer', { id: asking.id, yes, uploads }, pass);
        assert.equal(r.status, 202, JSON.stringify(r.json));
        return chat.rest(pass);
      },
      results: (n = ai.sent.length - 1) => ai.sent[n].read.turns.at(-1).results,
    };
    await use(chat);
    assert.deepEqual(ai.refused, [], 'everything sent was as the company takes it');
    assert.ok([...ai.sent, ...ai.checked].every((s) => s.options.redirect === 'manual'), 'no redirect is followed');
  }, Object.assign({
    files: given, now: () => clock.day, log: (l) => lines.push(l), clockIsSet: () => true,
    snapshot: async () => ({ jpeg: Buffer.from('the TV'), turned: 90 }),
    smallPicture: async (file) => Buffer.from('small ' + path.basename(file)),
    chat: Object.assign(offered ? { fetch: ai.fetch } : { adapters: chatAdapters(ai.fetch) }, { wait, tick: () => clock.ms }, forChat),
  }, more));
}
async function until(what, ready) {
  for (let i = 0; i < 400; i++) {
    const got = await ready();
    if (got) return got;
    await new Promise((r) => setTimeout(r, 5));
  }
  throw new Error('waited too long until ' + what);
}
const words = (talk) => talk.messages.map((m) => m.text);
const last = (talk) => words(talk).at(-1);
const refusal = (r, status, error) => assert.deepEqual([r.status, r.json], [status, { error }]);
// Something the test lets go of by hand.
function held() {
  let go;
  const promise = new Promise((r) => { go = r; });
  return { promise, go };
}
// The same with each provider the box has.
async function everyProvider(steps, use, more = {}) {
  for (const p of PROVIDERS) {
    const key = 'key-for-' + p.id;
    await withChat(steps.map((s) => Object.assign({}, s)), async (chat) => {
      const pass = await chat.ready({ provider: p.id, model: p.models[0].id, key });
      await use(chat, pass, p);
      assert.ok(chat.ai.sent.every((s) => s.url.startsWith(ADDRESS[p.id]) && s.key === key), p.name + ' only, with its own key');
    }, more);
  }
}

// ---- The page ----

test('a box with no key shows how to set the chat up', () => withChat([], async (chat) => {
  const { json } = await chat.call('/api/chat');
  assert.deepEqual([json.ready, json.allowed], [false, false]);
  assert.deepEqual(json.providers.map((p) => p.name), ['Anthropic', 'OpenAI']);
  for (const p of json.providers) {
    assert.match(p.keysPage, /^https:\/\//);
    assert.ok(p.models.length > 0 && p.models.every((m) => m.id && m.name), p.name + ' has models');
  }
  const r = await chat.call('/chat');
  assert.equal(r.status, 200);
  assert.match(r.headers['content-type'], /^text\/html/);
  const page = r.bytes.toString();
  for (const id of ['provider', 'model', 'keyspage', 'key', 'pin', 'limit']) assert.ok(page.includes('id="' + id + '"'), id);
  assert.match(page, /id="limit"[^>]*value="2"/);
}));

test('a company that hasn\'t been tried isn\'t offered', () => withChat([], async (chat) => {
  const { providers } = (await chat.call('/api/chat')).json;
  assert.deepEqual(providers.map((p) => p.name), ['Anthropic']);
  assert.equal(providers[0].models[0].name, 'Claude Opus 5.6', 'what the page starts on');
  refusal(await chat.setup({ provider: 'openai', model: OPENAI.models[0].id }), 400, 'The box doesn\'t know that AI. Pick one from the list.');
  assert.equal(chat.ai.checked.length, 0);
}, { offered: true }));

test('a phone without the PIN is asked for it', () => withChat([], async (chat) => {
  await chat.said(await chat.ready(), 'Play Christmas');
  const { json } = await chat.call('/api/chat');
  assert.deepEqual([json.ready, json.allowed], [true, false]);
  assert.deepEqual(Object.keys(json).sort(), ['allowed', 'providers', 'ready']);
  assert.ok(!JSON.stringify(json).includes('1234'));
}));

test('the chat can\'t be shown in a frame', () => withChat([], async (chat) => {
  const { headers, bytes } = await chat.call('/chat');
  assert.equal(headers['x-frame-options'], 'DENY');
  const policy = headers['content-security-policy'];
  assert.match(policy, /frame-ancestors 'none'/);
  assert.match(policy, /default-src 'none'/);
  const [, nonce] = /script-src 'nonce-([^']+)'/.exec(policy);
  assert.ok(bytes.toString().includes('<script nonce="' + nonce + '">'));
  assert.notEqual((await chat.call('/chat')).headers['content-security-policy'], policy, 'a new nonce each time');
  // The policy would stop these, and nothing may be put in as HTML.
  assert.ok(!/ style="| on[a-z]+="|innerHTML/.test(bytes.toString()));
}));

test('a phone can keep the chat as an app', () => withChat([], async (chat) => {
  const { headers, bytes } = await chat.call('/chat');
  const page = bytes.toString();
  assert.match(headers['content-security-policy'], /manifest-src 'self'/);
  const link = (rel) => new RegExp('<link rel="' + rel + '" href="([^"]+)">').exec(page)[1];
  const m = await chat.call(link('manifest'));
  assert.equal(m.headers['content-type'], 'application/manifest+json');
  assert.deepEqual([m.json.name, m.json.short_name, m.json.display, m.json.start_url, m.json.scope],
    ['Ask tvbox2', 'Ask tvbox2', 'standalone', '/chat', '/chat']);
  assert.ok(page.includes('<meta name="apple-mobile-web-app-title" content="Ask tvbox2">'));
  assert.ok(page.includes('<meta name="apple-mobile-web-app-capable" content="yes">'));
  // Each icon is a PNG of the size it says: the width and height are in its first bytes.
  const icons = [...m.json.icons.map((i) => [i.src, Number(i.sizes.split('x')[0])]), [link('apple-touch-icon'), 180]];
  assert.ok(m.json.icons.some((i) => i.purpose === 'maskable'));
  for (const [src, size] of icons) {
    const i = await chat.call(src);
    assert.deepEqual([i.status, i.headers['content-type'], i.bytes.readUInt32BE(16), i.bytes.readUInt32BE(20)], [200, 'image/png', size, size], src);
  }
  assert.equal((await chat.call('/chat-64.png')).status, 404);
}, { hostname: 'tvbox2' }));

test('the chat opened out of reach tries again when it is opened next', () => withChat([], async (chat) => {
  let away = true;
  const page = openPage((await chat.call('/chat')).bytes.toString(), chat.box, {
    fetch_: (at, options) => (away ? Promise.reject(new TypeError('Load failed')) : fetch(at, options)),
  });
  await until('it says so', () => page.$('said').textContent === 'Can\'t reach the box. Is this phone on the home Wi-Fi?');
  assert.equal(page.on(), '');
  away = false;
  page.wake();
  await until('the page shows the setup', () => page.on() === 'setup');
  assert.equal(page.$('said').textContent, '');
}));

// The front page's link to the chat, once the page has asked about it.
async function askLink(chat, fetch_) {
  const html = (await chat.call('/')).bytes.toString();
  assert.ok(html.indexOf('<a id="ask" href="/chat" hidden>Ask the box</a>') > html.indexOf('id="back"'), 'below Back to the schedule');
  const [fn] = /async function showAsk\([\s\S]*?\n  }\n/.exec(html);
  const link = { hidden: true };
  await new Function(fn + 'return showAsk;')()(link, fetch_ || ((at) => fetch(chat.box.site + at)));
  return !link.hidden;
}

test('the easy page links to a chat that is set up', () => withChat([], async (chat) => {
  await chat.ready();
  assert.equal(await askLink(chat), true);
}));

test('visitors aren\'t sent to the chat', () => withChat([], async (chat) => {
  assert.equal(await askLink(chat), false);
  await chat.ready();
  assert.equal(await askLink(chat, async () => { throw new TypeError('Failed to fetch'); }), false);
}));

test('the setup page says what is sent and who pays', () => withChat([], async (chat) => {
  const page = (await chat.call('/chat')).bytes.toString();
  const setup = page.slice(page.indexOf('<section id="setup"'), page.indexOf('<section id="enter"'));
  assert.match(setup, /pictures of the TV, of the photos on the box and of the pages it hosts can be sent to this company/);
  assert.match(setup, /company charges your account/);
  assert.match(setup, /key should have a limit of its own there/);
  assert.match(setup, /without the encryption/);
  assert.ok(setup.indexOf('can be sent') < setup.indexOf('id="key"'), 'before the key');
}));

// The page's own script, on stand-in elements, with this box behind it.
function openPage(html, box, { storage = new Map(), session = new Map(), fetch_ = fetch, views } = {}) {
  const went = []; // what the page was scrolled to
  const held = []; // what waits for the time a new question can't be answered
  let wake;
  const element = (tag) => ({
    tag, textContent: '', value: '', hidden: false, disabled: false, children: [], className: '',
    setAttribute() {}, scrollIntoView() { went.push(this); }, remove() { this.within.children = this.within.children.filter((c) => c !== this); },
    getContext: () => ({ translate() {}, rotate() {}, drawImage() {}, fillRect() {} }),
    toBlob(done) { done(new Blob([Buffer.from([0xff, 0xd8, 0xff]), this.width + 'x' + this.height])); },
    append(...c) { this.children.push(...c); for (const e of c) e.within = this; }, replaceChildren(...c) { this.children = []; this.append(...c); },
    // A video that is given a file knows its size at once.
    set src(file) { if (tag === 'video') setImmediate(() => { this.videoWidth = file.wide; this.videoHeight = file.high; this.onloadedmetadata(); }); },
  });
  const kept = (map) => ({ getItem: (k) => map.get(k) || null, setItem: (k, v) => map.set(k, v), removeItem: (k) => map.delete(k) });
  const byId = new Map();
  const $ = (id) => { if (!byId.has(id)) byId.set(id, Object.assign(element(), { hidden: true })); return byId.get(id); };
  // What the page sends files with, on top of fetch.
  const sentFiles = []; // { at, size, body }
  class Sender {
    constructor() { this.upload = {}; this.headers = {}; this.gone = new AbortController(); }
    open(method, at) { this.at = at; }
    setRequestHeader(k, v) { this.headers[k] = v; }
    abort() { this.gone.abort(); this.onabort(); }
    async send(body) {
      sentFiles.push({ at: this.at, size: body.size, body });
      this.upload.onprogress({ lengthComputable: true, loaded: body.size / 2, total: body.size });
      let r;
      try { r = await fetch_(box.site + this.at, { method: 'POST', headers: this.headers, body, signal: this.gone.signal }); } catch (e) { return void (this.gone.signal.aborted || this.onerror()); }
      Object.assign(this, { status: r.status, responseText: await r.text() });
      this.onload();
    }
  }
  // What tells the page which of a form's pictures are in view, when `views` is given.
  class View {
    constructor(told) { this.told = told; this.watched = []; views.push(this); }
    observe(e) { this.watched.push(e); }
    unobserve() {}
    disconnect() { this.off = true; }
    see(n, isIntersecting) { this.told([{ target: this.watched[n], isIntersecting }]); }
  }
  vm.runInNewContext(/<script nonce="[^"]+">([\s\S]*?)<\/script>/.exec(html)[1], {
    document: { getElementById: $, createElement: element, addEventListener: (what, fn) => { wake = fn; }, hidden: false },
    localStorage: kept(storage), sessionStorage: kept(session),
    fetch: (at, options) => fetch_(box.site + at, options), XMLHttpRequest: Sender, AbortSignal, IntersectionObserver: views && View, URL: { createObjectURL: (file) => file, revokeObjectURL() {} }, createImageBitmap: async (from) => ({ width: from.wide || 2, height: from.high || 1 }),
    // A page is gone with its box, or it would try it again for ever.
    setTimeout: (fn, ms) => (ms === 1200 ? held.push(fn) : setTimeout(() => { if (fs.existsSync(box.root)) fn(); }, 5)), clearTimeout, console,
  });
  // As a finger does: nothing happens on a button that is off.
  const tap = async (id) => { if (!$(id).disabled) await $(id).onclick(); };
  // Everything drawn in the form, whatever it is in.
  const inside = (e) => [e, ...e.children.flatMap(inside)];
  const drawn = () => inside($('parts'));
  const field = (label) => {
    const at = drawn().find((e) => e.children.some((c) => c.tag === 'label' && c.textContent === label));
    assert.ok(at, 'the form has ' + label);
    const [, input] = at.children;
    return { input, wrong: at.children.at(-1).textContent, type: (text) => { input.value = text; input.oninput(); }, pick: (...files) => { input.files = files.length ? files : [{}]; return input.onchange(); } };
  };
  const press = (text) => { const b = drawn().find((e) => e.tag === 'button' && e.textContent === text); return b.disabled ? undefined : b.onclick(); };
  const listed = () => inside($('messages')); // the conversation, its lists too
  return { $, tap, listed, storage, session, went, sentFiles, drawn, field, press, wake: () => wake(), read: () => held.splice(0).forEach((fn) => fn()), on: () => ['setup', 'enter', 'talk'].filter((s) => !$(s).hidden).join() };
}

test('the page sets the chat up, asks, and waits for Yes', () => withChat([
  { words: 'I see it.', calls: [SEE, BEACH] }, { words: 'It\'s gone.' },
], async (chat) => {
  const html = (await chat.call('/chat')).bytes.toString();
  const page = openPage(html, chat.box);
  await until('the page shows the setup', () => page.on() === 'setup');
  assert.equal(page.$('limit').value, 2);
  assert.equal(page.$('keyspage').href, ANTHROPIC.keysPage);
  page.$('key').value = KEY;
  page.$('pin').value = '12';
  await page.$('save').onclick();
  assert.equal(page.$('said').textContent, 'Choose a PIN of 6 to 12 digits.');
  page.$('pin').value = PIN;
  await page.$('save').onclick();
  assert.deepEqual([page.on(), page.$('said').textContent, page.$('key').value], ['talk', 'The chat is set up.', '']);
  page.$('text').value = 'Delete the beach photo';
  await page.$('ask').onclick();
  await until('the page asks', () => !page.$('asking').hidden);
  assert.equal(page.$('question').textContent, BEACH_ASK);
  assert.equal(page.$('shown').children.length, 1, 'with the photo');
  page.read();
  await page.tap('yes');
  await until('the answer shows', () => page.$('messages').children.at(-1).textContent === 'It\'s gone.');
  assert.ok(page.$('asking').hidden);
  assert.deepEqual(page.$('messages').children.map((m) => m.className), ['m you', 'm box', 'm box', 'm you', 'm ai']);
  assert.match(page.$('spent').textContent, /^About \$0\.\d\d of \$2\.00 today · key …1234$/);
  // Another phone is asked for the PIN.
  const other = openPage(html, chat.box);
  await until('the other phone is asked', () => other.on() === 'enter');
  other.$('given').value = PIN;
  await other.$('open').onclick();
  assert.equal(other.on(), 'talk');
  assert.equal(other.$('messages').children.length, 0);
}));

const CAKE = ['remove_uploads', { names: ['photos/00002-cake.jpg'] }];
// The page of a phone that has set the chat up.
async function pageOf(chat, more = {}) {
  const pass = await chat.ready(more.setup);
  const page = openPage((await chat.call('/chat')).bytes.toString(), chat.box, Object.assign({ storage: new Map([['tvbox-chat-pass', pass]]) }, more));
  await until('the page shows the conversation', () => page.on() === 'talk');
  return { pass, page };
}

test('a double tap on Yes answers only one question', () => withChat([{ calls: [BEACH, CAKE] }], async (chat) => {
  const { pass, page } = await pageOf(chat);
  await chat.said(pass);
  page.wake();
  await until('the page asks', () => page.$('question').textContent === BEACH_ASK);
  assert.ok(page.$('yes').disabled && page.$('no').disabled, 'not before it can be read');
  page.read();
  assert.ok(!page.$('yes').disabled);
  const first = page.tap('yes');
  await page.tap('yes');
  await first;
  await until('the page asks about the next', () => page.$('question').textContent.includes('cake.jpg'));
  await page.tap('yes');
  await chat.rest(pass);
  assert.ok(!chat.on('photos/00001-beach.jpg'));
  assert.ok(chat.on('photos/00002-cake.jpg'), 'the second question was not answered');
  page.read();
  await page.tap('no');
  assert.ok(chat.on('photos/00002-cake.jpg'));
}));

test('a tap answers only the question on the page', () => withChat([{ calls: [BEACH, CAKE] }], async (chat) => {
  const { pass, page } = await pageOf(chat);
  await chat.said(pass);
  page.wake();
  await until('the page asks', () => page.$('question').textContent === BEACH_ASK);
  page.read();
  await chat.answer(pass, false); // on the same phone's other tab
  await page.tap('yes');
  assert.equal(page.$('said').textContent, 'That was already answered.');
  assert.ok(chat.on('photos/00001-beach.jpg') && chat.on('photos/00002-cake.jpg'));
}));

test('the page shows the conversation the box has', () => withChat([{ words: 'Old.' }, { words: 'New.' }], async (chat) => {
  let hold = null;
  const { pass, page } = await pageOf(chat, { fetch_: async (at, options) => {
    const r = await fetch(at, options);
    const held_ = hold;
    if (held_ && at.endsWith('/talk')) { hold = null; held_.got(); await held_.promise; }
    return r;
  } });
  const shown = () => page.$('messages').children.map((m) => m.textContent);
  await chat.said(pass, 'First');
  page.wake();
  await until('the first shows', () => shown().join() === 'First,Old.');
  // An hour later it is gone, and the next has as many messages.
  chat.clock.ms += 60 * 60000 + 1;
  const late = held();
  await new Promise((got) => { hold = Object.assign(late, { got }); page.wake(); }); // a read that takes long
  await chat.said(pass, 'Second');
  page.wake();
  await until('the second shows', () => shown().join() === 'Second,New.');
  late.go();
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(shown().join(), 'Second,New.', 'an older read that comes late is dropped');
}));

test('Ask is off while the box works and when a conversation is over', async () => {
  const gate = held();
  await withChat([gate.promise], async (chat) => {
    const { page } = await pageOf(chat);
    page.$('text').value = 'Hello';
    await page.tap('ask');
    assert.ok(page.$('ask').disabled, 'while it works');
    gate.go({ trouble: 'conversation' });
    await until('it is on again', () => !page.$('ask').disabled);
  });
  await withChat([{ words: 'Hi.', used: { in: 60001, kept: 0, reused: 0, out: 1 } }], async (chat) => {
    const { page } = await pageOf(chat, { setup: { limit: 50 } });
    page.$('text').value = 'Hello';
    await page.tap('ask');
    await until('the answer shows', () => page.$('messages').children.length === 2);
    await new Promise((r) => setTimeout(r, 20));
    assert.ok(page.$('ask').disabled, 'a full conversation');
    await page.tap('again');
    assert.ok(!page.$('ask').disabled);
  });
});

// ---- Setting it up ----

test('a key Anthropic accepts is saved', () => withChat([], async (chat) => {
  const r = await chat.setup();
  assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.deepEqual(chat.ai.checked.map((s) => [s.url, s.key]), [['https://api.anthropic.com/v1/models/claude-opus-5-6', KEY]]);
  assert.deepEqual((({ ready, allowed }) => [ready, allowed])((await chat.call('/api/chat', undefined, r.json.pass)).json), [true, true]);
  assert.equal(last(await chat.said(r.json.pass)), 'Done.');
  assert.ok(chat.lines.includes('The chat was set up.'));
  // Nobody can set it up again without a pass.
  refusal(await chat.setup({ was: PIN }), 403, 'Give the PIN first.');
}));

test('a key Anthropic refuses isn\'t saved', () => withChat([], async (chat) => {
  refusal(await chat.setup(), 400, 'Anthropic didn\'t accept that key. Copy it again, all of it.');
  assert.equal((await chat.call('/api/chat')).json.ready, false);
  assert.ok(!chat.on('chat.json'));
}, { check: 'key' }));

test('a key can\'t be checked without the internet', () => withChat([], async (chat) => {
  refusal(await chat.setup(), 502, 'The box can\'t reach Anthropic right now. Check its internet and try again.');
  assert.ok(!chat.on('chat.json'));
  assert.equal(chat.ai.checked.length, 5);
}, { check: 'offline' }));

test('a key that can\'t use the model is refused', () => withChat([], async (chat) => {
  refusal(await chat.setup(), 400, 'That key can\'t use Claude Opus 5.6. Pick another, or look at the key at Anthropic.');
  assert.ok(!chat.on('chat.json'));
}, { check: 'gone' }));

test('a key pasted wrong isn\'t sent or logged', () => withChat([], async (chat) => {
  refusal(await chat.setup({ key: 'sk-ant-SECRET\n1234' }), 400, 'Anthropic didn\'t accept that key. Copy it again, all of it.');
  assert.equal(chat.ai.checked.length, 0);
  assert.ok(!chat.lines.join('\n').includes('SECRET'));
  // Spaces and a line's end around it are only from the copying.
  await chat.ready({ key: '  ' + KEY + '\n' });
  assert.equal(chat.ai.checked[0].key, KEY);
}));

test('an error\'s own words never come out of the Port', async () => {
  const fetch = async () => { throw new TypeError('invalid header value: sk-ant-SECRET'); };
  for (const a of chatAdapters(fetch)) {
    const asked = port.buildAsk({ key: 'k', model: a.models[0], instructions: '', tools: [], turns: [{ said: 'x', results: [] }] });
    for (const got of [await a.check({ key: 'k', model: 'm' }), await a.ask(asked)]) {
      assert.equal(got.trouble, 'unreachable');
      assert.equal(got.used, undefined, 'nobody knows what it cost');
      assert.ok(!JSON.stringify(got).includes('SECRET'));
    }
  }
});

test('a kept connection the company has closed isn\'t used', async () => {
  // Closes each connection the moment it is used again, as a company may.
  const server = http.createServer((req, res) => {
    req.resume().on('end', () => {
      if (req.socket.used) return req.socket.destroy();
      req.socket.used = true;
      return res.end('{}');
    });
  });
  await new Promise((go) => server.listen(0, '127.0.0.1', go));
  try {
    for (let i = 0; i < 6; i += 1) {
      const got = await port.reach(fetch, 'http://127.0.0.1:' + server.address().port, { method: 'POST', headers: { a: 'b' }, body: {} });
      assert.equal(got.status, 200, 'request ' + (i + 1));
    }
  } finally { server.closeAllConnections(); server.close(); }
});

test('only a request that was never sent is tried again', async () => {
  for (const [code, again] of [['ENOTFOUND', true], ['EAI_AGAIN', true], ['UND_ERR_CONNECT_TIMEOUT', true], ['DEPTH_ZERO_SELF_SIGNED_CERT', false], ['UND_ERR_SOCKET', false], ['ECONNRESET', false], [undefined, false]]) {
    const got = await port.reach(async () => { throw Object.assign(new TypeError('fetch failed'), { cause: { code } }); }, 'https://x/', {});
    assert.equal(got.again, again, code);
  }
  await withChat(['offline', { words: 'Hi.' }], async (chat) => {
    assert.equal(last(await chat.said(await chat.ready())), 'Hi.');
    assert.equal(chat.ai.sent.length, 2);
  });
});

test('a connection that never got to the company costs nothing', async () => {
  for (const [code, free] of [['DEPTH_ZERO_SELF_SIGNED_CERT', true], ['ERR_TLS_CERT_ALTNAME_INVALID', true], ['ECONNREFUSED', true], ['ECONNRESET', false], [undefined, false]]) {
    const got = await port.reach(async () => { throw Object.assign(new TypeError('fetch failed'), { cause: { code } }); }, 'https://x/', {});
    assert.deepEqual(got.used, free ? port.FREE : undefined, code);
  }
});

test('a PIN or a limit the box can\'t use is refused', () => withChat([], async (chat) => {
  for (const pin of ['1234', '48291a', 482913, null, '1234567890123']) refusal(await chat.setup({ pin }), 400, 'Choose a PIN of 6 to 12 digits.');
  for (const limit of [0.1, 51, '2', null, -1]) refusal(await chat.setup({ limit }), 400, 'Choose a daily limit from $0.50 to $50.');
  assert.equal(chat.ai.checked.length, 0);
  assert.ok(!chat.on('chat.json'));
}));

test('a provider or model that isn\'t in the list is refused', () => withChat([], async (chat) => {
  for (const odd of [{ provider: 'other' }, { model: 'claude-9' }, { model: OPENAI.models[0].id }, { url: 'http://10.0.0.9/' }, { provider: 'constructor' }]) {
    refusal(await chat.setup(odd), 400, 'The box doesn\'t know that AI. Pick one from the list.');
  }
  assert.equal(chat.ai.checked.length, 0);
}));

// ---- The key ----

test('nobody can read the key back', () => withChat([], async (chat) => {
  const pass = await chat.ready();
  await chat.said(pass);
  const talk = await chat.talk(pass);
  assert.equal(talk.key, '1234');
  const answers = [JSON.stringify(talk), JSON.stringify((await chat.call('/api/chat', undefined, pass)).json)];
  const mcp = (method, params) => chat.call('/mcp', { jsonrpc: '2.0', id: 1, method, params });
  const { tools } = (await mcp('tools/list')).json.result;
  for (const t of tools.filter((x) => x.annotations.readOnlyHint)) {
    answers.push(JSON.stringify((await mcp('tools/call', { name: t.name, arguments: { see_uploads: { names: ['photos/00001-beach.jpg'] }, read_page: { name: 'x' } }[t.name] || {} })).json));
  }
  for (const at of ['/chat.json', '/photos/..%2fchat.json', '/api/log', '/api/status', '/api/chat/../chat.json']) answers.push((await chat.call(at)).bytes.toString());
  assert.ok(answers.length > 10);
  for (const text of [...answers, ...chat.lines]) assert.ok(!text.includes('sk-ant-test'), text.slice(0, 200));
  assert.ok(!chat.text('chat.json').includes(PIN), 'nor is the PIN kept');
}));

test('only the box\'s own user can read the key\'s file', () => withChat([], async (chat) => {
  await chat.ready();
  assert.equal(fs.statSync(path.join(chat.box.root, 'chat.json')).mode & 0o777, 0o600);
  assert.ok(chat.text('chat.json').includes(KEY), 'this is the file');
}));

// ---- The PIN ----

test('the right PIN lets a phone ask', () => withChat([], async (chat) => {
  await chat.ready();
  const pass = await chat.phone();
  assert.match(pass, /^[0-9a-f]{64}$/);
  assert.equal(last(await chat.said(pass)), 'Done.');
}));

test('a phone without a pass is refused', () => withChat([], async (chat) => {
  await chat.ready();
  for (const pass of [undefined, 'made-up', '0'.repeat(64)]) {
    for (const [at, body] of [['ask', { text: 'x' }], ['answer', { id: 'x', yes: true }], ['setup', { key: 'x', was: PIN }], ['again', {}], ['off', { pin: PIN }], ['talk'], ['picture/0123456789abcdef']]) {
      refusal(await chat.call('/api/chat/' + at, body, pass), 403, 'Give the PIN first.');
    }
  }
  assert.equal(chat.ai.sent.length, 0);
}));

test('guessing the PIN is stopped', () => withChat([], async (chat) => {
  await chat.ready();
  for (let i = 0; i < 5; i++) refusal(await chat.call('/api/chat/pin', { pin: '00000' + i }), 403, 'That isn\'t the PIN.');
  refusal(await chat.call('/api/chat/pin', { pin: PIN }), 429, 'Too many wrong PINs. Try again in 10 minutes.');
  chat.clock.ms += 10 * 60000 - 1;
  assert.equal((await chat.call('/api/chat/pin', { pin: PIN })).status, 429);
  chat.clock.ms += 1;
  assert.ok(await chat.phone());
  // A right one starts the count again.
  for (let i = 0; i < 4; i++) await chat.call('/api/chat/pin', { pin: '000000' });
  assert.ok(await chat.phone());
  assert.equal((await chat.call('/api/chat/pin', { pin: '000000' })).status, 403);
}));

test('many guesses at once count one by one', () => withChat([], async (chat) => {
  const pass = await chat.ready();
  const tries = Array.from({ length: 50 }, (_, i) => (i % 5 === 1
    ? chat.setup({ was: '000000', key: undefined, pin: undefined }, pass) : chat.call('/api/chat/pin', { pin: '000000' })));
  const got = (await Promise.all(tries)).map((r) => r.status);
  assert.equal(got.filter((s) => s === 403).length, 5, got.join());
  assert.equal(got.filter((s) => s === 429 || s === 409).length, 45, got.join());
  assert.equal((await chat.call('/api/chat/pin', { pin: PIN })).status, 429);
}));

test('a page the box hosts can\'t ask', () => withChat([], async (chat) => {
  const pass = await chat.ready();
  for (const Origin of ['http://127.0.0.1:8090', 'http://example.com', 'null']) {
    assert.equal((await chat.call('/api/chat/ask', { text: 'x' }, pass, { Origin })).status, 403, Origin);
  }
  assert.equal(chat.ai.sent.length, 0);
}));

test('the 20 phones used last keep their passes', () => withChat([], async (chat) => {
  const first = await chat.ready();
  const second = await chat.phone();
  for (let i = 0; i < 18; i++) await chat.phone();
  await chat.talk(first); // used again
  await chat.phone();
  await chat.talk(first);
  assert.equal((await chat.call('/api/chat/talk', undefined, second)).status, 403);
}));

test('two phones can\'t both set it up', () => withChat([], async (chat) => {
  const both = await Promise.all([chat.setup(), chat.setup({ pin: '111111' })]);
  assert.deepEqual(both.map((r) => r.status).sort(), [200, 409]);
}));

// ---- Changing it ----

test('only the limit is changed', () => withChat([], async (chat) => {
  const pass = await chat.ready();
  const before = JSON.parse(chat.text('chat.json'));
  refusal(await chat.call('/api/chat/setup', { was: '000000', limit: 5 }, pass), 403, 'That isn\'t the PIN.');
  const r = await chat.call('/api/chat/setup', { was: PIN, limit: 5 }, pass);
  assert.deepEqual([r.status, r.json], [200, { message: 'Saved.' }]);
  assert.deepEqual(JSON.parse(chat.text('chat.json')), Object.assign(before, { limit: 5 }));
  assert.equal(chat.ai.checked.length, 1, 'only when it was set up');
  assert.equal((await chat.talk(pass)).limit, 5);
}));

test('a new provider without a key is refused', () => withChat([], async (chat) => {
  const pass = await chat.ready();
  refusal(await chat.call('/api/chat/setup', { was: PIN, provider: 'openai', model: OPENAI.models[0].id }, pass), 400, 'Put in a key from OpenAI.');
  assert.equal(chat.ai.checked.length + chat.ai.sent.length, 1, 'only when it was set up');
}));

test('a new PIN ends the other phones\' passes', () => withChat([], async (chat) => {
  const first = await chat.ready();
  const second = await chat.phone();
  assert.equal((await chat.call('/api/chat/setup', { was: PIN, pin: '777777' }, first)).status, 200);
  assert.equal(last(await chat.said(first)), 'Done.');
  assert.equal((await chat.ask(second)).status, 403);
  assert.equal((await chat.call('/api/chat', undefined, second)).json.allowed, false);
  assert.equal((await chat.call('/api/chat/pin', { pin: PIN })).status, 403, 'the old PIN is no good');
  assert.equal((await chat.call('/api/chat/pin', { pin: '777777' })).status, 200);
}));

test('a new PIN stops what the other phones were doing', async () => {
  const gate = held();
  await withChat([gate.promise], async (chat) => {
    const first = await chat.ready();
    await chat.ask(await chat.phone(), 'Play Christmas');
    await until('Anthropic is asked', () => chat.ai.sent.length);
    assert.equal((await chat.call('/api/chat/setup', { was: PIN, pin: '777777' }, first)).status, 200);
    gate.go({ calls: [PLAY] });
    await until('it is logged', () => chat.lines.some((l) => l.startsWith('Chat: 1 answer,')));
    assert.equal(chat.picked(), null);
    assert.equal(chat.ai.sent.length, 1);
  });
});

test('a phone that loses its pass deletes nothing more', () => withChat([{ calls: [BEACH] }], async (chat) => {
  const first = await chat.ready();
  const second = await chat.phone();
  const { asking } = await chat.said(second, 'Delete the beach photo');
  await chat.call('/api/chat/setup', { was: PIN, pin: '777777' }, first);
  assert.equal((await chat.call('/api/chat/answer', { id: asking.id, yes: true }, second)).status, 403);
  // Nor can the first, whose question it wasn't.
  assert.equal((await chat.call('/api/chat/answer', { id: asking.id, yes: true }, first)).status, 409);
  assert.ok(chat.on('photos/00001-beach.jpg'));
}));

test('taking the chat off deletes the key', () => withChat([], async (chat) => {
  const pass = await chat.ready();
  refusal(await chat.call('/api/chat/off', { pin: '000000' }, pass), 403, 'That isn\'t the PIN.');
  const r = await chat.call('/api/chat/off', { pin: PIN }, pass);
  assert.equal(r.status, 200);
  assert.match(r.json.message, /Delete the key at Anthropic too/);
  assert.ok(!chat.on('chat.json'));
  assert.equal((await chat.call('/api/chat', undefined, pass)).json.ready, false);
  assert.equal((await chat.ask(pass)).status, 403);
}));

test('a chat taken off while a key is checked stays off', async () => {
  const gate = held();
  let checks = 0;
  const slow = Object.assign({}, ANTHROPIC, { check: async () => { checks += 1; if (checks > 1) await gate.promise; return { ok: true }; } });
  await withChat([], async (chat) => {
    const pass = await chat.ready();
    const change = chat.call('/api/chat/setup', { was: PIN, key: 'another-key' }, pass);
    await until('the key is being checked', () => checks === 2);
    assert.equal((await chat.call('/api/chat/off', { pin: PIN }, pass)).status, 200);
    gate.go();
    assert.equal((await change).status, 403);
    assert.ok(!chat.on('chat.json'));
  }, { chat: { adapters: [slow] } });
});

test('changing the provider starts conversations again', () => withChat([], async (chat) => {
  const pass = await chat.ready();
  await chat.said(pass, 'What\'s on?');
  const spent = chat.spentToday();
  assert.ok(spent > 0);
  const r = await chat.call('/api/chat/setup', { was: PIN, provider: 'openai', model: OPENAI.models[0].id, key: 'sk-openai-5678' }, pass);
  assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.match(r.json.message, /Delete the old key at Anthropic too/);
  assert.ok(!chat.text('chat.json').includes(KEY));
  assert.deepEqual((await chat.talk(pass)).messages, []);
  assert.equal(chat.spentToday(), spent);
  await chat.said(pass, 'And now?');
  assert.deepEqual(chat.ai.sent.map((s) => new URL(s.url).host), ['api.anthropic.com', 'api.openai.com']);
  assert.equal(chat.ai.sent[1].read.turns.length, 1);
}));

test('a request running when the provider changes stops', async () => {
  const gate = held();
  await withChat([gate.promise], async (chat) => {
    const first = await chat.ready();
    const second = await chat.phone();
    await chat.ask(first, 'Play Christmas');
    await until('Anthropic is asked', () => chat.ai.sent.length);
    const aside = chat.spentToday();
    await chat.call('/api/chat/setup', { was: PIN, provider: 'openai', model: OPENAI.models[0].id, key: 'sk-openai-5678' }, second);
    gate.go({ calls: [PLAY] });
    await until('its cost is counted', () => chat.spentToday() !== aside);
    assert.equal(Math.round(chat.spentToday() * 1e6), 6000);
    await until('it is logged', () => chat.lines.some((l) => l.startsWith('Chat: 1 answer,')));
    assert.equal(chat.picked(), null);
    assert.equal(chat.ai.sent.length, 1);
    for (const pass of [first, second]) assert.deepEqual((await chat.talk(pass)).messages, []);
  });
});

// ---- Asking ----

test('a question is answered by using a tool', () => withChat([{ calls: [PLAY] }, { words: 'Christmas is on until 7:00 PM.' }], async (chat) => {
  const pass = await chat.ready();
  const talk = await chat.said(pass, 'Play Christmas for an hour');
  assert.deepEqual(talk.messages, [{ who: 'you', text: 'Play Christmas for an hour' }, { who: 'ai', text: 'Christmas is on until 7:00 PM.' }]);
  const picked = chat.picked();
  assert.deepEqual(picked.filters, ['Christmas']);
  assert.equal(picked.expires, new Date(2026, 11, 21, 19, 0).getTime());
  assert.ok(chat.lines.includes('Agent: play {"playlists":["Christmas"],"until":60}'), chat.lines.join('\n'));
  assert.match(chat.ai.sent[0].read.turns[0].said, /^\[Monday, December 21, 2026.*6:00 PM, .+\]\nPlay Christmas for an hour$/);
}));

test('the AI is given the box\'s own tools', () => withChat([], async (chat) => {
  await chat.said(await chat.ready());
  const { tools } = (await chat.call('/mcp', { jsonrpc: '2.0', id: 1, method: 'tools/list' })).json.result;
  assert.ok(tools.length >= 23);
  const given = chat.ai.sent[0].read.tools;
  assert.deepEqual(given.slice(0, -2), tools.map((t) => ({ name: t.name, description: t.description, input: t.inputSchema })));
  // And two of its own, that no other agent has.
  assert.deepEqual(given.slice(-2).map((t) => t.name), ['show_form', 'show_list']);
  assert.deepEqual(Object.keys(PARTS_SAID), forms.PARTS, 'it is told of every part');
  for (const name of forms.PARTS) assert.ok(given.at(-2).description.includes(name + ' {'), name);
  assert.match(given.at(-2).description, /Make or change nothing for it before it is filled in/);
}));

test('a person says filter in the chat', () => withChat([], async (chat) => {
  await chat.said(await chat.ready());
  assert.ok(chat.ai.sent[0].read.instructions.includes('If they say filter, they mean a playlist, its old name.'));
}));

test('the AI is told the box\'s own words, but for asking first', () => withChat([], async (chat) => {
  await chat.box.page('menu', { 'index.html': '<meta name="description" content="Soups.">' });
  await chat.said(await chat.ready());
  const { instructions } = (await chat.call('/mcp', { jsonrpc: '2.0', id: 1, method: 'initialize', params: {} })).json.result;
  const told = chat.ai.sent[0].read.instructions;
  const left = 'Before you delete anything, tell the person exactly what would go and wait for a yes. ';
  assert.ok(instructions.includes(left));
  assert.ok(told.startsWith(instructions.replace(left, '')), told);
  assert.ok(told.includes('menu: "Soups."') && told.includes('The page itself asks the person'));
}));

test('a refusal by the box goes back to the AI', () => withChat([{ calls: [['play', { playlists: ['Easter'], until: 60 }]] }], async (chat) => {
  await chat.said(await chat.ready());
  assert.deepEqual(chat.results(), [{ parts: ['No playlist called Easter on the box.'], error: true }]);
  assert.equal(chat.picked(), null);
}));

test('the picture of the TV shows in the chat', () => withChat([{ calls: [SEE] }, { words: 'A tree.' }], async (chat) => {
  const pass = await chat.ready();
  const talk = await chat.said(pass, 'What\'s on the TV?');
  const { parts } = chat.results()[0];
  assert.deepEqual(parts[1], { picture: 'the TV', type: 'image/jpeg' });
  assert.match(parts[0], /Christmas.*turned 90 degrees clockwise/);
  const { pictures: [{ id, turned }] } = talk.messages.find((m) => m.pictures);
  assert.equal(turned, 90);
  const r = await chat.call('/api/chat/picture/' + id, undefined, pass);
  assert.deepEqual([r.status, r.headers['content-type'], r.bytes.toString()], [200, 'image/jpeg', 'the TV']);
  assert.equal((await chat.call('/api/chat/picture/' + id)).status, 403);
  assert.equal((await chat.call('/api/chat/picture/' + id, undefined, await chat.phone())).status, 404, 'nor another phone\'s');
}));

test('a follow-up question remembers the one before', () => withChat([{ calls: [PLAY] }, { words: 'It\'s on.' }, { words: 'Two, then.' }], async (chat) => {
  const pass = await chat.ready();
  await chat.said(pass, 'Play Christmas for an hour');
  await chat.said(pass, 'Make it two');
  const [, second, third] = chat.ai.sent.map((s) => s.body.messages);
  assert.deepEqual(third.slice(0, 3), second);
  assert.equal(third.length, 5);
  assert.match(third[4].content[0].text, /\]\nMake it two$/);
  assert.deepEqual(chat.ai.sent[2].body.system, chat.ai.sent[0].body.system);
}));

// ---- Asking first ----

const beach = (chat) => chat.on('photos/00001-beach.jpg');

test('a delete waits for Yes', () => withChat([{ calls: [BEACH] }, { words: 'Gone.' }], async (chat) => {
  const pass = await chat.ready();
  const { asking } = await chat.said(pass, 'Delete the beach photo');
  assert.equal(asking.words, BEACH_ASK);
  assert.equal((await chat.call('/api/chat/picture/' + asking.pictures[0].id, undefined, pass)).bytes.toString(), 'small 00001-beach.jpg');
  assert.ok(beach(chat));
  assert.equal(chat.ai.sent.length, 1);
  const talk = await chat.answer(pass, true);
  assert.ok(!beach(chat));
  assert.ok(chat.on('photos/00002-cake.jpg'));
  assert.deepEqual(words(talk), ['Delete the beach photo', BEACH_ASK, 'Yes', 'Gone.']);
  assert.equal(chat.results()[0].error, false);
}));

test('No deletes nothing', () => withChat([{ calls: [BEACH] }, { words: 'Kept.' }], async (chat) => {
  const pass = await chat.ready();
  await chat.said(pass);
  assert.equal(last(await chat.answer(pass, false)), 'Kept.');
  assert.ok(beach(chat));
  assert.deepEqual(chat.results(), [{ parts: ['The person said no, so this wasn\'t done.'], error: true }]);
}));

test('a question left unanswered deletes nothing', () => withChat([{ calls: [BEACH] }, { calls: [BEACH] }, { words: 'Hello.' }], async (chat) => {
  const pass = await chat.ready();
  const { asking } = await chat.said(pass);
  chat.clock.ms += 10 * 60000 + 1;
  refusal(await chat.call('/api/chat/answer', { id: asking.id, yes: true }, pass), 409, 'That was already answered.');
  assert.equal(chat.ai.sent.length, 1);
  // Another question first.
  const again = (await chat.said(pass, 'Delete it now')).asking;
  assert.deepEqual(chat.results(1), [{ parts: ['The person didn\'t say yes, so this wasn\'t done.'], error: true }]);
  assert.equal(last(await chat.said(pass, 'Never mind')), 'Hello.');
  refusal(await chat.call('/api/chat/answer', { id: again.id, yes: true }, pass), 409, 'That was already answered.');
  assert.ok(beach(chat));
}));

test('each delete in one answer is asked about', () => withChat([
  { calls: [BEACH, ['remove_playlist', { name: 'Family', version: 'x' }], SEE] }, { words: 'Only the photo.' },
], async (chat) => {
  const pass = await chat.ready();
  assert.equal((await chat.said(pass)).asking.words, BEACH_ASK);
  assert.equal((await chat.answer(pass, true)).asking.words, 'Delete the playlist Family? This can\'t be undone.');
  assert.ok(!beach(chat));
  assert.equal(chat.ai.sent.length, 1);
  assert.equal(last(await chat.answer(pass, false)), 'Only the photo.');
  assert.ok(chat.text('filters.json').includes('Family'));
  const got = chat.results();
  assert.deepEqual(got.map((r) => r.error), [false, true, false]);
  assert.equal(got[1].parts[0], 'The person said no, so this wasn\'t done.');
  assert.equal(got[2].parts[1].picture, 'the TV');
}));

test('Yes tapped twice counts once', () => withChat([{ calls: [BEACH] }], async (chat) => {
  const pass = await chat.ready();
  const { asking } = await chat.said(pass);
  const yes = () => chat.call('/api/chat/answer', { id: asking.id, yes: true }, pass);
  const both = (await Promise.all([yes(), yes()])).sort((a, b) => a.status - b.status);
  assert.equal(both[0].status, 202);
  refusal(both[1], 409, 'That was already answered.');
  await chat.rest(pass);
  assert.equal(chat.lines.filter((l) => l.startsWith('Agent: remove_uploads')).length, 1);
}));

test('nobody is asked about something that isn\'t there', () => withChat([
  { calls: [['remove_uploads', { names: ['photos/00009-gone.jpg'] }], ['remove_playlist', { name: 'Easter', version: 'x' }], ['remove_playlist', { name: 'Christmas', version: 'x' }], ['remove_page', { name: 'menu' }]] },
], async (chat) => {
  const pass = await chat.ready();
  assert.equal((await chat.said(pass)).asking, null);
  assert.deepEqual(chat.results().map((r) => [r.parts[0], r.error]), [
    ['Not an upload on the box: photos/00009-gone.jpg. Nothing was removed.', true], ['No playlist called Easter on the box.', true],
    ['Christmas comes from GitHub. Turn it off on this box with switch_playlist.', true], ['No page called menu on the box.', true],
  ]);
  assert.ok(!chat.lines.some((l) => l.startsWith('Agent: remove')));
}));

// Asks for save_playlist with a version that is right.
const saving = (filter, more = {}) => (read, one) => {
  const got = read.turns.at(-1).results[0];
  if (!got) return { calls: [['get_playlists', {}]] };
  if (read.turns.length > 3) return { words: 'Saved.' };
  return { calls: [['save_playlist', { playlist: filter, version: JSON.parse(got.parts[0]).version, ...more }]] };
};
const LATER = [{ from: '12-01', to: '12-31', times: [{ start: '18:00', stop: '22:00' }] }];
const filterNamed = (chat, name) => JSON.parse(chat.text('filters.json')).filters.find((f) => f.name === name);

test('replacing a playlist waits for Yes', async () => {
  await withChat(saving(Object.assign({}, FAMILY, { schedule: LATER })), async (chat) => {
    const pass = await chat.ready();
    assert.equal((await chat.said(pass)).asking.words, 'Change when the playlist Family plays?');
    assert.equal(filterNamed(chat, 'Family').schedule[0].times[0].start, '17:00');
    await chat.answer(pass, true);
    assert.equal(filterNamed(chat, 'Family').schedule[0].times[0].start, '18:00');
  });
  await withChat(saving(Object.assign({}, FAMILY, { name: 'Cake' })), async (chat) => {
    const talk = await chat.said(await chat.ready());
    assert.deepEqual([talk.asking, last(talk)], [null, 'Saved.']);
    assert.ok(filterNamed(chat, 'Cake'));
  });
});

test('renaming a playlist waits for Yes', () => withChat(saving(Object.assign({}, FAMILY, { name: 'Kin' }), { replaces: 'Family' }), async (chat) => {
  const pass = await chat.ready();
  assert.equal((await chat.said(pass)).asking.words, 'Rename the playlist Family to Kin?');
  assert.ok(filterNamed(chat, 'Family') && !filterNamed(chat, 'Kin'));
  await chat.answer(pass, true);
  assert.ok(!filterNamed(chat, 'Family') && filterNamed(chat, 'Kin'));
}));

test('the question says what would change', async () => {
  const asked = async (next, more, files = {}) => {
    let words;
    await withChat(saving(next, more), async (chat) => {
      const { asking } = await chat.said(await chat.ready());
      words = asking && asking.words;
    }, { files });
    return words;
  };
  const as = (more) => Object.assign({}, FAMILY, more);
  const cake = { items: ['photos/00002-cake.jpg'] };
  const web = (site) => ({ 'filters.json': JSON.stringify({ filters: [as({ websites: [Object.assign({ url: 'https://example.com/' }, site)] })] }) });
  assert.equal(await asked(as(cake)), 'Change what the playlist Family plays?');
  assert.equal(await asked(as({ folders: ['christmas'] })), 'Change what the playlist Family plays?');
  assert.equal(await asked({ name: 'Family', uploads_after: true }), 'Change what the playlist Family plays?');
  assert.equal(await asked({ name: 'Family', leave_out: ['christmas/tree.mp4'] }), 'Change what the playlist Family plays?');
  assert.equal(await asked({ name: 'Family', schedule: evening, websites: [{ url: 'https://example.com/', refreshMinutes: 5 }] }, {}, web({ refreshMinutes: 60 })), 'Change what the playlist Family plays?');
  assert.equal(await asked(as({ ...cake, schedule: LATER })), 'Change what the playlist Family plays, and when?');
  assert.equal(await asked(as({ name: 'Kin', schedule: LATER }), { replaces: 'Family' }), 'Rename the playlist Family to Kin, and change when it plays?');
  assert.equal(await asked(as({ name: 'Kin', ...cake }), { replaces: 'Family' }), 'Rename the playlist Family to Kin, and change what it plays?');
  assert.equal(await asked(as({ name: 'Kin', ...cake, schedule: LATER }), { replaces: 'Family' }), 'Rename the playlist Family to Kin, and change what it plays and when?');
  // What is left out stays, so only what is said counts.
  assert.equal(await asked({ name: 'Family', schedule: [] }), 'Change when the playlist Family plays?');
  // Christmas is from GitHub, and keeps its capitals.
  assert.equal(await asked({ name: 'christmas', schedule: LATER }), 'Change when the playlist Christmas plays?');
});

test('saving a playlist as it is asks nothing', async () => {
  // The same, written another way, and with less said of it.
  for (const same of [{ schedule: [{ times: [{ stop: '23:00', start: '17:00' }], to: '12-31', from: '12-01' }], items: FAMILY.items, name: 'Family' }, { name: 'Family', schedule: evening }, { name: 'Family' }]) {
    await withChat(saving(same), async (chat) => {
      const talk = await chat.said(await chat.ready());
      assert.deepEqual([talk.asking, last(talk)], [null, 'Saved.']);
      assert.deepEqual(filterNamed(chat, 'Family'), FAMILY);
    });
  }
});

test('changing which new photos join is asked about', async () => {
  const joins = { name: 'Ours', uploads_after: 0, schedule: [] };
  for (const [was, now] of [[joins, 2], [{ ...FAMILY, name: 'Ours', uploads_after: 3 }, 0], [joins, false], [{ ...FAMILY, name: 'Ours' }, true]]) {
    await withChat(saving({ name: 'Ours', uploads_after: now }), async (chat) => {
      const { asking } = await chat.said(await chat.ready());
      assert.equal(asking && asking.words, 'Change what the playlist Ours plays?', String(now));
    }, boxOf([was]));
  }
  for (const same of [true, 0]) {
    await withChat(saving({ name: 'Ours', uploads_after: same }), async (chat) => assert.equal((await chat.said(await chat.ready())).asking, null), boxOf([joins]));
  }
});

test('a Yes changes only what the question said', () => withChat(saving({ ...FAMILY, schedule: LATER }), async (chat) => {
  const pass = await chat.ready();
  assert.equal((await chat.said(pass)).asking.words, 'Change when the playlist Family plays?');
  // On another phone, while the question is open.
  assert.ok(!(await mcpUse(chat, 'change_playlist_items', { name: 'Family', add: ['photos/00002-cake.jpg'] })).isError);
  await chat.answer(pass, true);
  assert.deepEqual([filterNamed(chat, 'Family').items, filterNamed(chat, 'Family').schedule], [[...FAMILY.items, 'photos/00002-cake.jpg'], LATER]);
}));

test('putting GitHub\'s version back waits for Yes', async () => {
  const github = { use_github: true };
  const mine = { name: 'Christmas', github: 'Christmas', folders: ['christmas'], schedule: LATER };
  await withChat(saving({ name: 'Christmas' }, github), async (chat) => {
    const pass = await chat.ready();
    assert.equal((await chat.said(pass)).asking.words, 'Put the playlist Christmas back as GitHub has it? This box\'s own changes to it would go.');
    assert.ok(chat.text('filters.json').includes('18:00'));
    await chat.answer(pass, true);
    assert.ok(!chat.text('filters.json').includes('18:00'));
  }, { files: { 'filters.json': JSON.stringify({ filters: [mine] }) } });
  // It is GitHub's already.
  await withChat(saving({ name: 'Christmas' }, github), async (chat) => assert.equal((await chat.said(await chat.ready())).asking, null));
});

test('a new website waits for Yes', async () => {
  const site = 'https://example.com/?q=hello';
  for (const shown of [{ websites: [{ url: site }] }, { website: { url: site } }]) {
    await withChat(saving(Object.assign({ name: 'Web', schedule: evening }, shown)), async (chat) => {
      const pass = await chat.ready();
      assert.equal((await chat.said(pass)).asking.words, 'Show this website on the TV? ' + site);
      assert.equal(filterNamed(chat, 'Web'), undefined);
      await chat.answer(pass, true);
      assert.ok(filterNamed(chat, 'Web'));
    });
  }
  // One the filter shows already isn't new.
  const web = { name: 'Web', schedule: evening, websites: [{ url: site }] };
  await withChat(saving(Object.assign({}, web, { schedule: LATER })), async (chat) => {
    assert.equal((await chat.said(await chat.ready())).asking.words, 'Change when the playlist Web plays?');
  }, { files: { 'filters.json': JSON.stringify({ filters: [web] }) } });
  // A page the box hosts is its own.
  let at;
  await withChat((read, one) => saving({ name: 'Sign', schedule: evening, websites: [{ url: at }] })(read, one), async (chat) => {
    await chat.box.page('menu', { 'index.html': 'x' });
    at = (await (await fetch(chat.box.site + '/api/pages')).json())[0].address;
    assert.equal(last(await chat.said(await chat.ready())), 'Saved.');
  });
});

test('a page taken off is said to be kept a while', () => withChat([{ calls: [['remove_page', { name: 'menu' }]] }], async (chat) => {
  await chat.box.page('menu', { 'index.html': 'x' });
  const { asking } = await chat.said(await chat.ready());
  assert.equal(asking.words, 'Take the page menu off the box? It can be put back for 30 days.');
}));

test('Yes works at the daily limit', () => withChat([
  { calls: [BEACH] }, { words: 'Hi.', used: { in: 50000, kept: 0, reused: 0, out: 1 } },
], async (chat) => {
  const pass = await chat.ready();
  await chat.said(pass);
  await chat.said(await chat.phone()); // another phone spends the rest
  const talk = await chat.answer(pass, true);
  assert.ok(!beach(chat));
  assert.equal(last(talk), 'Done. Not enough is left of today\'s $2.00 to say more.');
  assert.equal(chat.ai.sent.length, 2);
  // The AI is told of it with the next question.
  chat.clock.day = new Date(2026, 11, 22, 9, 0);
  assert.equal(last(await chat.said(pass)), 'Done.');
  assert.deepEqual(chat.results().map((r) => r.error), [false]);
}, { spent: 1.7 }));

test('a tool that deletes and has no words to ask with is refused', async () => {
  const tools = [{ name: 'format_card', description: 'Clears the card.', inputSchema: { type: 'object' }, annotations: { destructiveHint: true } }];
  let ran = 0;
  const agents = { tools, wrong: () => null, call: async () => { ran += 1; return { content: [] }; }, introduce: async () => '' };
  await withChat([{ calls: [['format_card', {}]] }], async (chat) => {
    await chat.said(await chat.ready());
    assert.deepEqual(chat.results(), [{ parts: ['The chat can\'t do that.'], error: true }]);
    assert.equal(ran, 0);
  }, { chat: { agents } });
  const real = createMcp({ handle: async () => {}, log() {}, pagesPort: 80 }).tools;
  for (const t of real.filter((x) => x.annotations.destructiveHint)) assert.ok(FIRST[t.name], t.name + ' is asked about');
});

// ---- The daily limit ----

test('the day\'s cost is added up', () => withChat([{ words: 'Hi.', used: { in: 1000, kept: 6000, reused: 10000, out: 500 } }], async (chat) => {
  const pass = await chat.ready();
  assert.deepEqual(OPUS.prices, { in: 4, keep: 5, reuse: 0.2, out: 20 });
  await chat.said(pass);
  assert.equal(chat.spentToday().toFixed(6), '0.046000');
  assert.equal((await chat.talk(pass)).today, 0.05);
}));

const LEFT = 'Not enough is left of today\'s $2.00. It starts again at midnight.';

test('the chat stops at the daily limit', () => withChat([], async (chat) => {
  const pass = await chat.ready();
  refusal(await chat.ask(pass), 429, LEFT);
  assert.equal(chat.ai.sent.length, 0);
  chat.clock.day = new Date(2026, 11, 22, 0, 1);
  assert.equal(last(await chat.said(pass)), 'Done.');
  assert.ok(chat.spentToday('2026-12-22') > 0);
  assert.equal(chat.spentToday(), 2.01);
}, { spent: 2.01 }));

test('a restart doesn\'t forget what was spent', async () => {
  let files;
  let pass;
  await withChat([], async (chat) => {
    pass = await chat.ready();
    files = { 'chat.json': chat.text('chat.json'), 'chat-spent.json': chat.text('chat-spent.json') };
  }, { spent: 2.01 });
  await withChat([], async (chat) => {
    refusal(await chat.ask(pass), 429, LEFT);
    assert.equal(chat.ai.sent.length, 0);
  }, { files });
  // A sum that can't be read counts as the limit reached.
  for (const odd of ['{', '[]', '{"2026-12-21":"x"}', '{"2026-12-21":-5}']) {
    await withChat([], async (chat) => { refusal(await chat.ask(pass), 429, LEFT); }, { files: Object.assign({}, files, { 'chat-spent.json': odd }) });
  }
});

test('a request that might pass the limit isn\'t sent', () => withChat([], async (chat) => {
  refusal(await chat.ask(await chat.ready()), 429, LEFT);
  assert.equal(chat.ai.sent.length, 0);
  assert.equal(chat.spentToday(), 1.99);
}, { spent: 1.99 }));

test('a first question counts the tools it sends', async () => {
  const gate = held();
  await withChat([gate.promise], async (chat) => {
    const pass = await chat.ready();
    await chat.ask(pass, 'Hi');
    await until('Anthropic is asked', () => chat.ai.sent.length);
    const { body } = chat.ai.sent[0];
    const most = ((JSON.stringify(body.tools).length + body.system.length) / 2 * 5 + 8000 * 20) / 1e6;
    assert.ok(chat.spentToday() > most * 0.98, chat.spentToday() + ' set aside, for ' + most);
    assert.ok(most > 0.1);
    gate.go({ words: 'Hi.' });
    await chat.rest(pass);
    assert.equal(chat.spentToday().toFixed(6), '0.006000');
  });
});

test('a cost counts for the day it was asked on', async () => {
  const gate = held();
  await withChat([gate.promise], async (chat) => {
    chat.clock.day = new Date(2026, 11, 21, 23, 59);
    const pass = await chat.ready();
    await chat.ask(pass);
    await until('Anthropic is asked', () => chat.ai.sent.length);
    chat.clock.day = new Date(2026, 11, 22, 0, 1);
    gate.go({ words: 'Hi.' });
    await chat.rest(pass);
    assert.equal(chat.spentToday().toFixed(6), '0.006000');
    assert.equal(chat.spentToday('2026-12-22'), 0);
  });
});

test('a request with no answer counts in full', () => withChat(['never'], async (chat) => {
  const pass = await chat.ready();
  await chat.ask(pass);
  await until('Anthropic is asked', () => chat.ai.sent.length);
  const aside = chat.spentToday();
  assert.ok(aside > 0.08);
  chat.waits.find((w) => w.ms === REPLY && !w.stopped).over();
  assert.equal(last(await chat.rest(pass)), 'The box can\'t reach Anthropic right now. The TV keeps playing.');
  assert.equal(chat.spentToday(), aside);
}));

test('an answer that doesn\'t say what it used counts in full', async () => {
  const gate = held();
  await withChat([gate.promise], async (chat) => {
    const pass = await chat.ready();
    await chat.ask(pass);
    await until('Anthropic is asked', () => chat.ai.sent.length);
    const aside = chat.spentToday();
    assert.ok(aside > 0.08);
    gate.go({ words: 'Hi.', used: null });
    assert.equal(last(await chat.rest(pass)), 'Hi.');
    assert.equal(chat.spentToday(), aside);
  });
});

test('nothing is spent when the sum can\'t be saved', () => withChat([], async (chat) => {
  const pass = await chat.ready();
  fs.mkdirSync(path.join(chat.box.root, 'chat-spent.json.part')); // so it can't be written
  refusal(await chat.ask(pass), 500, 'Something went wrong on the box.');
  assert.equal(chat.ai.sent.length, 0);
  fs.rmdirSync(path.join(chat.box.root, 'chat-spent.json.part'));
  assert.equal(last(await chat.said(pass)), 'Done.');
}));

test('nothing is spent before the box knows the date', () => withChat([], async (chat) => {
  refusal(await chat.ask(await chat.ready()), 409, 'The box doesn\'t know the date yet. Try again in a minute.');
  assert.equal(chat.ai.sent.length, 0);
}, { clockIsSet: () => false }));

const TOO_MANY = 'That took too many steps, so I stopped. Try asking for less at once.';

test('an AI that goes round and round is stopped', () => withChat(() => ({ calls: [['read_log', {}]] }), async (chat) => {
  assert.equal(last(await chat.said(await chat.ready())), TOO_MANY);
  assert.equal(chat.ai.sent.length, 15);
}));

// ---- When it goes wrong ----

const SAYS = {
  offline: 'The box can\'t reach Anthropic right now. The TV keeps playing.',
  key: 'Anthropic no longer accepts the key. Put in a new one.',
  credit: 'The Anthropic account is out of credit, or at its own limit. Look there.',
  'own limit': 'The Anthropic account is out of credit, or at its own limit. Look there.',
  slow: 'Anthropic is asking the box to slow down. Try again in a minute.',
  busy: 'Anthropic is too busy right now. Try again in a minute.',
  broken: 'Something went wrong at Anthropic. Try again in a minute.',
  gone: 'The chat needs an update: Anthropic didn\'t take the request.',
};
const troubled = (kind) => (kind === 'offline' ? 'offline' : { trouble: kind });
const TRIES = { offline: 5, slow: 2, busy: 2, broken: 2 };
async function saysOf(kind) {
  await withChat(() => troubled(kind), async (chat) => {
    assert.equal(last(await chat.said(await chat.ready())), SAYS[kind]);
    assert.equal(chat.ai.sent.length, TRIES[kind] || 1, kind);
    assert.equal(chat.spentToday(), 0, kind + ' costs nothing');
    const word = { offline: 'unreachable', broken: 'other', gone: 'request', 'own limit': 'credit' }[kind] || kind;
    assert.ok(chat.lines.some((l) => l.startsWith('Chat: Anthropic: ' + word)), chat.lines.join('\n'));
    assert.equal((await chat.call('/')).status, 200);
  });
}

test('the chat says why it can\'t answer', async () => {
  for (const kind of ['offline', 'key', 'credit', 'own limit', 'slow', 'busy']) await saysOf(kind);
});

test('any other trouble is said too', async () => {
  for (const kind of ['broken', 'gone']) await saysOf(kind);
});

test('a short dropout is waited out', async () => {
  const doing = [];
  let look = null;
  await withChat(async () => {
    doing.push((await look()).doing);
    return doing.length < 5 ? 'offline' : { words: 'Here.' };
  }, async (chat) => {
    const pass = await chat.ready();
    look = () => chat.talk(pass);
    assert.equal(last(await chat.said(pass)), 'Here.');
    assert.deepEqual(chat.waits.map((w) => w.ms).filter((ms) => ms < REPLY / 4), [2000, 4000, 8000, 15000]);
    assert.deepEqual(doing, ['Thinking…', ...Array(4).fill('Can\'t reach Anthropic. Trying again…')]);
  });
});

test('a long dropout is given up after a minute', async () => {
  let late = null;
  await withChat(() => { late(); return 'offline'; }, async (chat) => {
    late = () => { chat.clock.ms += 25000; };
    assert.equal(last(await chat.said(await chat.ready())), SAYS.offline);
    assert.equal(chat.ai.sent.length, 3);
  });
});

test('Start again stops the tries', async () => {
  let again = null;
  await withChat(async () => { await again(); return 'offline'; }, async (chat) => {
    const pass = await chat.ready();
    again = () => chat.call('/api/chat/again', {}, pass);
    await chat.ask(pass);
    await until('the box tried', () => chat.lines.some((l) => l.includes('unreachable')));
    await new Promise((r) => { setTimeout(r, 50); });
    assert.equal(chat.ai.sent.length, 1);
    assert.deepEqual((await chat.talk(pass)).messages, []);
  });
});

const saidTo = (chat, n = chat.ai.sent.length - 1) => chat.ai.sent[n].read.turns.map((t) => t.said).filter(Boolean);

test('a question that failed goes with the next one', () => withChat([...Array(10).fill('offline'), { words: 'It\'s on.' }, { words: 'Bye.' }], async (chat) => {
  const pass = await chat.ready();
  await chat.said(pass, 'Show the Mochi video');
  await chat.said(pass, 'Try again');
  assert.equal(last(await chat.said(pass, 'And now?')), 'It\'s on.');
  const [turn, ...more] = saidTo(chat);
  assert.equal(more.length, 0);
  const [before, now] = turn.split('\n\n[The message to answer now.]\n');
  assert.ok(before.startsWith('[Asked before, with no answer, and nothing was done.') && before.includes('Don\'t do it unless the message after it asks for it.]\n'), turn);
  assert.ok(/\nShow the Mochi video\n\n\[.*\]\nTry again$/.test(before), turn);
  assert.ok(/^\[.*\]\nAnd now\?$/.test(now), turn);
  await chat.said(pass, 'Thanks');
  assert.equal(saidTo(chat)[0], turn, 'what was sent stays as it was');
  assert.ok(!saidTo(chat)[1].includes('Mochi'));
}));

test('a question the AI won\'t answer isn\'t kept', async () => {
  for (const end of ['declined', 'cut']) {
    await withChat([{ end }, { words: 'Hi.' }], async (chat) => {
      const pass = await chat.ready();
      await chat.said(pass, 'Trouble');
      await chat.said(pass, 'Hello');
      assert.ok(!saidTo(chat)[0].includes('Trouble'));
    });
  }
});

test('trouble after a change says it may be done', async () => {
  const says = async (first, ending) => withChat([{ calls: [first] }, ...Array(10).fill('offline')], async (chat) => {
    const pass = await chat.ready();
    assert.equal(last(await chat.said(pass)), SAYS.offline + ending);
    // The next question starts afresh.
    assert.equal(last(await chat.said(pass)), SAYS.offline);
  });
  await says(PLAY, ' What you asked for may already be done, so look at the TV before asking again.');
  await says(['read_log', {}], '');
  await says(['play', { playlists: ['Easter'], until: 60 }], '');
});

test('an answer the AI declines to give is said so', () => withChat([{ calls: [PLAY], end: 'declined' }], async (chat) => {
  assert.equal(last(await chat.said(await chat.ready())), 'The AI wouldn\'t answer that one.');
  assert.equal(chat.picked(), null);
}));

test('the conversation goes on after trouble', async () => {
  const after = async (steps, says, sent) => withChat(steps, async (chat) => {
    const pass = await chat.ready();
    await chat.said(pass, 'Before');
    assert.equal(last(await chat.said(pass, 'Trouble')), says);
    const kept = chat.ai.sent[sent - 1].body.messages;
    assert.equal(last(await chat.said(pass, 'After')), 'Still here.');
    const { messages } = chat.ai.sent.at(-1).body;
    assert.deepEqual(messages.slice(0, 2), kept.slice(0, 2), 'what came before is unchanged');
    assert.ok(JSON.stringify(messages.at(-1)).includes('After') && !JSON.stringify(messages).includes('Trouble') === (sent === 2));
  });
  const first = { words: 'Hi.' };
  const still = { words: 'Still here.' };
  await after([first, { end: 'declined' }, still], 'The AI wouldn\'t answer that one.', 2);
  await after([first, { end: 'cut', words: 'And th' }, still], 'That answer was cut short. Try asking for less at once.', 2);
  await after([first, { calls: [SEE] }, ...Array(5).fill('offline'), still], SAYS.offline, 4);
  await after([first, ...Array(15).fill({ calls: [['read_log', {}]] }), still], TOO_MANY, 16);
});

const OVER = 'This conversation can\'t go on. Tap Start again.';

test('a conversation the provider won\'t take is started again', () => withChat([{ words: 'Hi.' }, { trouble: 'conversation' }], async (chat) => {
  const pass = await chat.ready();
  await chat.said(pass);
  const talk = await chat.said(pass);
  assert.deepEqual([last(talk), talk.full], [OVER, true]);
  refusal(await chat.ask(pass), 409, OVER);
  await chat.call('/api/chat/again', {}, pass);
  assert.deepEqual(words(await chat.said(pass, 'Hello')), ['Hello', 'Done.']);
  assert.equal(chat.ai.sent.at(-1).read.turns.length, 1);
}));

test('a long conversation takes no more questions', () => withChat([{ words: 'Hi.', used: { in: 60000, kept: 0, reused: 0, out: 1 } }], async (chat) => {
  const pass = await chat.ready({ limit: 50 });
  assert.equal((await chat.said(pass)).full, true);
  refusal(await chat.ask(pass), 409, OVER);
}));

test('a conversation ends before a request gets too long', () => {
  const names = Array.from({ length: 8 }, (_, i) => 'photos/0001' + i + '-p.jpg');
  return withChat([{ calls: [['see_uploads', { names }]], used: { in: 55000, kept: 0, reused: 0, out: 1 } }], async (chat) => {
    const talk = await chat.said(await chat.ready({ limit: 50 }));
    assert.deepEqual([last(talk), talk.full, chat.ai.sent.length], [OVER, true, 1]);
  }, { files: Object.fromEntries(names.map((n) => [n, 'x'])) });
});

test('a conversation has at most 40 questions', () => withChat([], async (chat) => {
  const pass = await chat.ready({ limit: 50 });
  for (let i = 0; i < 40; i++) await chat.said(pass);
  refusal(await chat.ask(pass), 409, OVER);
}));

test('Play on a list isn\'t one of the 40 questions', () => withChat((read) => (read.turns.length === 1 ? { calls: [PLAYLISTS] } : { words: 'Hi.' }), async (chat) => {
  const pass = await chat.ready({ limit: 50 });
  await chat.said(pass);
  await tapOn(chat, pass, 'Play the playlist Christmas');
  for (let i = 0; i < 39; i++) await chat.said(pass);
  refusal(await chat.ask(pass), 409, OVER);
}, SHAPED));

test('a failure on the box ends the conversation, not the chat', async () => {
  let part;
  await withChat((read) => {
    if (read.turns.length > 1 || fs.existsSync(part)) return { words: 'Hi.' };
    fs.mkdirSync(part); // the card can't be written from here on
    return { calls: [SEE] };
  }, async (chat) => {
    part = path.join(chat.box.root, 'chat-spent.json.part');
    const pass = await chat.ready();
    const talk = await chat.said(pass);
    assert.deepEqual([last(talk), talk.full], ['Something went wrong on the box. ' + OVER, true]);
    fs.rmdirSync(part);
    await chat.call('/api/chat/again', {}, pass);
    assert.equal((await chat.ask(pass)).status, 202);
  });
});

test('a tool that never ends doesn\'t hold up the chat', () => withChat([{ calls: [SEE] }, { words: 'I can\'t see it.' }], async (chat) => {
  const pass = await chat.ready();
  await chat.ask(pass);
  const limit = await until('the tool runs', () => chat.waits.find((w) => w.ms === 90000 && !w.stopped));
  limit.over();
  assert.equal(last(await chat.rest(pass)), 'I can\'t see it.');
  assert.deepEqual(chat.results(), [{ parts: ['The box took too long with this. It may still happen, so look before trying again.'], error: true }]);
  assert.equal(last(await chat.said(await chat.phone())), 'Done.');
}, { snapshot: () => new Promise(() => {}) }));

test('the TV keeps playing while the chat waits', () => withChat(['never'], async (chat) => {
  const pass = await chat.ready();
  await chat.ask(pass);
  await until('Anthropic is asked', () => chat.ai.sent.length);
  const r = await chat.call('/');
  assert.equal(r.status, 200);
  assert.ok(r.bytes.toString().includes('Put them on the TV'));
  assert.equal((await chat.talk(pass)).doing, 'Thinking…');
  chat.waits.find((w) => w.ms === REPLY && !w.stopped).over();
  assert.equal(last(await chat.rest(pass)), SAYS.offline);
  assert.equal(chat.ai.sent.length, 1);
}));

test('being told to wait costs nothing', async () => {
  for (const kind of ['busy', 'offline']) {
    await withChat(() => troubled(kind), async (chat) => {
      await chat.said(await chat.ready());
      assert.equal(chat.spentToday(), 0.5);
      if (kind === 'busy') assert.ok(chat.waits.some((w) => w.ms === 2000), 'it waits before the second try');
    }, { spent: 0.5 });
  }
});

test('a long wait isn\'t cut short', async () => {
  await withChat(() => ({ trouble: 'slow', after: 60 }), async (chat) => {
    assert.equal(last(await chat.said(await chat.ready())), SAYS.slow);
    assert.equal(chat.ai.sent.length, 1);
  });
  await withChat([{ trouble: 'slow', after: 20 }], async (chat) => {
    assert.equal(last(await chat.said(await chat.ready())), 'Done.');
    assert.ok(chat.waits.some((w) => w.ms === 20000));
  });
});

test('an answer with no words is said so', () => withChat([{ calls: [PLAY] }, {}, { words: 'Yes?' }], async (chat) => {
  const pass = await chat.ready();
  assert.equal(last(await chat.said(pass)), 'The AI didn\'t say anything back. Look at the TV, or ask again.');
  assert.ok(chat.picked());
  assert.equal(last(await chat.said(pass)), 'Yes?');
  assert.equal(chat.results().length, 1, 'the tool\'s result goes with the next question');
}));

test('the key isn\'t sent on to another address', async () => {
  await everyProvider([{ redirect: 'https://elsewhere.example/v1/messages' }], async (chat, pass, p) => {
    assert.equal(last(await chat.said(pass)), 'Something went wrong at ' + p.name + '. Try again in a minute.');
    assert.equal(chat.ai.sent.length, 1);
    assert.equal(chat.ai.sent[0].options.redirect, 'manual');
    assert.equal(chat.spentToday(), 0);
  });
});

// ---- One at a time ----

const BUSY = 'The box is busy with another request. Try again in a moment.';

test('a second request waits its turn', async () => {
  const gate = held();
  await withChat([gate.promise], async (chat) => {
    const first = await chat.ready();
    const second = await chat.phone();
    await chat.ask(first);
    for (const pass of [second, first]) refusal(await chat.ask(pass), 409, BUSY);
    gate.go({ words: 'Hi.' });
    await chat.rest(first);
    assert.equal(last(await chat.said(second)), 'Done.');
  });
  // Nor do two that come at the same moment both go, before either is sent.
  const second = held();
  await withChat([second.promise], async (chat) => {
    const pass = await chat.ready();
    const both = await Promise.all([chat.ask(pass), chat.ask(pass)]);
    assert.deepEqual(both.map((r) => r.status).sort(), [202, 409]);
    second.go({ words: 'Hi.' });
    await chat.rest(pass);
    assert.equal(chat.ai.sent.length, 1);
  });
});

test('a question waiting for Yes doesn\'t hold up other phones', async () => {
  const gate = held();
  await withChat([{ calls: [BEACH] }, gate.promise], async (chat) => {
    const first = await chat.ready();
    const second = await chat.phone();
    const { asking } = await chat.said(first);
    assert.equal((await chat.ask(second)).status, 202);
    refusal(await chat.call('/api/chat/answer', { id: asking.id, yes: true }, first), 409, BUSY);
    assert.ok(beach(chat));
    gate.go({ words: 'Hi.' });
    await chat.rest(second);
    await chat.answer(first, true);
    assert.ok(!beach(chat));
  });
});

test('phones don\'t see each other\'s conversations', () => withChat([], async (chat) => {
  await chat.said(await chat.ready(), 'A secret');
  assert.deepEqual((await chat.talk(await chat.phone())).messages, []);
}));

test('a phone that was locked finds its answer', () => withChat([{ words: 'Here.' }], async (chat) => {
  const pass = await chat.ready();
  await chat.ask(pass);
  await until('it is done', () => chat.lines.some((l) => l.startsWith('Chat: 1 answer')));
  assert.equal(last(await chat.talk(pass)), 'Here.');
  chat.clock.ms += 60 * 60000 + 1;
  assert.deepEqual((await chat.talk(pass)).messages, [], 'an hour later it is gone');
}));

test('a question that is empty or too long is refused', () => withChat([], async (chat) => {
  const pass = await chat.ready();
  for (const text of ['   ', '', undefined, 7]) refusal(await chat.call('/api/chat/ask', { text }, pass), 400, 'Type what you\'d like first.');
  refusal(await chat.ask(pass, 'a'.repeat(2001)), 400, 'That\'s too long. Ask in fewer words.');
  assert.equal(chat.ai.sent.length, 0);
  assert.equal(last(await chat.said(pass, 'a'.repeat(2000))), 'Done.');
}));

test('a request\'s cost is logged', () => withChat([
  { calls: [PLAY], used: { in: 1000, kept: 2000, reused: 0, out: 300 } }, { words: 'It is on.', used: { in: 250, kept: 0, reused: 0, out: 500 } },
], async (chat) => {
  const pass = await chat.ready();
  await chat.said(pass, 'Play Christmas for an hour');
  assert.ok(chat.lines.includes('Chat: 2 answers, about $0.03 ($0.03 today)'), chat.lines.join('\n'));
  for (const l of chat.lines) assert.ok(!l.includes('for an hour') && !l.includes('It is on'), l);
}));

// ---- More than one company ----

test('every provider does the same request the same way', async () => {
  const seen = [];
  const names = ['photos/00001-beach.jpg', 'photos/00002-cake.jpg'];
  await everyProvider([{ calls: [PLAY] }, { calls: [['see_uploads', { names }]] }, { words: 'Christmas is on.' }], async (chat, pass) => {
    const talk = await chat.said(pass, 'Play Christmas and show me the photos');
    assert.deepEqual(chat.picked().filters, ['Christmas']);
    assert.deepEqual(chat.results()[0].parts, [names[0] + ':', { picture: 'small 00001-beach.jpg', type: 'image/jpeg' }, names[1] + ':', { picture: 'small 00002-cake.jpg', type: 'image/jpeg' }]);
    assert.ok(chat.spentToday() > 0);
    seen.push(talk.messages.map((m) => [m.who, m.text, (m.pictures || []).length]));
  });
  assert.equal(seen.length, 2);
  assert.deepEqual(seen[0], [['you', 'Play Christmas and show me the photos', 0], ['box', '', 2], ['ai', 'Christmas is on.', 0]]);
  assert.deepEqual(seen[1], seen[0]);
});

test('every provider is sent the same context and prompt', async () => {
  const seen = [];
  await everyProvider([], async (chat, pass) => {
    await chat.said(pass, 'What\'s on the TV?');
    const { model, ...rest } = chat.ai.sent[0].read;
    seen.push(rest);
  });
  assert.ok(seen[0].instructions.length > 500 && seen[0].tools.length >= 23);
  assert.match(seen[0].turns[0].said, /^\[Monday, December 21, 2026.*\]\nWhat's on the TV\?$/);
  assert.deepEqual(seen[1], seen[0]);
});

test('every provider counts no token twice', async () => {
  const used = { in: 1000, kept: 6000, reused: 10000, out: 500 };
  await everyProvider([{ words: 'Hi.', used }], async (chat, pass, p) => {
    await chat.said(pass);
    assert.equal(chat.spentToday().toFixed(9), port.costOf(p.models[0].prices, used).toFixed(9), p.name);
  });
});

test('the chat itself knows no provider', () => {
  for (const f of ['chat.js', 'chat-port.js']) {
    // The Port's comment names the adapters' files, which is where to look.
    const text = fs.readFileSync(path.join(__dirname, '..', f), 'utf8').replace(/chat-[a-z]+\.js/g, '');
    for (const p of PROVIDERS) {
      for (const word of [p.id, new URL(ADDRESS[p.id]).host, ...p.models.map((m) => m.name), ...p.models.map((m) => m.id)]) {
        assert.ok(!text.toLowerCase().includes(word.toLowerCase()), f + ' has ' + word);
      }
    }
  }
  assert.deepEqual(PROVIDERS.map((p) => p.id), Object.keys(ADDRESS), 'this list has each');
});

test('every provider\'s trouble is said in the same words', async () => {
  const steps = {
    key: { trouble: 'key' }, credit: { trouble: 'credit' }, 'own limit': { trouble: 'own limit' }, slow: { trouble: 'slow' }, busy: { trouble: 'busy' }, declined: { end: 'declined' }, cut: { end: 'cut', words: 'And th' },
  };
  for (const [kind, step] of Object.entries(steps)) {
    const seen = [];
    await everyProvider([step, step], async (chat, pass, p) => { seen.push(last(await chat.said(pass)).replace(p.name, 'IT')); });
    assert.equal(seen[1], seen[0], kind);
    if (SAYS[kind]) assert.equal(seen[0], SAYS[kind].replace('Anthropic', 'IT'));
  }
});

test('every provider waits for the same tap', () => everyProvider([{ calls: [BEACH, SEE] }, { words: 'Kept.' }], async (chat, pass) => {
  assert.equal((await chat.said(pass)).asking.words, BEACH_ASK);
  assert.equal(last(await chat.answer(pass, false)), 'Kept.');
  assert.ok(beach(chat));
  const got = chat.results();
  assert.deepEqual(got.map((r) => r.error), [true, false]);
  assert.equal(got[1].parts[1].picture, 'the TV');
}));

test('a tool asked for with words the box can\'t read isn\'t run', async () => {
  for (const odd of ['not an object', '["a"]']) {
    await everyProvider([{ calls: [['back_to_schedule', odd], SEE] }, { words: 'Hm.' }], async (chat, pass) => {
      assert.equal(last(await chat.said(pass)), 'Hm.');
      assert.ok(!chat.lines.some((l) => l.includes('back_to_schedule')), chat.lines.join('\n'));
      const got = chat.results();
      assert.deepEqual(got.map((r) => r.error), [true, false]);
      assert.match(got[0].parts[0], /can't be read/);
      assert.equal(got[1].parts[1].picture, 'the TV');
    });
  }
});

test('an answer cut short does nothing', () => everyProvider([{ calls: [PLAY], end: 'cut' }], async (chat, pass) => {
  assert.equal(last(await chat.said(pass)), 'That answer was cut short. Try asking for less at once.');
  assert.equal(chat.picked(), null);
}));

test('what an adapter gives is checked', () => {
  const fine = { calls: [], words: ' Hi. ', end: 'done', raw: [], used: { in: 1, kept: 0, reused: 0, out: 1 } };
  assert.deepEqual(port.readBack(fine), Object.assign({}, fine, { words: 'Hi.' }));
  const call = { id: 'a', name: 'play', args: {} };
  for (const odd of [null, 'x', {}, { words: 3 }, { end: 'maybe' }, { raw: undefined }, { end: 'tools' }, { calls: [call] }, { calls: [{ id: 1 }], end: 'tools' }, { calls: [Object.assign({}, call, { args: [] })], end: 'tools' }]) {
    assert.equal(port.readBack(odd && typeof odd === 'object' && Object.keys(odd).length ? Object.assign({}, fine, odd) : odd).trouble, 'other', JSON.stringify(odd));
  }
  for (const used of [undefined, {}, { in: 1, kept: 0, reused: 0 }, { in: -1, kept: 0, reused: 0, out: 1 }, { in: NaN, kept: 0, reused: 0, out: 1 }]) assert.equal(port.readBack(Object.assign({}, fine, { used })).used, undefined);
  assert.deepEqual(port.readBack({ trouble: 'declined', again: 'yes', after: -1 }), { trouble: 'other', again: false, after: undefined, status: undefined, used: undefined });
});

test('an adapter that fails is trouble, and its words aren\'t logged', async () => {
  const broken = Object.assign({}, ANTHROPIC, { check: async () => ({ ok: true }), ask: async () => { throw new Error('SECRET'); } });
  await withChat([], async (chat) => {
    assert.equal(last(await chat.said(await chat.ready())), SAYS.broken);
    assert.ok(!chat.lines.join().includes('SECRET') && chat.lines.join().includes('adapter failed'));
  }, { chat: { adapters: [broken] } });
});

// ---- Forms ----

const text = (id, words) => ({ id, component: 'Text', text: words });
const button = (id, words, more = {}) => [{ id, component: 'Button', child: id + '_words', event: { name: id }, ...more }, text(id + '_words', words)];
// What an AI gives show_form: `parts` in a column, a button Save, and `data`.
const formOf = (parts, data = {}, buttons = button('save', 'Save')) => ['show_form', {
  components: [{ id: 'root', component: 'Column', children: [...parts, ...buttons].filter((p) => !p.id.endsWith('_words')).map((p) => p.id) }, ...parts, ...buttons], data,
}];
const NAME = { id: 'name', component: 'TextField', label: 'Coffee', path: '/regular/name', checks: [{ call: 'required', message: 'Give the coffee\'s name.' }] };
const GRIND = { id: 'grind', component: 'TextField', variant: 'number', label: 'Grind', path: '/regular/grind', checks: [{ call: 'numeric', min: 0, max: 50 }] };
const BAG = { id: 'bag', component: 'PhotoPicker', label: 'The bag', path: '/regular/photo' };
const COFFEE = formOf([NAME, GRIND, BAG], { regular: { name: 'Milano', grind: 11 } });
const BEANS = { regular: { name: 'Milano', grind: 11, photo: '' } };
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.from('a bag of coffee')]);

// The open form: { id, components, message(button, values by part) }.
async function formNow(chat, pass) {
  const { form } = await chat.talk(pass);
  assert.ok(form, 'a form is open');
  const { surfaceId: id, components, dataModel } = form.createSurface;
  const now = Object.fromEntries(components.filter((c) => c.value).map((c) => [c.id, forms.at(dataModel, c.value['@path'])]));
  return { id, components, message: (name, values = {}) => forms.tapped(id, components, name, Object.assign({}, now, values), new Date()) };
}
const sendForm = (chat, pass, form, name, values) => chat.call('/api/chat/form', { id: form.id, message: form.message(name, values) }, pass);
async function fillIn(chat, pass, name, values) {
  const r = await sendForm(chat, pass, await formNow(chat, pass), name, values);
  assert.equal(r.status, 202, JSON.stringify(r.json));
  return chat.rest(pass);
}
// Sends a photo for a field: { status, json }. `hold(req)` gets the request before it ends.
function sendPhoto(chat, pass, id, part, bytes = JPEG, hold) {
  return new Promise((resolve, reject) => {
    const req = http.request(chat.box.site + '/api/chat/photo?form=' + id + '&part=' + part, {
      method: 'POST', headers: Object.assign({ 'Content-Type': 'image/jpeg', 'Content-Length': bytes.length }, pass ? { 'X-Chat-Pass': pass } : {}),
    }, (res) => { let body = ''; res.on('data', (d) => { body += d; }); res.on('end', () => resolve({ status: res.statusCode, json: JSON.parse(body) })); });
    req.on('error', reject);
    if (hold) { req.write(bytes.subarray(0, 4)); hold(() => req.end(bytes.subarray(4))); } else req.end(bytes);
  });
}
const mcpUse = async (chat, name, args) => (await chat.call('/mcp', { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } })).json.result;
const madeFrom = []; // the files pictures were made from
const pagePicture = async (file) => { madeFrom.push(file); return Buffer.from('made afresh from ' + fs.readFileSync(file).subarray(3)); };

test('a form is shown in the chat', () => withChat([{
  calls: [formOf([{ id: 'top', component: 'TextField', label: 'Name, top line', path: '/top' }, { id: 'photo', component: 'PhotoPicker', label: 'Picture', path: '/picture' }], { top: 'MOCHI' })],
}], async (chat) => {
  const pass = await chat.ready();
  const { form, asking } = await chat.said(pass, 'Change the cafe\'s name');
  assert.equal(form.version, '1.0');
  const { surfaceId, catalogId, components, dataModel } = form.createSurface;
  assert.ok(surfaceId && catalogId === forms.CATALOG && asking === null);
  assert.deepEqual(components.map((c) => c.component), ['Column', 'TextField', 'PhotoPicker', 'Button', 'Text']);
  assert.deepEqual(dataModel, { top: 'MOCHI', picture: '' });
  assert.equal(chat.ai.sent.length, 1);
  await fillIn(chat, pass, 'save', { top: 'HARBOR' });
  assert.equal(chat.ai.sent.length, 2);
}));

test('a form the box can\'t show goes back to the AI', async () => {
  const wrong = [
    [formOf([{ id: 'film', component: 'Video', url: 'a' }]), /film.*Video/], [formOf([{ ...NAME, variant: 'obscured' }]), /name.*variant/],
    [formOf([NAME, NAME]), /two parts called name/], [formOf([{ id: 'box', component: 'Card', child: 'gone' }]), /gone/], [formOf([{ id: 'box', component: 'Card', child: 'box' }]), /box/],
    [formOf([NAME], {}, []), /Button/], [formOf([{ id: 'size', component: 'Slider', label: 'Size', path: '/size', max: 9 }]), /size.*number to start/],
    [formOf([{ id: 'pic', component: 'Image', url: 'https://example.com/a.jpg' }]), /pic.*this box hosts/], [formOf(Array.from({ length: 60 }, (x, i) => text('t' + i, 'x'))), /at most 60/],
  ];
  await withChat([...wrong.map(([call]) => ({ calls: [call] })), { words: 'Sorry.' }], async (chat) => {
    const talk = await chat.said(await chat.ready());
    assert.equal(talk.form, null);
    assert.equal(last(talk), 'Sorry.');
    wrong.forEach(([, says], i) => {
      const [{ parts, error }] = chat.results(i + 1);
      assert.ok(error);
      assert.match(parts[0], says);
    });
    assert.ok(!chat.lines.join().includes('a form was shown'));
  });
});

test('a form\'s words are never HTML', () => {
  const odd = '<img src=x onerror=alert(1)>';
  return withChat([{ calls: [formOf([{ ...NAME, label: odd }, text('says', odd)], { regular: { name: odd } }, button('save', odd))] }], async (chat) => {
    const { pass, page } = await pageOf(chat);
    await chat.said(pass);
    page.wake();
    await until('the form shows', () => !page.$('form').hidden);
    assert.equal(page.field(odd).input.value, odd);
    assert.ok(page.drawn().some((e) => e.tag === 'p' && e.textContent === odd) && page.drawn().some((e) => e.tag === 'button' && e.textContent === odd));
    assert.ok(page.drawn().every((e) => !['img', 'script', 'canvas'].includes(e.tag) && e.innerHTML === undefined));
    assert.match((await chat.call('/chat')).bytes.toString(), /id="form"[\s\S]*Don't put a password, a key or a PIN in here[\s\S]*id="text"/);
  });
});

test('a form shows the picture a page has now', () => withChat([{ calls: [formOf([{ id: 'pic', component: 'Image', url: 'mochi-cafe/photos/decaf-1.jpg' }, { id: 'none', component: 'Image', url: 'mochi-cafe/photos/gone.jpg' }])] }], async (chat) => {
  await chat.box.page('mochi-cafe', { 'photos/decaf-1.jpg': 'the decaf' });
  const pass = await chat.ready();
  assert.equal((await chat.call('/api/chat/form/picture/0', undefined, pass)).status, 404, 'no form is open');
  await chat.said(pass);
  const r = await chat.call('/api/chat/form/picture/0', undefined, pass);
  assert.deepEqual([r.status, r.headers['content-type'], r.bytes.toString()], [200, 'image/jpeg', 'the decaf']);
  for (const n of [1, 2]) assert.equal((await chat.call('/api/chat/form/picture/' + n, undefined, pass)).status, 404);
  assert.equal((await chat.call('/api/chat/form/picture/0')).status, 403);
}));

const CHANGE = ['change_page_data', { name: 'cafe', file: 'beans.json', changes: [{ at: ['regular', 'name'], was: 'Milano', now: 'Hologram' }, { at: ['regular', 'grind'], was: 11, now: 11.5 }] }];
const beansOf = (chat) => JSON.parse(chat.box.file('cafe/beans.json')).regular;
const withCafe = (chat) => chat.box.page('cafe', { 'beans.json': JSON.stringify(BEANS) });

test('a filled-in form goes to the AI', () => withChat([{ calls: [COFFEE] }, { calls: [CHANGE] }, { words: 'Changed.' }], async (chat) => {
  await withCafe(chat);
  const { pass, page } = await pageOf(chat);
  await chat.said(pass);
  page.wake();
  await until('the form shows', () => !page.$('form').hidden);
  assert.equal(page.field('Coffee').input.value, 'Milano');
  page.field('Coffee').type('Hologram');
  page.field('Grind').type('11.5');
  await page.press('Save');
  const talk = await chat.rest(pass);
  const [{ parts, error }] = chat.results(1);
  assert.ok(!error);
  assert.ok(parts[0].includes(JSON.stringify({ button: 'save', values: { 'regular.name': 'Hologram', 'regular.grind': 11.5, 'regular.photo': '' } })), parts[0]);
  assert.deepEqual([beansOf(chat).name, beansOf(chat).grind], ['Hologram', 11.5]);
  assert.deepEqual(talk.messages.slice(1).map((m) => [m.who, m.text]), [['you', 'Save\nCoffee: Hologram\nGrind: 11.5\nThe bag: no new photo'], ['ai', 'Changed.']]);
  page.wake();
  await until('the form goes', () => page.$('form').hidden);
}));

test('a form with something missing isn\'t sent', () => withChat([{ calls: [COFFEE] }], async (chat) => {
  const { pass, page } = await pageOf(chat);
  await chat.said(pass);
  page.wake();
  await until('the form shows', () => !page.$('form').hidden);
  page.field('Coffee').type(' ');
  page.field('Grind').type('80');
  await page.press('Save');
  assert.deepEqual([page.field('Coffee').wrong, page.field('Grind').wrong], ['Give the coffee\'s name.', 'Give a number from 0 to 50.']);
  assert.ok((await chat.talk(pass)).form && chat.ai.sent.length === 1);
  page.field('Grind').type('fine');
  assert.equal(page.field('Grind').wrong, '');
  await page.press('Save');
  assert.equal(page.field('Grind').wrong, 'Type a number.');
  assert.equal(chat.ai.sent.length, 1);
}));

test('a form sent twice counts once', () => withChat([{ calls: [COFFEE] }], async (chat) => {
  const pass = await chat.ready();
  await chat.said(pass);
  const form = await formNow(chat, pass);
  const both = await Promise.all([1, 2].map(() => sendForm(chat, pass, form, 'save')));
  assert.deepEqual(both.map((r) => r.status).sort(), [202, 409]);
  refusal(both.find((r) => r.status === 409), 409, 'That form was already sent.');
  await chat.rest(pass);
  assert.equal(chat.ai.sent.length, 2);
  refusal(await sendForm(chat, pass, form, 'save'), 409, 'That form was already sent.');
}));

test('an answer that doesn\'t fit the form is refused', () => withChat([{ calls: [COFFEE] }], async (chat) => {
  const pass = await chat.ready();
  await chat.said(pass);
  const form = await formNow(chat, pass);
  const good = form.message('save');
  const odd = (action) => ({ version: '1.0', action: Object.assign({}, good.action, action) });
  for (const message of [
    odd({ sourceComponentId: 'gone' }), odd({ context: Object.assign({ extra: 1 }, good.action.context) }), form.message('save', { name: 'x'.repeat(501) }),
    form.message('save', { bag: 'chat-0123456789abcdef0123456789abcdef' }), null, 'x',
  ]) {
    const r = await chat.call('/api/chat/form', { id: form.id, message }, pass);
    assert.equal(r.status, 400, JSON.stringify(message));
    assert.ok(r.json.error);
  }
  assert.equal((await chat.call('/api/chat/form', { id: form.id, message: good })).status, 403, 'nor without a pass');
  assert.equal((await formNow(chat, pass)).id, form.id);
  assert.equal(chat.ai.sent.length, 1);
}));

test('a number field gives a number', () => withChat([{ calls: [formOf([GRIND, { ...GRIND, id: 'other', label: 'Decaf grind', path: '/decaf/grind' }], { regular: { grind: 11 } })] }], async (chat) => {
  const { pass, page } = await pageOf(chat);
  await chat.said(pass);
  page.wake();
  await until('the form shows', () => !page.$('form').hidden);
  assert.deepEqual([page.field('Grind').input.value, page.field('Decaf grind').input.value], ['11', '']);
  page.field('Grind').type('11.5');
  await page.press('Save');
  await chat.rest(pass);
  assert.ok(chat.results(1)[0].parts[0].includes('{"regular.grind":11.5,"decaf.grind":""}'), chat.results(1)[0].parts[0]);
}));

const STARTS = { id: 'starts', component: 'DateTimeInput', label: 'Starts', path: '/starts' };
const STOPS = { id: 'stops', component: 'DateTimeInput', label: 'Stops', path: '/stops' };
const FIRST_DAY = { id: 'first', component: 'DayPicker', label: 'First day', path: '/first' };
async function formPage(chat) {
  const { pass, page } = await pageOf(chat);
  await chat.said(pass);
  page.wake();
  await until('the form shows', () => !page.$('form').hidden);
  return { pass, page };
}
// A day's two menus, and picking in one.
const menus = (page, label) => page.field(label).input.children;
const choose = (menu, value) => { assert.ok(menu.children.some((o) => o.value === value), value + ' is offered'); menu.value = value; menu.onchange(); };

test('a time is picked on the phone\'s clock', () => withChat([{ calls: [formOf([STOPS], { stops: '21:00' })] }, { words: 'Saved.' }], async (chat) => {
  const { pass, page } = await formPage(chat);
  const { input, type } = page.field('Stops');
  assert.deepEqual([input.type, input.value], ['time', '21:00']);
  type('22:00');
  await page.press('Save');
  const talk = await chat.rest(pass);
  assert.ok(chat.results(1)[0].parts[0].includes('{"stops":"22:00"}'), chat.results(1)[0].parts[0]);
  assert.ok(talk.messages.some((m) => m.who === 'you' && m.text === 'Save\nStops: 10:00 PM'));
}));

test('a time a playlist has as 9:00 is taken', () => withChat([{ calls: [formOf([STARTS], { starts: '9:00' })] }], async (chat) => {
  assert.equal((await formPage(chat)).page.field('Starts').input.value, '09:00');
}));

test('a time can be left empty', () => withChat([{ calls: [formOf([STARTS, STOPS])] }], async (chat) => {
  const { pass, page } = await formPage(chat);
  await page.press('Save');
  await chat.rest(pass);
  assert.ok(chat.results(1)[0].parts[0].includes('{"starts":"","stops":""}'));
}));

test('a time that is half typed isn\'t sent', () => withChat([{ calls: [formOf([STARTS])] }], async (chat) => {
  const { pass, page } = await formPage(chat);
  const { input } = page.field('Starts');
  input.validity = { badInput: true }; // as a browser says it, with an empty value
  await page.press('Save');
  assert.equal(page.field('Starts').wrong, 'Pick the whole time.');
  assert.ok((await chat.talk(pass)).form && chat.ai.sent.length === 1);
}));

test('a day is picked by month and day', () => withChat([{ calls: [formOf([FIRST_DAY], { first: '12-01' })] }], async (chat) => {
  const { pass, page } = await formPage(chat);
  const [month, day] = menus(page, 'First day');
  assert.deepEqual([month.value, day.value, month.children.length], ['12', '01', 13]);
  choose(month, '11');
  assert.equal(day.value, '01', 'the day stays when the month has it');
  choose(day, '15');
  await page.press('Save');
  const talk = await chat.rest(pass);
  assert.ok(chat.results(1)[0].parts[0].includes('{"first":"11-15"}'), chat.results(1)[0].parts[0]);
  assert.ok(talk.messages.some((m) => m.text === 'Save\nFirst day: November 15'));
}));

test('a month offers only its own days', () => withChat([{ calls: [formOf([FIRST_DAY], { first: '01-31' })] }], async (chat) => {
  const { pass, page } = await formPage(chat);
  const [month, day] = menus(page, 'First day');
  choose(month, '02');
  assert.deepEqual(day.children.slice(1).map((o) => o.textContent), Array.from({ length: 28 }, (x, i) => String(i + 1)));
  assert.equal(day.value, '');
  await page.press('Save');
  assert.equal(page.field('First day').wrong, 'Pick the day too.');
  assert.equal(chat.ai.sent.length, 1);
  const again = openPage((await chat.call('/chat')).bytes.toString(), chat.box, { storage: page.storage, session: page.session });
  await until('the form shows again', () => !again.$('form').hidden);
  assert.deepEqual(menus(again, 'First day').map((e) => e.value), ['02', '']);
  choose(menus(again, 'First day')[1], '28');
  await again.press('Save');
  await chat.rest(pass);
  assert.ok(chat.results(1)[0].parts[0].includes('"02-28"'));
}));

test('a month taken back leaves the day empty', () => withChat([{ calls: [formOf([FIRST_DAY], { first: '12-01' })] }], async (chat) => {
  const { pass, page } = await formPage(chat);
  const [month, day] = menus(page, 'First day');
  choose(month, '');
  assert.deepEqual([day.value, day.children.length], ['', 1]);
  await page.press('Save');
  await chat.rest(pass);
  assert.ok(chat.results(1)[0].parts[0].includes('{"first":""}'));
}));

test('a day or a time the box can\'t use is refused', () => withChat([{ calls: [formOf([STARTS, FIRST_DAY])] }], async (chat) => {
  const pass = await chat.ready();
  await chat.said(pass);
  const form = await formNow(chat, pass);
  for (const values of [{ first: '04-31' }, { first: '02-29' }, { starts: '25:00' }, { starts: '5 PM' }]) {
    const r = await sendForm(chat, pass, form, 'save', values);
    assert.equal(r.status, 400, JSON.stringify(values));
  }
  assert.equal((await formNow(chat, pass)).id, form.id);
  assert.equal(chat.ai.sent.length, 1);
}));

test('a form that starts on a wrong day or time goes back to the AI', () => withChat([{ calls: [formOf([STARTS], { starts: '5 PM' })] }, { calls: [formOf([FIRST_DAY], { first: '11-4thu' })] }, { words: 'Sorry.' }], async (chat) => {
  const talk = await chat.said(await chat.ready());
  assert.deepEqual([talk.form, last(talk)], [null, 'Sorry.']);
  assert.match(chat.results(1)[0].parts[0], /starts.*HH:MM.*Nothing was shown/);
  assert.match(chat.results(2)[0].parts[0], /first.*MM-DD.*TextField.*11-4thu.*Nothing was shown/);
}));

test('the page asks before playing all the time turns another off', async () => {
  const ALL = [{ from: '01-01', to: '12-31' }];
  const always = (name, more) => Object.assign({ name, items: FAMILY.items, schedule: ALL }, more);
  const files = { 'filters.json': JSON.stringify({ filters: [always('Cafe'), FAMILY, always('Snow', { off: true })] }) };
  const asked = async (tool, args) => {
    let words;
    let after;
    await withChat((read) => {
      const got = read.turns.at(-1).results[0];
      if (!got) return { calls: [['get_playlists', {}]] };
      return read.turns.length > 3 ? { words: 'Done.' } : { calls: [[tool, args(JSON.parse(got.parts[0]).version)]] };
    }, async (chat) => {
      const pass = await chat.ready();
      const { asking } = await chat.said(pass);
      const onNow = () => JSON.parse(chat.text('filters.json')).filters.filter((f) => !f.off && !f.github).map((f) => f.name);
      if (asking) {
        assert.deepEqual(onNow(), ['Cafe', 'Family'], 'nothing is turned off before Yes');
        await chat.answer(pass, true);
      }
      words = asking && asking.words;
      after = onNow();
    }, { files });
    return [words, after];
  };
  const saves = (playlist) => ['save_playlist', (version) => ({ playlist, version })];
  assert.deepEqual(await asked(...saves(Object.assign({}, FAMILY, { schedule: ALL }))),
    ['Change when the playlist Family plays? Turn off Cafe too? Only one playlist can play all the time.', ['Family']]);
  assert.deepEqual(await asked(...saves(always('New'))), ['Turn off Cafe? Only one playlist can play all the time, and New will.', ['New', 'Family']]);
  assert.deepEqual(await asked('switch_playlist', () => ({ name: 'Snow', on: true })), ['Turn off Cafe? Only one playlist can play all the time, and Snow will.', ['Family', 'Snow']]);
  // Nothing goes off, so nothing is asked.
  assert.deepEqual(await asked(...saves(always('New', { off: true }))), [null, ['Cafe', 'Family']]);
  assert.deepEqual(await asked('switch_playlist', () => ({ name: 'Family', on: true })), [null, ['Cafe', 'Family']]);
  assert.deepEqual(await asked('switch_playlist', () => ({ name: 'Snow', on: false })), [null, ['Cafe', 'Family']]);
});

test('the AI is told to offer All the time', () => withChat([], async (chat) => {
  await chat.said(await chat.ready());
  const { instructions } = chat.ai.sent[0].read;
  assert.match(instructions, /To make or edit a playlist, .*When it plays, a ChoicePicker with one answer: All the time, On the days and times below, or Only when picked by hand\. Start it on what is so now\./);
  assert.match(instructions, /All the time is saved as one entry from 01-01 to 12-31 with no weekdays and no times, and Only when picked by hand as an empty schedule, whatever the parts below hold\./);
  assert.match(instructions, /Only one playlist plays all the time: the box turns off any other that does\. It also hides those below it/);
  assert.match(instructions, /A playlist that is off stays off when it is saved: ask if they want it on, then use switch_playlist\./);
}));

test('the AI is told to use the pickers', () => withChat([], async (chat) => {
  await chat.said(await chat.ready());
  const { tools, instructions } = chat.ai.sent[0].read;
  assert.match(instructions, /time of day with a DateTimeInput and a day of the year with a DayPicker/);
  assert.match(instructions, /11-4thu, with a TextField/);
  assert.match(instructions, /To make or edit a playlist, ask in the form for all it has, filled in: its name, a MediaPicker for that playlist .*the first and last day, the weekdays, and when it starts and stops/);
  assert.match(tools.at(-2).description, /DateTimeInput \{ label, path, checks \}.*HH:MM.*DayPicker \{ label, path, checks \}.*MM-DD/);
}));

test('a form isn\'t a Yes', () => withChat([{ calls: [formOf([text('sure', 'Really?')], {}, button('del', 'Delete it'))] }, { calls: [['remove_page', { name: 'menu' }]] }], async (chat) => {
  await chat.box.page('menu', { 'index.html': 'Soups' });
  const pass = await chat.ready();
  await chat.said(pass);
  const form = await formNow(chat, pass);
  // Nor can one be answered as the other.
  refusal(await chat.call('/api/chat/answer', { id: form.id, yes: true }, pass), 409, 'That was already answered.');
  const { asking } = await fillIn(chat, pass, 'del');
  assert.equal(asking.words, 'Take the page menu off the box? It can be put back for 30 days.');
  assert.ok(chat.box.file('menu/index.html'));
  refusal(await chat.call('/api/chat/form', { id: asking.id, message: form.message('del') }, pass), 409, 'That form is closed. Ask for it again.');
}));

test('Not now closes a form', () => withChat([{ calls: [COFFEE] }, { words: 'All right.' }], async (chat) => {
  const { pass, page } = await pageOf(chat);
  await chat.said(pass);
  page.wake();
  await until('the form shows', () => !page.$('form').hidden);
  await page.tap('notnow');
  await until('the form goes', () => page.$('form').hidden);
  assert.equal((await chat.talk(pass)).form, null);
  assert.equal(chat.ai.sent.length, 1);
  await chat.said(pass, 'Never mind');
  assert.deepEqual(chat.results(1), [{ parts: ['The person closed the form. Nothing was done.'], error: true }]);
}));

test('asking something else closes a form, but only once it is taken', () => withChat([{ calls: [COFFEE] }], async (chat) => {
  const pass = await chat.ready();
  await chat.said(pass);
  refusal(await chat.ask(pass, 'x'.repeat(2001)), 400, 'That\'s too long. Ask in fewer words.');
  await formNow(chat, pass);
  assert.equal((await chat.said(pass, 'What is on?')).form, null);
  assert.deepEqual(chat.results(1).map((r) => r.parts[0]), ['The person closed the form. Nothing was done.']);
}));

test('nothing after a form is done before it is filled in', () => withChat([{ calls: [SEE, COFFEE, CHANGE] }], async (chat) => {
  await withCafe(chat);
  const pass = await chat.ready();
  await chat.said(pass);
  await fillIn(chat, pass, 'save');
  const [saw, filled, after] = chat.results(1);
  assert.ok(!saw.error && filled.parts[0].startsWith('The person tapped Save.'));
  assert.deepEqual(after, { parts: ['Not done: the form comes first. Ask again once it is filled in.'], error: true });
  assert.equal(beansOf(chat).name, 'Milano');
}));

test('a form that is no longer open says so', () => withChat([{ calls: [COFFEE] }], async (chat) => {
  const pass = await chat.ready();
  await chat.said(pass);
  const form = await formNow(chat, pass);
  chat.clock.ms += 59 * 60000;
  assert.equal((await formNow(chat, pass)).id, form.id, 'it waits as long as its conversation');
  chat.clock.ms += 2 * 60000;
  refusal(await sendForm(chat, pass, form, 'save'), 409, 'That form is closed. Ask for it again.');
  assert.equal(chat.ai.sent.length, 1);
}));

test('a form opens at its top', () => withChat([{ calls: [COFFEE] }], async (chat) => {
  const { pass, page } = await pageOf(chat);
  await chat.said(pass);
  page.wake();
  await until('the form shows', () => !page.$('form').hidden);
  assert.equal(page.went.at(-1), page.$('form'));
  const n = page.went.length;
  page.$('spent').textContent = '';
  page.wake();
  await until('it was read again', () => page.$('spent').textContent);
  assert.equal(page.went.length, n);
}));

test('a form keeps what was typed', () => withChat([{ calls: [COFFEE] }], async (chat) => {
  const { pass, page } = await pageOf(chat);
  await chat.said(pass);
  page.wake();
  await until('the form shows', () => !page.$('form').hidden);
  page.field('Coffee').type('Hologram');
  await page.field('The bag').pick({ wide: 4000, high: 3000 });
  assert.equal(page.field('The bag').wrong, '');
  const again = openPage((await chat.call('/chat')).bytes.toString(), chat.box, { storage: page.storage, session: page.session });
  await until('the form shows again', () => !again.$('form').hidden);
  assert.equal(again.field('Coffee').input.value, 'Hologram');
  assert.ok(again.drawn().some((e) => /photo you picked is on the box/.test(e.textContent)));
  await again.press('Save');
  await chat.rest(pass);
  assert.match(chat.results(1)[0].parts[0], /"regular\.name":"Hologram".*"regular\.photo":"chat-[0-9a-f]{32}"/);
  assert.ok(![...page.session.values()].join().includes('Hologram'), 'and forgets it once it is sent');
}));

test('a form isn\'t lost at the daily limit', () => withChat([{ calls: [COFFEE], used: { in: 1000, kept: 0, reused: 0, out: 15000 } }], async (chat) => {
  const { pass, page } = await pageOf(chat);
  await chat.said(pass);
  page.wake();
  await until('the form shows', () => !page.$('form').hidden);
  page.field('Coffee').type('Hologram');
  await page.press('Save');
  assert.equal(page.$('formsaid').textContent, 'Not enough is left of today\'s $2.00. It starts again at midnight.');
  assert.ok(!page.$('form').hidden);
  assert.equal(page.field('Coffee').input.value, 'Hologram');
  assert.equal(chat.ai.sent.length, 1);
  chat.clock.day = new Date(2026, 11, 22, 9, 0);
  await page.press('Save');
  await chat.rest(pass);
  assert.equal(chat.ai.sent.length, 2);
}, { spent: 1.6 }));

test('the AI is given a photo\'s name and not the photo', () => {
  let name;
  return withChat((read, one) => {
    if (read.turns.length === 1) return { calls: [COFFEE] };
    if (read.turns.length === 3) [name] = /chat-[0-9a-f]{32}/.exec(JSON.stringify(one.body.messages.at(-1))) || [];
    return read.turns.length === 3 ? { calls: [['put_picture', { name: 'cafe', file: 'photos/regular-1.jpg', picture: name }]] } : { words: 'Done.' };
  }, async (chat) => {
    await withCafe(chat);
    const pass = await chat.ready();
    await chat.said(pass);
    const { id } = await formNow(chat, pass);
    const sent = await sendPhoto(chat, pass, id, 'bag');
    assert.equal(sent.status, 200, JSON.stringify(sent.json));
    await fillIn(chat, pass, 'save', { bag: sent.json.name });
    assert.equal(name, sent.json.name);
    const all = JSON.stringify(chat.ai.sent.map((s) => s.body));
    assert.ok(!all.includes(JPEG.toString('base64').slice(8, 20)) && !all.includes('a bag of coffee'));
    assert.equal(chat.box.file('cafe/photos/regular-1.jpg').toString(), 'made afresh from a bag of coffee');
    assert.ok(madeFrom.length && !madeFrom.some((f) => fs.existsSync(path.dirname(f))), 'nothing is left behind');
  }, { pagePicture });
});

const EIGHT = formOf(Array.from({ length: 9 }, (x, i) => ({ id: 'p' + i, component: 'PhotoPicker', label: 'Photo ' + i, path: '/p' + i })));
const wrongPhoto = async (chat, name) => {
  const r = await mcpUse(chat, 'put_picture', { name: 'cafe', file: 'photos/x.jpg', picture: name });
  assert.ok(r.isError);
  assert.match(r.content[0].text, /No photo called/);
};

const TWO_PHOTOS = formOf(['Regular', 'Decaf'].map((label) => ({ id: label, component: 'PhotoPicker', label, path: '/' + label })));
test('photos picked while one is being sent all go', () => withChat([{ calls: [TWO_PHOTOS] }, { words: 'Done.' }], async (chat) => {
  const { pass, page } = await pageOf(chat);
  await chat.said(pass);
  page.wake();
  await until('the form shows', () => !page.$('form').hidden);
  const picked = ['Regular', 'Decaf'].map((label) => page.field(label).pick());
  await page.press('Save');
  assert.equal(chat.ai.sent.length, 1, 'not before the photos are there');
  await Promise.all(picked);
  assert.deepEqual(['Regular', 'Decaf'].map((label) => page.field(label).wrong), ['', '']);
  await page.press('Save');
  await chat.rest(pass);
  assert.match(JSON.stringify(chat.ai.sent.at(-1).read.turns.at(-1)), /Regular[^}]*chat-[0-9a-f]{32}[^}]*Decaf[^}]*chat-[0-9a-f]{32}/);
}));

test('a photo the box can\'t take is refused', () => withChat([{ calls: [EIGHT] }], async (chat) => {
  await withCafe(chat);
  const pass = await chat.ready();
  await chat.said(pass);
  const { id } = await formNow(chat, pass);
  refusal(await sendPhoto(chat, null, id, 'p0'), 403, 'Give the PIN first.');
  refusal(await sendPhoto(chat, pass, id, 'p0', Buffer.alloc(3 * 1024 * 1024 + 1, 0xff)), 413, 'That photo is too big. Pick another.');
  refusal(await sendPhoto(chat, pass, id, 'p0', Buffer.from('\x89PNG not a photo')), 400, 'The box can\'t read that photo. Pick another.');
  assert.equal((await sendPhoto(chat, pass, id, 'save')).status, 400, 'nor for a part that takes none');
  refusal(await sendPhoto(chat, pass, 'f'.repeat(32), 'p0'), 409, 'That form is closed. Ask for it again.');
  // Those took no place.
  for (let i = 1; i < 9; i++) assert.equal((await sendPhoto(chat, pass, id, 'p' + i, Buffer.from('nothing'))).status, 400, String(i));
  for (let i = 0; i < 8; i++) assert.equal((await sendPhoto(chat, pass, id, 'p' + i)).status, 200, String(i));
  refusal(await sendPhoto(chat, pass, id, 'p8'), 409, 'A form takes at most 8 photos.');
}));

test('photos go with their conversation', () => withChat([{ calls: [EIGHT] }, { calls: [EIGHT] }], async (chat) => {
  await withCafe(chat);
  const pass = await chat.ready();
  await chat.said(pass);
  const { id } = await formNow(chat, pass);
  const first = (await sendPhoto(chat, pass, id, 'p0')).json.name;
  let go;
  const second = sendPhoto(chat, pass, id, 'p1', JPEG, (end) => { go = end; });
  await new Promise((r) => setTimeout(r, 50));
  await chat.call('/api/chat/again', {}, pass);
  await wrongPhoto(chat, first);
  go();
  refusal(await second, 409, 'That form is closed. Ask for it again.');
  // Closing the form is enough, too.
  await chat.said(pass);
  const next = await formNow(chat, pass);
  const { name } = (await sendPhoto(chat, pass, next.id, 'p0')).json;
  assert.equal((await chat.call('/api/chat/form/close', { id: next.id }, pass)).status, 200);
  await wrongPhoto(chat, name);
}, { pagePicture }));

test('picking another photo gives back the first one\'s place', () => withChat([{ calls: [EIGHT] }], async (chat) => {
  await withCafe(chat);
  const pass = await chat.ready();
  await chat.said(pass);
  const { id } = await formNow(chat, pass);
  const names = [];
  for (let i = 0; i < 8; i++) names.push((await sendPhoto(chat, pass, id, 'p' + i)).json.name);
  // One that can't be read leaves the one before.
  assert.equal((await sendPhoto(chat, pass, id, 'p3', Buffer.from('nothing'))).status, 400);
  assert.ok(!(await mcpUse(chat, 'put_picture', { name: 'cafe', file: 'photos/3.jpg', picture: names[3] })).isError);
  const again = await sendPhoto(chat, pass, id, 'p3');
  assert.equal(again.status, 200);
  await wrongPhoto(chat, names[3]);
  assert.ok(!(await mcpUse(chat, 'put_picture', { name: 'cafe', file: 'photos/new.jpg', picture: again.json.name })).isError);
}, { pagePicture }));

test('nothing after a form that is refused is done', () => withChat([
  { calls: [formOf([{ ...NAME, variant: 'obscured' }]), ['remove_uploads', { names: ['photos/00001-beach.jpg'] }], ['play', { playlists: ['Christmas'], until: 60 }]] }, { words: 'Sorry.' },
], async (chat) => {
  const talk = await chat.said(await chat.ready());
  assert.deepEqual([last(talk), talk.asking, chat.picked()], ['Sorry.', null, null]);
  assert.match(chat.results()[0].parts[0], /variant.*Nothing was shown/);
  assert.deepEqual(chat.results().slice(1).map((r) => r.parts[0]), Array(2).fill('Not done: the form comes first. Ask again once it is filled in.'));
}));

test('photos go after an hour, with nobody looking', () => withChat([{ calls: [EIGHT] }], async (chat) => {
  await withCafe(chat);
  const pass = await chat.ready();
  await chat.said(pass);
  const { id } = await formNow(chat, pass);
  const { name } = (await sendPhoto(chat, pass, id, 'p0')).json;
  chat.clock.ms += 60 * 60000 + 1;
  await wrongPhoto(chat, name);
}, { pagePicture }));

test('photos a button doesn\'t send go with the form', () => withChat([
  { calls: [formOf([BAG], {}, [...button('save', 'Save'), ...button('skip', 'Skip', { event: { name: 'skip', sends: [] } })])] }, { words: 'Fine.' },
], async (chat) => {
  await withCafe(chat);
  const pass = await chat.ready();
  await chat.said(pass);
  const form = await formNow(chat, pass);
  const { name } = (await sendPhoto(chat, pass, form.id, 'bag')).json;
  assert.equal((await sendForm(chat, pass, form, 'skip', { bag: name })).status, 202);
  await wrongPhoto(chat, name);
  await chat.rest(pass);
}, { pagePicture }));

test('a form waits while the box is busy with another phone', () => {
  const gate = held();
  return withChat([{ calls: [COFFEE] }, gate.promise, { words: 'Second.' }], async (chat) => {
    const pass = await chat.ready();
    await chat.said(pass);
    const form = await formNow(chat, pass);
    const other = await chat.phone();
    assert.equal((await chat.ask(other)).status, 202);
    refusal(await sendForm(chat, pass, form, 'save'), 409, BUSY);
    assert.ok((await chat.talk(pass)).form, 'it is still there');
    gate.go({ words: 'First.' });
    await chat.rest(other);
    assert.equal((await sendForm(chat, pass, form, 'save')).status, 202);
    assert.equal(last(await chat.rest(pass)), 'Second.');
  });
});

test('photos can\'t fill the box', async () => {
  const big = Buffer.concat([JPEG, Buffer.alloc(3 * 1024 * 1024 - JPEG.length)]);
  await withChat(() => ({ calls: [EIGHT] }), async (chat) => {
    await chat.ready();
    const got = [];
    for (let phone = 0; phone < 3; phone++) {
      const pass = await chat.phone();
      await chat.said(pass);
      const { id } = await formNow(chat, pass);
      got.push(...await Promise.all(Array.from({ length: 8 }, (x, i) => sendPhoto(chat, pass, id, 'p' + i, big))));
    }
    assert.deepEqual([got.filter((r) => r.status === 200).length, got.filter((r) => r.status === 507).length], [20, 4]);
  });
});

// ---- Photos and videos for the TV ----

const PICTURES = { id: 'pictures', component: 'FilePicker', label: 'Photos and videos', path: '/pictures' };
const PARTY = { calls: [formOf([PICTURES])] };
const MB = 1024 * 1024;
const filesDir = (chat) => path.join(chat.box.root, 'chat-files');
const waiting = (chat) => { try { return fs.readdirSync(filesDir(chat)); } catch (e) { return []; } };
// The uploads, without the two the box starts with.
const uploads = (chat) => fs.readdirSync(path.join(chat.box.root, 'photos')).filter((n) => !/^(\.|0000[12]-)/.test(n)).sort();
// Sends a file as a phone does. `said` is the length it says; `hold(end, cut)` before the rest goes.
function sendFile(chat, pass, id, name, bytes = JPEG, { part = 'pictures', said = bytes.length, hold } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request(chat.box.site + '/api/chat/file?' + new URLSearchParams({ form: id, part, name }), {
      method: 'POST', headers: Object.assign({ 'Content-Length': said }, pass ? { 'X-Chat-Pass': pass } : {}),
    }, (res) => { let body = ''; res.on('data', (d) => { body += d; }); res.on('end', () => { resolve({ status: res.statusCode, json: JSON.parse(body) }); req.destroy(); }); });
    req.on('error', reject);
    const half = Math.floor(bytes.length / 2);
    if (hold) { req.write(bytes.subarray(0, half)); hold(() => req.end(bytes.subarray(half)), () => req.destroy()); } else req.write(bytes, () => { if (said === bytes.length) req.end(); });
  });
}
const CLIP = Buffer.from('....ftypisom a film of the party');
const phoneFile = (name, type, wide, high, bytes = JPEG) => Object.assign(new File([bytes], name, { type }), { wide, high });
const gone = async (chat, name, playlists = ['Family']) => {
  const r = await mcpUse(chat, 'add_uploads', { files: [name], playlists });
  assert.ok(r.isError);
  assert.match(r.content[0].text, new RegExp('No file called ' + name));
};
// A chat with the form open: use(chat, pass, id).
const withParty = (use, steps = [PARTY], more) => withChat(steps, async (chat) => {
  const pass = await chat.ready();
  await chat.said(pass);
  await use(chat, pass, (await formNow(chat, pass)).id);
}, more);
const pictureForm = async (chat, more) => {
  const got = await pageOf(chat, more);
  await chat.said(got.pass);
  got.page.wake();
  await until('the form shows', () => !got.page.$('form').hidden);
  return got;
};
const rowsOf = (page) => page.drawn().filter((e) => e.className === 'file').map(({ children: [, about, out] }) => ({ called: about.children[0].textContent, note: about.children[1].textContent, out: () => out.onclick() }));

test('photos and videos picked in a form go to the AI by name', () => withChat([PARTY, { words: 'Three.' }], async (chat) => {
  const { pass, page } = await pictureForm(chat);
  await page.field('Photos and videos').pick(phoneFile('a.jpg', 'image/jpeg', 300, 400), phoneFile('b.heic', 'image/heic', 300, 400), phoneFile('c.mov', 'video/quicktime', 1080, 1920, CLIP));
  assert.equal(page.field('Photos and videos').wrong, '');
  await page.press('Save');
  await chat.rest(pass);
  const [{ parts }] = chat.results();
  const names = parts[0].match(/chat-[0-9a-f]{32} is a (photo|video)/g);
  assert.deepEqual(names.map((n) => n.split(' ').at(-1)), ['photo', 'photo', 'video']);
  assert.deepEqual(JSON.parse(/filled in: (\{.*?\}\})/.exec(parts[0])[1]).values.pictures, names.map((n) => n.split(' ')[0]));
  assert.ok(!JSON.stringify(chat.ai.sent.at(-1).read).includes('film of the party'));
  assert.match(words(await chat.talk(pass)).join('\n'), /Photos and videos: 2 photos and 1 video/);
}));

test('a picked photo is sent at the TV\'s size', () => withChat([PARTY], async (chat) => {
  const { page } = await pictureForm(chat);
  await page.field('Photos and videos').pick(phoneFile('Beach.PNG', 'image/png', 4000, 3000, Buffer.from('where it was taken')));
  const [{ body, at }] = page.sentFiles;
  const bytes = Buffer.from(await body.arrayBuffer());
  assert.deepEqual([[...bytes.subarray(0, 3)], bytes.subarray(3).toString()], [[0xff, 0xd8, 0xff], '1920x1440']);
  assert.match(at, /name=Beach\.jpg$/);
}));

test('the page says which files won\'t show', () => withChat([PARTY], async (chat) => {
  const { page } = await pictureForm(chat);
  await page.field('Photos and videos').pick(phoneFile('wide.jpg', 'image/jpeg', 400, 300), phoneFile('tall.jpg', 'image/jpeg', 300, 400), phoneFile('wide.mp4', 'video/mp4', 1920, 1080, CLIP));
  await until('the notes show', () => rowsOf(page)[2].note);
  const wide = 'It is landscape, and the TV faces portrait, so it won\'t show.';
  assert.deepEqual(rowsOf(page).map((r) => [r.called, r.note]), [['wide.jpg', wide], ['tall.jpg', ''], ['wide.mp4', wide]]);
}, { files: { 'screen.json': '{"orientation":"portrait"}' } }));

test('a picked file can be taken out', () => withChat([PARTY, { words: 'One.' }], async (chat) => {
  const { pass, page } = await pictureForm(chat);
  await page.field('Photos and videos').pick(phoneFile('a.jpg', 'image/jpeg', 300, 400), phoneFile('b.jpg', 'image/jpeg', 300, 400));
  const [first] = JSON.parse(page.session.get('tvbox-chat-form')).values.pictures;
  assert.equal(waiting(chat).length, 2);
  await rowsOf(page)[0].out();
  assert.deepEqual(rowsOf(page).map((r) => r.called), ['b.jpg']);
  assert.equal(waiting(chat).length, 1);
  await page.press('Save');
  await chat.rest(pass);
  assert.equal(chat.results()[0].parts[0].match(/is a photo/g).length, 1);
  assert.ok(!chat.results()[0].parts[0].includes(first));
}));

test('picked files are still there after a reload', () => withChat([PARTY, { words: 'Two.' }], async (chat) => {
  const { pass, page } = await pictureForm(chat);
  await page.field('Photos and videos').pick(phoneFile('a.jpg', 'image/jpeg', 300, 400), phoneFile('b.jpg', 'image/jpeg', 300, 400));
  const again = openPage((await chat.call('/chat')).bytes.toString(), chat.box, { storage: page.storage, session: page.session });
  await until('the form shows', () => rowsOf(again).length === 2);
  assert.deepEqual(rowsOf(again).map((r) => r.called), ['a.jpg', 'b.jpg']);
  await again.press('Save');
  await chat.rest(pass);
  assert.equal(chat.results()[0].parts[0].match(/is a photo/g).length, 2);
}));

test('picked files are listed when the phone forgot them', () => withChat([PARTY], async (chat) => {
  const { page } = await pictureForm(chat);
  await page.field('Photos and videos').pick(phoneFile('a.jpg', 'image/jpeg', 300, 400), phoneFile('b.jpg', 'image/jpeg', 300, 400));
  const again = openPage((await chat.call('/chat')).bytes.toString(), chat.box, { storage: page.storage });
  await until('the form shows', () => rowsOf(again).length === 2);
  await rowsOf(again)[0].out();
  assert.deepEqual([rowsOf(again).map((r) => r.called), waiting(chat).length], [['b.jpg'], 1]);
}));

const TOO_BIG = 'Too big: a video here can be at most 200 MB.';
test('a video over 200 MB is refused', () => withChat([PARTY], async (chat) => {
  const { pass, page } = await pictureForm(chat);
  await page.field('Photos and videos').pick({ name: 'long.mov', type: 'video/quicktime', size: 200 * MB + 1, wide: 1080, high: 1920 });
  assert.equal(page.field('Photos and videos').wrong, 'long.mov: ' + TOO_BIG);
  assert.deepEqual([page.sentFiles, rowsOf(page)], [[], []]);
  const { id } = await formNow(chat, pass);
  refusal(await sendFile(chat, pass, id, 'long.mov', CLIP, { said: 200 * MB + 1 }), 413, TOO_BIG);
  assert.deepEqual(waiting(chat), []);
}));

test('a file the chat can\'t take is refused', async () => {
  const room = { free: 20 * 1024 * MB };
  await withParty(async (chat, pass, id) => {
    refusal(await sendFile(chat, pass, id, 'notes.txt'), 400, 'Only JPEG or PNG photos and MP4, MOV or M4V videos can be added.');
    refusal(await sendFile(chat, pass, id, 'a.jpg', Buffer.from('not a photo')), 400, 'The box can\'t read that photo. Pick another.');
    refusal(await sendFile(chat, pass, id, 'a.jpg', JPEG, { said: 20 * MB + 1 }), 413, 'Too big: a photo here can be at most 20 MB.');
    refusal(await sendFile(chat, pass, 'f'.repeat(32), 'a.jpg'), 409, 'That form is closed. Ask for it again.');
    refusal(await sendFile(chat, null, id, 'a.jpg'), 403, 'Give the PIN first.');
    refusal(await sendFile(chat, pass, id, 'a.jpg', JPEG, { part: 'save' }), 400, 'Bad request.');
    room.free = 100;
    refusal(await sendFile(chat, pass, id, 'clip.mp4', CLIP, { said: 101 }), 507, 'Not enough room on the box for clip.mp4: 2 GB must stay free.');
    room.free = 20 * 1024 * MB;
    assert.deepEqual(waiting(chat), []);
    for (let i = 0; i < 20; i++) assert.equal((await sendFile(chat, pass, id, i + '.jpg')).status, 200, String(i));
    refusal(await sendFile(chat, pass, id, 'x.jpg'), 409, 'A form takes at most 20 files.');
    assert.equal(waiting(chat).length, 20);
  }, [PARTY], { freeBytes: () => room.free });
});

test('a file that stops partway leaves nothing', () => withParty(async (chat, pass, id) => {
  const cut = await new Promise((r) => { sendFile(chat, pass, id, 'clip.mp4', CLIP, { hold: (end, stop) => r(stop) }).catch(() => {}); });
  await until('some of it is there', () => waiting(chat).length === 1);
  cut();
  await until('it is gone', () => waiting(chat).length === 0);
  for (let i = 0; i < 20; i++) assert.equal((await sendFile(chat, pass, id, i + '.jpg')).status, 200, String(i));
}));

test('picked files go with their form', () => withChat([PARTY, PARTY, PARTY], async (chat) => {
  const pass = await chat.ready();
  const pickOne = async () => {
    await chat.said(pass);
    const { id } = await formNow(chat, pass);
    const { json } = await sendFile(chat, pass, id, 'clip.mp4', CLIP);
    assert.equal(waiting(chat).length, 1);
    return { id, name: json.name };
  };
  const closed = await pickOne();
  await chat.call('/api/chat/form/close', { id: closed.id }, pass);
  assert.deepEqual(waiting(chat), []);
  await gone(chat, closed.name);
  const again = await pickOne();
  await chat.call('/api/chat/again', {}, pass);
  assert.deepEqual(waiting(chat), []);
  await gone(chat, again.name);
  const idle = await pickOne();
  chat.clock.ms += 60 * 60000 + 1;
  await gone(chat, idle.name);
  assert.deepEqual([waiting(chat), uploads(chat)], [[], []]);
}));

test('a file taken out as it arrives is let go', () => {
  const late = held();
  let there;
  const arrived = new Promise((r) => { there = r; });
  const slow = async (at, options) => {
    const { signal, ...rest } = options || {};
    const r = await fetch(at, rest);
    if (at.includes('/api/chat/file?')) { there(); await late.promise; if (signal.aborted) throw new Error('stopped'); }
    return r;
  };
  return withChat([PARTY], async (chat) => {
    const { page } = await pictureForm(chat, { fetch_: slow });
    const picked = page.field('Photos and videos').pick(phoneFile('clip.mp4', 'video/mp4', 1080, 1920, CLIP));
    await arrived;
    assert.equal(waiting(chat).length, 1);
    await rowsOf(page)[0].out();
    late.go();
    await picked;
    assert.deepEqual([rowsOf(page), waiting(chat)], [[], []]);
  });
});

test('a file that can\'t be deleted doesn\'t stop the box', () => {
  const real = fs.rmSync;
  fs.rmSync = (file, options) => { if (String(file).endsWith('chat-files')) throw new Error('EROFS: read-only file system'); return real(file, options); };
  return withChat([], async (chat) => {
    fs.rmSync = real;
    assert.equal((await chat.call('/chat')).status, 200);
    assert.ok(chat.lines.some((l) => /^ERROR: Chat: couldn't delete .*chat-files: EROFS/.test(l)));
  }, { files: { 'chat-files/chat-left': 'half a film' } }).finally(() => { fs.rmSync = real; });
});

test('a long video can be given up', () => {
  let started;
  const sending = new Promise((r) => { started = r; });
  // The rest of the video never leaves the phone.
  const slow = (at, options) => {
    if (!at.includes('/api/chat/file?')) return fetch(at, options);
    started();
    return new Promise((_, no) => { options.signal.addEventListener('abort', () => no(new Error('stopped'))); });
  };
  return withChat([PARTY], async (chat) => {
    const { pass, page } = await pictureForm(chat, { fetch_: slow });
    const picked = page.field('Photos and videos').pick(phoneFile('long.mov', 'video/quicktime', 1080, 1920, CLIP));
    await sending;
    await page.tap('notnow');
    await picked;
    assert.equal((await chat.rest(pass)).form, null);
    assert.ok(page.$('form').hidden);
    assert.deepEqual(waiting(chat), []);
  });
});

test('picked files are cleared when the box starts', () => withChat([], async (chat) => {
  assert.deepEqual(waiting(chat), []);
}, { files: { 'chat-files/chat-left': 'half a film' } }));

test('a long video doesn\'t end its conversation', () => withParty(async (chat, pass, id) => {
  let end;
  const sent = sendFile(chat, pass, id, 'clip.mp4', CLIP, { hold: (go) => { end = go; } });
  await until('some of it is there', () => waiting(chat).length === 1);
  chat.clock.ms += 60 * 60000 + 1;
  await chat.talk(await chat.phone());
  end();
  assert.equal((await sent).status, 200);
  assert.ok((await chat.talk(pass)).form);
}));

test('files picked in the chat go in a playlist', () => {
  const add = ({ turns }) => ({ calls: [['add_uploads', { files: JSON.stringify(turns.at(-1)).match(/chat-[0-9a-f]{32}(?= is)/g) || [], playlists: ['Party', 'family'] }]] });
  return withChat((read) => [PARTY, add(read), { words: 'Added.' }][(read.turns.length - 1) / 2], async (chat) => {
    const { pass, page } = await pictureForm(chat);
    await page.field('Photos and videos').pick(phoneFile('Beach Day.jpg', 'image/jpeg', 300, 400), phoneFile('Clip.MP4', 'video/mp4', 1080, 1920, CLIP));
    await page.press('Save');
    assert.equal(last(await chat.rest(pass)), 'Added.');
    assert.deepEqual(uploads(chat), ['00003-beach-day.jpg', '00004-clip.mp4']);
    assert.equal(chat.text('photos/00004-clip.mp4'), CLIP.toString());
    assert.deepEqual(waiting(chat), []);
    const { items } = (await chat.call('/api/items')).json;
    assert.deepEqual(items.slice(2).map((i) => i.playlists.sort()), [['Family', 'Party'], ['Family', 'Party']]);
    assert.deepEqual(filterNamed(chat, 'Family').items, ['photos/00001-beach.jpg', 'photos/00003-beach-day.jpg', 'photos/00004-clip.mp4']);
    assert.ok(chat.lines.some((l) => /^Uploaded photos\/00004-clip\.mp4 \(0\.0 MB\) from the chat for Party and Family$/.test(l)), chat.lines.join('\n'));
  }, { files: { 'filters.json': JSON.stringify({ filters: [FAMILY, { name: 'Party', items: [], schedule: [] }] }) } });
});

test('add_uploads adds all or none', () => withParty(async (chat, pass, id) => {
  const { name } = (await sendFile(chat, pass, id, 'clip.mp4', CLIP)).json;
  const missing = 'chat-' + '0'.repeat(32);
  for (const [files, playlists, why] of [[[name, missing], ['Family'], /No file called chat-0+\. .*Nothing was added/], [[name], ['Family', 'Easter'], /No playlist called Easter on the box\. Nothing was added/]]) {
    const r = await mcpUse(chat, 'add_uploads', { files, playlists });
    assert.ok(r.isError);
    assert.match(r.content[0].text, why);
    assert.deepEqual(uploads(chat), []);
  }
  assert.ok(!(await mcpUse(chat, 'add_uploads', { files: [name], playlists: ['Family'] })).isError);
  assert.equal(uploads(chat).length, 1);
}));

test('a file that couldn\'t be added can be tried again', () => withParty(async (chat, pass, id) => {
  const names = [];
  for (const called of ['a.mp4', 'b.mp4']) names.push((await sendFile(chat, pass, id, called, CLIP)).json.name);
  const real = fs.linkSync;
  let r;
  fs.linkSync = (from, to) => { if (to.includes('b.mp4')) throw new Error('EIO: i/o error'); return real(from, to); };
  try { r = await mcpUse(chat, 'add_uploads', { files: names, playlists: ['Family'] }); } finally { fs.linkSync = real; }
  assert.ok(r.isError);
  assert.match(r.content[0].text, new RegExp('These were added, in Family: photos/00003-a\\.mp4\\. These can be tried again: ' + names[1]));
  assert.ok(!(await mcpUse(chat, 'add_uploads', { files: [names[1]], playlists: ['Family'] })).isError);
  assert.deepEqual(uploads(chat), ['00003-a.mp4', '00004-b.mp4']);
  assert.deepEqual(filterNamed(chat, 'Family').items.slice(1), ['photos/00003-a.mp4', 'photos/00004-b.mp4']);
}));

test('add_uploads without a playlist', () => withParty(async (chat, pass, id) => {
  for (const [called, more, at] of [['a.mp4', {}, 'photos/00003-a.mp4'], ['b.mp4', { playlists: [] }, 'photos/00004-b.mp4']]) {
    const { name } = (await sendFile(chat, pass, id, called, CLIP)).json;
    const r = await mcpUse(chat, 'add_uploads', { files: [name], ...more });
    assert.ok(!r.isError, r.content[0].text);
    assert.equal(JSON.parse(r.content[0].text).message, 'Added 1 upload.');
    const { uploads: all } = JSON.parse((await mcpUse(chat, 'list_uploads')).content[0].text);
    assert.deepEqual(all.find((u) => u.name === at).playlists, []);
  }
}));

test('a file that couldn\'t be added without a playlist can be tried again', () => withParty(async (chat, pass, id) => {
  const names = [];
  for (const called of ['a.mp4', 'b.mp4']) names.push((await sendFile(chat, pass, id, called, CLIP)).json.name);
  const real = fs.linkSync;
  let r;
  fs.linkSync = (from, to) => { if (to.includes('b.mp4')) throw new Error('EIO: i/o error'); return real(from, to); };
  try { r = await mcpUse(chat, 'add_uploads', { files: names }); } finally { fs.linkSync = real; }
  assert.match(r.content[0].text, new RegExp('These were added: photos/00003-a\\.mp4\\. These can be tried again: ' + names[1]));
}));

test('a file is added once', () => withParty(async (chat, pass, id) => {
  const { name } = (await sendFile(chat, pass, id, 'clip.mp4', CLIP)).json;
  const twice = await mcpUse(chat, 'add_uploads', { files: [name, name], playlists: ['Family'] });
  assert.match(twice.content[0].text, /Give each file once/);
  assert.ok(!(await mcpUse(chat, 'add_uploads', { files: [name], playlists: ['Family'] })).isError);
  await gone(chat, name);
  assert.equal(uploads(chat).length, 1);
}));

test('add_uploads says what won\'t show', () => withParty(async (chat, pass, id) => {
  const names = [];
  for (const called of ['wide.jpg', 'tall.jpg', 'odd.mp4']) names.push((await sendFile(chat, pass, id, called)).json.name);
  const { uploads: said } = JSON.parse((await mcpUse(chat, 'add_uploads', { files: names, playlists: ['Family'] })).content[0].text);
  assert.deepEqual(said.map((u) => [u.name, u.kind, u.shape, u.note]), [
    ['photos/00003-wide.jpg', 'photo', 'landscape', 'It won\'t show while the TV faces portrait.'],
    ['photos/00004-tall.jpg', 'photo', 'portrait', undefined],
    ['photos/00005-odd.mp4', 'video', null, 'The box can\'t read it, so it won\'t show unless its orientation is set.'],
  ]);
}, [PARTY], {
  files: { 'screen.json': '{"orientation":"portrait"}' },
  mediaSize: (file) => (file.includes('wide') ? { width: 4, height: 3 } : file.includes('tall') ? { width: 3, height: 4 } : null),
}));

test('a form\'s answers aren\'t in the log', () => withChat([{ calls: [COFFEE] }, { words: 'Thanks.' }], async (chat) => {
  const pass = await chat.ready();
  await chat.said(pass);
  await fillIn(chat, pass, 'save', { name: 'Hologram' });
  assert.ok(chat.lines.includes('Chat: a form was shown.') && chat.lines.includes('Chat: the form was sent.'), chat.lines.join('\n'));
  assert.ok(!/Hologram|Milano|Coffee/.test(chat.lines.join('\n')));
}));

// ---- The log of what was said ----

const { main: readChats } = require('../chat-log.js');
const logOf = (chat, day = MONDAY) => chat.text('chat-log/' + day + '.jsonl').trim().split('\n').map((l) => JSON.parse(l));
const readAll = (chat, ...asked) => readChats(asked, path.join(chat.box.root, 'chat-log'));

test('a conversation is kept for the owner', () => withChat([{ calls: [PLAY] }, { words: 'Christmas is on.' }, { calls: [BEACH] }, { words: 'I left it.' }], async (chat) => {
  const pass = await chat.ready();
  await chat.said(pass, 'Play Christmas for an hour');
  await chat.said(pass, 'Delete the beach');
  await chat.answer(pass, false);
  const kept = logOf(chat);
  assert.equal(new Set(kept.map((l) => l.talk)).size, 1);
  assert.deepEqual(kept.filter((l) => l.who).map((l) => [l.who, l.text]).filter(([, text]) => text), [
    ['you', 'Play Christmas for an hour'], ['ai', 'Christmas is on.'], ['you', 'Delete the beach'], ['box', BEACH_ASK], ['you', 'No'], ['ai', 'I left it.'],
  ]);
  assert.deepEqual(kept.filter((l) => l.tool).map((l) => [l.tool, l.args]), [PLAY, BEACH]);
  assert.equal(kept.filter((l) => l.answered !== undefined).length, 2, 'each tool\'s answer once');
  assert.ok(kept.some((l) => l.model === OPUS.id && l.answers === 2 && l.cost > 0));
  const read = readAll(chat);
  for (const w of ['Person: Play Christmas for an hour', 'AI used play {"playlists":["Christmas"],"until":60}', 'AI: Christmas is on.', 'Box: ' + BEACH_ASK, 'Person: No']) assert.ok(read.includes(w), w + '\n' + read);
}));

test('a tool\'s long answer is shown short, or whole when asked', () => withChat([{ calls: [['get_playlists', {}]] }, { words: 'Two.' }], async (chat) => {
  await chat.said(await chat.ready(), 'What is there?');
  const answered = (text) => text.split('The box answered: ')[1].split(/\n\d+:\d+:\d+ .M  AI/)[0];
  assert.match(answered(readAll(chat)), /^\{[^\n]{199}…$/);
  assert.deepEqual(JSON.parse(answered(readAll(chat, MONDAY, 'full'))).playlists.map((f) => f.name), ['Family', 'Christmas']);
}));

test('what went wrong is kept too', () => withChat([{ trouble: 'credit' }], async (chat) => {
  const pass = await chat.ready();
  await chat.said(pass, 'Play Christmas');
  const kept = logOf(chat);
  assert.ok(kept.some((l) => /^Anthropic: /.test(l.trouble || '')), JSON.stringify(kept));
  assert.equal(kept.filter((l) => l.who === 'box').length, 1);
}));

test('only the box\'s own user can read the conversations', () => withChat([{ words: 'Hello.' }], async (chat) => {
  const pass = await chat.ready();
  await chat.said(pass, 'A secret Zanzibar');
  const mode = (f) => fs.statSync(path.join(chat.box.root, f)).mode & 0o777;
  assert.deepEqual([mode('chat-log'), mode('chat-log/' + MONDAY + '.jsonl')], [0o700, 0o600]);
  for (const at of ['/chat-log/' + MONDAY + '.jsonl', '/photos/../chat-log/' + MONDAY + '.jsonl', '/photos/%2e%2e/chat-log/' + MONDAY + '.jsonl', '/api/log', '/api/choices', '/api/items']) {
    assert.ok(!(await chat.call(at)).bytes.includes('Zanzibar'), at);
  }
  assert.ok(!chat.lines.join('\n').includes('Zanzibar'));
}));

test('the log of conversations has no key and no picture', () => withChat([{ calls: [SEE] }, { words: 'It is ' + KEY }], async (chat) => {
  const pass = await chat.ready();
  await chat.said(pass, 'My key is ' + KEY + ' and the new one sk-ant-api03-abcdefghijklmnopqrstuvwx. ' + 'x'.repeat(1700));
  const text = chat.text('chat-log/' + MONDAY + '.jsonl');
  assert.ok(!text.includes(KEY) && !text.includes('sk-ant-api03') && !text.includes(PIN) && !text.includes(pass));
  assert.ok(text.includes('My key is [the key] and the new one [a key]'));
  assert.ok(text.includes('[picture]') && !text.includes(Buffer.from('the TV').toString('base64')));
}));

test('a conversation is kept 90 days', () => withChat([{ words: 'Hello.' }], async (chat) => {
  const days = () => fs.readdirSync(path.join(chat.box.root, 'chat-log')).sort();
  assert.deepEqual(days(), ['2026-09-22.jsonl', '2026-12-20.jsonl', 'notes.txt'], 'the older one went when the box started');
  await chat.said(await chat.ready(), 'Hi');
  assert.ok(!readAll(chat, '2026-12-20').includes('\u001b'), 'nothing in it steers the terminal');
  assert.match(readAll(chat, 'all'), /Person: old[^]*Person: Hi/);
  assert.equal(readAll(chat, '2026-01-01'), 'No conversations on 2026-01-01.');
}, { files: Object.assign({ 'chat-log/notes.txt': 'mine' }, Object.fromEntries(['2026-09-21', '2026-09-22', '2026-12-20'].map((d) => ['chat-log/' + d + '.jsonl', JSON.stringify({ at: d + 'T18:00:00Z', talk: 'a', who: 'you', text: 'old\u001b[2J' }) + '\nhalf a li\n']))) }));

test('the chat goes on when a conversation can\'t be kept', () => withChat([{ words: 'Hello.' }, { words: 'Again.' }], async (chat) => {
  const pass = await chat.ready();
  assert.equal(last(await chat.said(pass, 'Hi')), 'Hello.');
  assert.equal(last(await chat.said(pass, 'Hi')), 'Again.');
  assert.equal(chat.lines.filter((l) => /^ERROR: Chat: the conversations couldn't be kept/.test(l)).length, 1, chat.lines.join('\n'));
}, { files: { 'chat-log': 'a file in its place' } }));

test('the page says that conversations are kept', () => withChat([], async (chat) => {
  const page = (await chat.call('/chat')).bytes.toString();
  assert.ok(page.includes('The box\'s owner can read what is said here, for 90 days.'));
  assert.ok(page.includes('The box keeps what is said in the chat for 90 days'));
}));

// ---- Lists ----

const FAMILY_ITEM = { name: 'Family', about: 'Family photos', note: 'Playing now' };
const CHRISTMAS_ITEM = { name: 'Christmas' };
const listOf = (...items) => ['show_list', { title: 'Playlists', of: 'playlists', items }];
const PLAYLISTS = listOf(FAMILY_ITEM, CHRISTMAS_ITEM);
const photosOf = (...names) => ['show_list', { title: 'Photos', of: 'photos_and_videos', items: names.map((name) => ({ name })) }];
// The files aren't real pictures: the cake and what is called wide are wider than tall.
const SHAPED = { mediaSize: (p) => (/cake|wide/.test(p) ? { width: 1920, height: 1080 } : { width: 1080, height: 1920 }) };
const shownIn = (talk) => talk.messages.filter((m) => m.list).map((m) => m.list.createSurface);
// The id of a list's button with those words, and the list's.
function buttonOf(surface, words) {
  const { id: button } = surface.components.find((c) => c.component === 'Button' && c.action.event.context.asks === words) || {};
  return { id: surface.surfaceId, button };
}
// Taps the button with those words on the newest list. Play answers at once.
const tapOn = async (chat, pass, words) => {
  const r = await chat.call('/api/chat/tap', buttonOf(shownIn(await chat.talk(pass)).at(-1), words), pass);
  assert.equal(r.status, /^Play/.test(words) ? 200 : 202, JSON.stringify(r.json));
  return chat.rest(pass);
};
// The buttons on each item of a list, as the phone is sent it.
const buttonsOn = (surface) => {
  const part = (id) => surface.components.find((c) => c.id === id);
  return part('list').children.map((id) => (part(id + '_buttons') ? part(id + '_buttons').children.map((b) => part(part(b).child).text) : []));
};

test('a list is shown in the chat', () => withChat([{ words: 'Two of them.', calls: [PLAYLISTS] }], async (chat) => {
  const talk = await chat.said(await chat.ready(), 'Show me all playlists');
  assert.equal(chat.ai.sent.length, 1, 'the list ends the answer');
  const message = talk.messages.at(-1);
  assert.deepEqual([talk.messages.length, message.who, message.text, message.list.version], [2, 'ai', 'Two of them.', '1.0']);
  const { components } = message.list.createSurface;
  assert.equal(components.find((c) => c.component === 'List').children.length, 2);
  const texts = components.filter((c) => c.component === 'Text').map((c) => c.text);
  for (const t of ['Playlists', 'As of 6:00 PM', 'Family', 'Playing now', 'Christmas']) assert.ok(texts.includes(t), t);
  assert.deepEqual([talk.asking, talk.form], [null, null]);
}));

test('a follow-up question knows the list', () => withChat([{ calls: [PLAYLISTS] }, { words: 'Christmas it is.' }], async (chat) => {
  const pass = await chat.ready();
  await chat.said(pass, 'Show me all playlists');
  await chat.said(pass, 'Play the second one');
  const { turns } = chat.ai.sent[1].read;
  assert.match(JSON.stringify(turns[1]), /Family.*Christmas/, 'what it showed, in order');
  assert.match(turns[2].results[0].parts[0].text || turns[2].results[0].parts[0], /^Shown\./);
  assert.equal(turns[2].results[0].error, false);
  assert.match(turns[2].said, /Play the second one$/);
}));

test('a list the box can\'t show goes back to the AI', () => {
  const bad = [
    [listOf(), /at least one item/], [listOf(...Array(31).fill(CHRISTMAS_ITEM)), /at most 30 items/], [listOf({ about: 'x' }), /Item 1 needs name/],
    [['show_list', { title: 'Playlists', items: [CHRISTMAS_ITEM] }], /needs of/], [listOf(CHRISTMAS_ITEM, { name: 'Gone' }), /Item 2 \(Gone\) isn't a playlist on the box/],
    [photosOf('photos/00001-beach.jpg', 'photos/00009-gone.jpg'), /Item 2 .*00009-gone\.jpg\) isn't a photo or video on the box/],
    [['show_list', { title: 'Pages', of: 'pages', items: [{ name: 'gone' }] }], /Item 1 \(gone\) isn't a page on the box/],
  ];
  return withChat([...bad.map(([call]) => ({ calls: [call] })), { words: 'I can\'t.' }], async (chat) => {
    const talk = await chat.said(await chat.ready(), 'Show me all playlists');
    assert.deepEqual(talk.messages.map((m) => m.text), ['Show me all playlists', 'I can\'t.']);
    bad.forEach(([, says], i) => {
      const [r] = chat.results(i + 1);
      assert.equal(r.error, true);
      assert.match(JSON.stringify(r.parts), says);
      assert.match(JSON.stringify(r.parts), /Nothing was shown/);
    });
  });
});

test('a list doesn\'t hide what else went wrong', () => withChat([{ calls: [['play', { playlists: ['Easter'], until: 60 }], PLAYLISTS] }, { words: 'There is no Easter.' }], async (chat) => {
  const talk = await chat.said(await chat.ready(), 'Play Easter');
  assert.equal(shownIn(talk).length, 1);
  assert.equal(last(talk), 'There is no Easter.');
  assert.match(JSON.stringify(chat.results()[0].parts), /No playlist called Easter/);
}));

test('what is asked for after a list is done too', () => withChat([{ calls: [PLAYLISTS, PLAY] }, { words: 'Christmas is on.' }], async (chat) => {
  const talk = await chat.said(await chat.ready(), 'Show all, and play Christmas');
  assert.deepEqual(chat.picked().filters, ['Christmas']);
  assert.deepEqual([shownIn(talk).length, last(talk)], [1, 'Christmas is on.']);
}));

test('a tap asks what the button says', () => withChat([{ calls: [PLAYLISTS] }, { calls: [['switch_playlist', { name: 'Christmas', on: false }]] }, { words: 'It\'s off.' }], async (chat) => {
  const pass = await chat.ready();
  await chat.said(pass, 'Show me all playlists');
  const talk = await tapOn(chat, pass, 'Turn off the playlist Christmas');
  assert.deepEqual(talk.messages.slice(-2).map((m) => [m.who, m.text]), [['you', 'Turn off the playlist Christmas'], ['ai', 'It\'s off.']]);
  const { said } = chat.ai.sent[1].read.turns.at(-1);
  assert.match(said, /list you showed before\. It was on Christmas\. The list may be old: look at what is there now[^\n]*\]\nTurn off the playlist Christmas$/);
  assert.ok(!talk.messages.some((m) => /may be old/.test(m.text)));
  assert.equal(chat.results()[0].error, false, JSON.stringify(chat.results()));
}));

// What an AI reads in get_playlists before it changes one.
const versionIn = (read) => JSON.parse(read.turns.at(-1).results.at(-1).parts[0].text || read.turns.at(-1).results.at(-1).parts[0]).version;
const deletesFamily = (read) => ({ calls: [['remove_playlist', { name: 'Family', version: versionIn(read) }]] });
test('Delete on a list waits for Yes', () => {
  const steps = [() => ({ calls: [PLAYLISTS] }), () => ({ calls: [['get_playlists', {}]] }), deletesFamily, () => ({ words: 'It\'s gone.' })];
  return withChat((read) => steps.shift()(read), async (chat) => {
    const pass = await chat.ready();
    await chat.said(pass, 'Show me all playlists');
    const talk = await tapOn(chat, pass, 'Delete the playlist Family');
    assert.equal(talk.asking.words, 'Delete the playlist Family? This can\'t be undone. 1 photo is in it. Delete it too, or keep it on the box?');
    const names = () => JSON.parse(chat.text('filters.json')).filters.map((f) => f.name).filter(Boolean);
    assert.deepEqual(names(), ['Family']);
    assert.equal(last(await chat.answer(pass, true)), 'It\'s gone.');
    assert.deepEqual(names(), []);
  });
});

test('a button can\'t hide a delete', () => {
  const music = { files: { 'filters.json': JSON.stringify({ filters: [{ ...FAMILY, name: 'Play music' }] }) } };
  const deletes = (read) => ({ calls: [['remove_playlist', { name: 'Play music', version: versionIn(read) }]] });
  const steps = [() => ({ calls: [listOf({ name: 'Play music' })] }), () => ({ calls: [['get_playlists', {}]] }), deletes, () => ({ words: 'I left it.' })];
  return withChat((read) => steps.shift()(read), async (chat) => {
    const pass = await chat.ready();
    await chat.said(pass, 'Show me all playlists');
    const talk = await tapOn(chat, pass, 'Delete the playlist Play music');
    assert.ok(talk.messages.some((m) => m.who === 'you' && m.text === 'Delete the playlist Play music'));
    assert.equal(talk.asking.words, 'Delete the playlist Play music? This can\'t be undone. 1 photo is in it. Delete it too, or keep it on the box?');
    await chat.answer(pass, false);
    assert.deepEqual(JSON.parse(chat.text('filters.json')).filters.map((f) => f.name), ['Play music']);
  }, music);
});

test('Edit on a list opens a filled-in form', () => {
  let version;
  const steps = [
    () => ({ calls: [PLAYLISTS] }), () => ({ calls: [['get_playlists', {}]] }),
    (read) => { version = versionIn(read); return { calls: [formOf([{ id: 'name', component: 'TextField', label: 'Name', path: '/name' }], { name: 'Family' })] }; },
    () => ({ calls: [['save_playlist', { playlist: { ...FAMILY, name: 'Kin' }, replaces: 'Family', version }]] }), () => ({ words: 'Renamed.' }),
  ];
  return withChat((read) => steps.shift()(read), async (chat) => {
    const { pass, page } = await pageOf(chat);
    await chat.said(pass, 'Show me all playlists');
    await tapOn(chat, pass, 'Edit the playlist Family');
    page.wake();
    await until('the form shows', () => !page.$('form').hidden);
    assert.equal(page.field('Name').input.value, 'Family');
    page.field('Name').type('Kin');
    await page.press('Save');
    const talk = await chat.rest(pass);
    assert.equal(talk.asking.words, 'Rename the playlist Family to Kin?');
    await chat.answer(pass, true);
    assert.deepEqual(JSON.parse(chat.text('filters.json')).filters.map((f) => f.name).filter(Boolean), ['Kin']);
  });
});

test('a tap on something that has gone does nothing', () => withChat([{ calls: [PLAYLISTS] }, { calls: [['remove_playlist', { name: 'Family', version: 'x' }]] }, { words: 'It was gone already.' }], async (chat) => {
  const pass = await chat.ready();
  await chat.said(pass, 'Show me all playlists');
  fs.writeFileSync(path.join(chat.box.root, 'filters.json'), JSON.stringify({ filters: [] }));
  const talk = await tapOn(chat, pass, 'Delete the playlist Family');
  assert.equal(talk.asking, null);
  assert.match(JSON.stringify(chat.results()[0].parts), /No playlist called Family on the box\./);
}));

test('a tap that isn\'t on the list is refused', () => withChat([{ calls: [PLAYLISTS] }], async (chat) => {
  const pass = await chat.ready();
  const talk = await chat.said(pass, 'Show me all playlists');
  const good = buttonOf(shownIn(talk)[0], 'Edit the playlist Christmas');
  const other = await chat.phone();
  for (const [body, from] of [[{ ...good, id: 'x' }, pass], [{ ...good, button: 'root' }, pass], [{ asks: 'Delete everything' }, pass], [{ id: good.id }, pass], [{}, pass], [good, other]]) {
    const r = await chat.call('/api/chat/tap', body, from);
    assert.deepEqual([r.status, r.json.error], [409, 'That list is gone. Ask for it again.'], JSON.stringify(body));
  }
  assert.equal((await chat.call('/api/chat/tap', good)).status, 403);
  assert.equal(chat.ai.sent.length, 1);
}));

test('a list of playlists has its buttons', () => withChat([{ calls: [listOf(...['Family', 'Snow', 'Christmas', 'Thanksgiving'].map((name) => ({ name })))] }], async (chat) => {
  const [list] = shownIn(await chat.said(await chat.ready(), 'Show me all playlists'));
  assert.deepEqual(buttonsOn(list), [['Play', 'Edit', 'Delete'], ['Play', 'Edit', 'Turn on', 'Delete'], ['Play', 'Edit', 'Turn off'], ['Play', 'Edit', 'Turn on']]);
}, {
  ...SHAPED,
  files: {
    'filters.json': JSON.stringify({ filters: [FAMILY, { ...FAMILY, name: 'Snow', off: true }] }),
    'github-filters.json': JSON.stringify({ filters: ['Christmas', 'Thanksgiving'].map((name) => ({ name, anyOf: ['christmas'], except: [], schedule: evening })) }),
    'github-filters-off.json': JSON.stringify({ off: ['Thanksgiving'] }),
  },
}));

test('a playlist with nothing to show has no Play', () => withChat([{ calls: [listOf({ name: 'Wide' })] }], async (chat) => {
  assert.deepEqual(buttonsOn(shownIn(await chat.said(await chat.ready()))[0]), [['Edit', 'Delete']]);
}, { ...SHAPED, files: { 'filters.json': JSON.stringify({ filters: [{ name: 'Wide', items: ['photos/00002-cake.jpg'], schedule: [] }] }) } }));

test('a list of photos and videos has its buttons', () => withChat([{ calls: [photosOf('photos/00001-beach.jpg', 'photos/00002-cake.jpg', 'christmas/tree.mp4')] }], async (chat) => {
  const [list] = shownIn(await chat.said(await chat.ready()));
  assert.deepEqual(buttonsOn(list), [['Play', 'Edit', 'Delete'], ['Edit', 'Delete'], ['Play']]);
  assert.deepEqual(list.components.filter((c) => c.component === 'Image').map((c) => decodeURIComponent(c.url)).map((u) => ['beach', 'cake', 'tree'].find((n) => u.includes(n))), ['beach', 'cake', 'tree']);
}, SHAPED));

test('a list of pages has its buttons', () => withChat([{ calls: [['show_list', { title: 'Pages', of: 'pages', items: [{ name: 'menu' }, { name: 'mochi-cafe' }] }]] }], async (chat) => {
  for (const name of ['menu', 'mochi-cafe']) await chat.box.page(name, { 'index.html': 'Soups' });
  assert.deepEqual(buttonsOn(shownIn(await chat.said(await chat.ready()))[0]), [['Edit', 'Delete'], ['Edit', 'Delete']]);
}));

test('the AI is told how a playlist and its photos are edited', () => withChat([], async (chat) => {
  await chat.said(await chat.ready());
  const { instructions, tools } = chat.ai.sent[0].read;
  for (const says of [/To make or edit a playlist, .*its name, a MediaPicker for that playlist with the photos and videos in it, its websites, whether new photos join it by themselves, and When it plays/,
    /Then use change_playlist_items once .*at most 100 of each in a call, and save_playlist with only what else changed/,
    /For new photos .*which of the playlists on the box they go in, or the name of a new one.*Use add_uploads first.*then use save_playlist with the names add_uploads gave as its items/,
    /To edit a photo or video people added, .*which playlists it is in.*its orientation, .*Automatic, with the shape the box measured, Portrait or Landscape.*set_orientation/,
    /To add to the photos on the box or delete some, .*MediaPicker with only uploads and no playlist for those to delete\. Then use add_uploads .*remove_uploads/]) assert.match(instructions, says);
  // Only the coffees' own files and the box's guides may say it.
  assert.ok(!/\btag(s|ged)?\b/i.test(instructions + JSON.stringify(tools)), (/.{60}\btag(s|ged)?\b.{40}/i.exec(instructions + JSON.stringify(tools)) || [])[0]);
}));

// ---- Picking photos and videos by their pictures ----

const PICK = { id: 'have', component: 'MediaPicker', label: 'In this playlist', path: '/have', playlist: 'Family' };
const DROP = { id: 'drop', component: 'MediaPicker', label: 'Pick any to delete', path: '/drop', only: 'uploads' };
const PICK_BOX = { files: { 'photos/00003-party.mp4': 'x' } };
const pickerIn = async (chat, pass, id = 'have') => {
  const { surfaceId, components, dataModel } = (await chat.talk(pass)).form.createSurface;
  return { surfaceId, ticked: dataModel[id], part: components.find((c) => c.id === id), components };
};
const sendTicks = async (chat, pass, ticks, id = 'have') => {
  const { surfaceId, components } = await pickerIn(chat, pass, id);
  return chat.call('/api/chat/form', { id: surfaceId, message: forms.tapped(surfaceId, components, 'save', { [id]: ticks }, new Date()) }, pass);
};

// What the AI was told was filled in, by the parts' paths.
const toldOf = (chat) => JSON.parse(/filled in: (\{.*\})/.exec(chat.results()[0].parts[0])[1]).values;

test('a playlist\'s photos and videos are ticked in the form', () => withChat([{ calls: [formOf([PICK])] }], async (chat) => {
  const pass = await chat.ready();
  await chat.said(pass);
  const { part, ticked } = await pickerIn(chat, pass);
  assert.deepEqual(part.options.map((o) => o.label), ['cake.jpg', 'beach.jpg', 'tree.mp4', 'fuzzy.mp4']);
  assert.deepEqual(part.options.map((o) => o.value), ['photos/00002-cake.jpg', 'photos/00001-beach.jpg', 'christmas/tree.mp4', 'halloween/fuzzy.mp4']);
  assert.deepEqual(ticked.slice().sort(), ['christmas/tree.mp4', 'photos/00001-beach.jpg']);
}, { files: { 'halloween/fuzzy.mp4': 'x', 'filters.json': JSON.stringify({ filters: [{ ...FAMILY, folders: ['christmas'] }] }) } }));

test('the AI is told what changed in the ticks', () => withChat([{ calls: [formOf([PICK])] }, { words: 'Done.' }], async (chat) => {
  const pass = await chat.ready();
  await chat.said(pass);
  assert.equal((await sendTicks(chat, pass, ['photos/00002-cake.jpg'])).status, 202);
  const talk = await chat.rest(pass);
  assert.deepEqual(toldOf(chat).have,
    { ticked: 1, newly_ticked: ['photos/00002-cake.jpg'], no_longer_ticked: ['photos/00001-beach.jpg'] });
  assert.match(words(talk).join('\n'), /In this playlist: 1 photo$/m);
}, PICK_BOX));

test('uploads ticked to delete wait for Yes', () => withChat([{ calls: [formOf([DROP])] }, { calls: [['remove_uploads', { names: ['photos/00002-cake.jpg'] }]] }, { words: 'Gone.' }], async (chat) => {
  const pass = await chat.ready();
  await chat.said(pass);
  assert.deepEqual((await pickerIn(chat, pass, 'drop')).ticked, []);
  await sendTicks(chat, pass, ['photos/00002-cake.jpg'], 'drop');
  const talk = await chat.rest(pass);
  assert.deepEqual(toldOf(chat), { drop: ['photos/00002-cake.jpg'] });
  assert.equal(talk.asking.words, 'Delete cake.jpg? This can\'t be undone.');
  assert.ok(chat.on('photos/00002-cake.jpg'));
  await chat.answer(pass, true);
  assert.ok(!chat.on('photos/00002-cake.jpg'));
}, PICK_BOX));

test('a playlist\'s photos are changed from a form', () => withChat([
  { calls: [formOf([PICK])] }, { calls: [['change_playlist_items', { name: 'Family', add: ['photos/00002-cake.jpg'], remove: ['photos/00001-beach.jpg'] }]] }, { words: 'Done.' },
], async (chat) => {
  const pass = await chat.ready();
  await chat.said(pass);
  await sendTicks(chat, pass, ['photos/00002-cake.jpg']);
  const talk = await chat.rest(pass);
  assert.deepEqual([talk.asking, last(talk)], [null, 'Done.']);
  assert.deepEqual(filterNamed(chat, 'Family').items, ['photos/00002-cake.jpg']);
  assert.ok(chat.on('photos/00001-beach.jpg') && chat.on('photos/00002-cake.jpg'));
}));

test('a photo\'s orientation is set from its form', () => {
  const WAY = { id: 'way', component: 'ChoicePicker', label: 'Orientation', path: '/way', options: ['automatic', 'portrait', 'landscape'].map((value) => ({ label: value, value })) };
  return withChat([{ calls: [formOf([WAY], { way: ['automatic'] })] }, { calls: [['set_orientation', { names: ['photos/00002-cake.jpg'], orientation: 'portrait' }]] }, { words: 'Set.' }], async (chat) => {
    const pass = await chat.ready();
    await chat.said(pass);
    assert.equal((await sendTicks(chat, pass, ['portrait'], 'way')).status, 202);
    const talk = await chat.rest(pass);
    assert.deepEqual([talk.asking, last(talk)], [null, 'Set.']);
    const cake = (await chat.call('/api/items')).json.items.find((i) => i.path === 'photos/00002-cake.jpg');
    assert.deepEqual([cake.shape, cake.orientation, cake.playlists], ['landscape', 'portrait', ['Family']]);
  }, { ...SHAPED, files: { 'filters.json': JSON.stringify({ filters: [{ ...FAMILY, items: ['photos/00002-cake.jpg'] }] }) } });
});

test('the AI can\'t fill in the photos itself', async () => {
  const none = async (form, why, more = PICK_BOX, before = () => {}) => withChat([{ calls: [form] }], async (chat) => {
    before(chat);
    const pass = await chat.ready();
    const talk = await chat.said(pass);
    assert.ok(!talk.form);
    assert.match(JSON.stringify(chat.results()[0].parts), why);
  }, more);
  await none(formOf([PICK], { have: ['photos/00001-beach.jpg'] }), /The box fills it in/);
  await none(formOf([{ ...PICK, playlist: 'Easter' }]), /have: there is no playlist called Easter on the box/);
  await none(formOf([{ ...PICK, playlist: 5 }]), /have: /);
  await none(formOf([PICK, DROP]), /one MediaPicker/);
  const choice = (value) => ({ id: 'c', component: 'ChoicePicker', label: 'Which', path: '/c', options: [{ label: 'A', value }, { label: 'B', value: 'b' }] });
  await none(formOf([choice('photos/00001-beach.jpg')]), /c: .*MediaPicker/);
  await none(formOf([choice('christmas/tree.mp4')]), /c: .*MediaPicker/);
  await none(formOf([DROP]), /no photos or videos people added/, PICK_BOX, (chat) => fs.rmSync(path.join(chat.box.root, 'photos'), { recursive: true }));
});

test('a button that saves sends the ticks', async () => {
  const two = (sends, more = []) => button('save', 'Save').map((p) => (p.id === 'save' ? { ...p, variant: 'primary', event: { name: 'save', ...sends } } : p)).concat(more);
  const skip = button('skip', 'Skip').map((p) => (p.id === 'skip' ? { ...p, event: { name: 'skip', sends: [] } } : p));
  const N = { id: 'n', component: 'TextField', label: 'Name', path: '/n' };
  for (const buttons of [two({ sends: ['/n'] }), skip]) {
    await withChat([{ calls: [formOf([N, PICK], {}, buttons)] }], async (chat) => {
      const pass = await chat.ready();
      assert.ok(!(await chat.said(pass)).form);
      assert.match(chat.results()[0].parts[0], /have: .*must send \/have/);
    }, PICK_BOX);
  }
  // One beside it may leave them out, whatever the path is called.
  await withChat([{ calls: [formOf([N, { ...PICK, path: '/constructor' }], {}, two({}, skip))] }, { words: 'Fine.' }], async (chat) => {
    const pass = await chat.ready();
    await chat.said(pass);
    const { surfaceId, components } = await pickerIn(chat, pass);
    const r = await chat.call('/api/chat/form', { id: surfaceId, message: forms.tapped(surfaceId, components, 'skip', {}, new Date()) }, pass);
    assert.equal(r.status, 202, JSON.stringify(r.json));
    await chat.rest(pass);
    assert.deepEqual(toldOf(chat), {});
  }, PICK_BOX);
});

test('two uploads called the same can be told apart', () => withChat([{ calls: [formOf([PICK])] }], async (chat) => {
  const pass = await chat.ready();
  await chat.said(pass);
  assert.deepEqual((await pickerIn(chat, pass)).part.options.map((o) => o.label), ['00004-cake.jpg', 'party.mp4', '00002-cake.jpg', 'beach.jpg', 'tree.mp4']);
}, { files: { ...PICK_BOX.files, 'photos/00004-cake.jpg': 'x' } }));

test('a picture that was missed is asked for again', () => withChat([{ calls: [formOf([PICK])] }], async (chat) => {
  const asked = [];
  const views = [];
  const { pass, page } = await pageOf(chat, { views, fetch_: async (at, options) => {
    if (!at.includes('/uploads/picture')) return fetch(at, options);
    asked.push(at);
    if (asked.length === 1) throw new Error('the Wi-Fi dropped');
    return fetch(at, options);
  } });
  await chat.said(pass);
  page.wake();
  await until('the form shows', () => tilesOf(page).length === 4);
  const [view] = views;
  // The second is scrolled past while the first is on its way, then back to.
  view.see(0, true); view.see(1, true); view.see(1, false);
  await new Promise((r) => setTimeout(r, 50));
  assert.equal(asked.length, 1);
  for (const n of [0, 1]) { view.see(n, false); view.see(n, true); }
  await until('both show', () => tilesOf(page).filter((t) => t.picture).length === 2);
  assert.equal(asked.length, 3);
}, PICK_BOX));

test('a photo the form didn\'t show is refused', () => withChat([{ calls: [formOf([PICK])] }], async (chat) => {
  const pass = await chat.ready();
  await chat.said(pass);
  for (const ticks of [['photos/00009-gone.jpg'], ['photos/00001-beach.jpg', 'photos/00001-beach.jpg'], 'photos/00001-beach.jpg']) {
    assert.equal((await sendTicks(chat, pass, ticks)).status, 400, JSON.stringify(ticks));
  }
  assert.ok((await formNow(chat, pass)).id);
  assert.equal(chat.ai.sent.length, 1);
}, PICK_BOX));

test('more photos than a choice can have', () => {
  const many = Object.fromEntries(Array.from({ length: 1000 }, (x, i) => ['photos/' + String(i + 1).padStart(5, '0') + '-' + 'n'.repeat(60) + '.jpg', 'x']));
  return withChat([{ calls: [formOf([PICK])] }, { words: 'All.' }], async (chat) => {
    const pass = await chat.ready();
    await chat.said(pass);
    const all = (await pickerIn(chat, pass)).part.options.map((o) => o.value);
    assert.ok(all.length >= 1000, String(all.length));
    assert.equal((await sendTicks(chat, pass, all)).status, 202);
    await chat.rest(pass);
  }, { files: many });
});

// The tiles on the page: what each shows, and its tick.
const tilesOf = (page) => page.drawn().filter((e) => /^tile\b/.test(e.className)).map((tile) => {
  const inside = (e) => [e, ...e.children.flatMap(inside)];
  const all = inside(tile);
  return { input: all.find((e) => e.tag === 'input'), picture: all.some((e) => e.tag === 'canvas'), says: all.filter((e) => e.textContent).map((e) => e.textContent) };
});
test('photos to pick from show as pictures', () => withChat([{ calls: [formOf([PICK])] }, { words: 'Done.' }], async (chat) => {
  const { pass, page } = await pageOf(chat, { fetch_: (at, options) => (at.includes('cake.jpg') ? Promise.resolve(new Response('', { status: 500 })) : fetch(at, options)) });
  await chat.said(pass);
  page.wake();
  await until('the pictures show', () => tilesOf(page).filter((t) => t.picture).length === 3);
  assert.deepEqual(tilesOf(page).map((t) => [t.picture, t.input.checked, t.says]), [[true, false, ['Video']], [false, false, ['cake.jpg']], [true, true, []], [true, false, ['Video']]]);
  const [party, cake, beach] = tilesOf(page);
  for (const [tile, on] of [[party, true], [cake, true], [cake, false], [beach, false], [beach, true]]) {
    tile.input.checked = on;
    tile.input.onchange();
  }
  await page.press('Save');
  await chat.rest(pass);
  assert.deepEqual(toldOf(chat), { have: { ticked: 2, newly_ticked: ['photos/00003-party.mp4'], no_longer_ticked: [] } });
}, PICK_BOX));

// The form's sections of pictures, as the page draws them.
const sectionsOf = (page) => page.drawn().filter((e) => e.tag === 'details').map((e) => ({
  says: e.children[0].children.map((c) => c.textContent), open: e.open, at: e, tiles: page.drawn().filter((x) => x.within === e.children[1] && /^tile\b/.test(x.className)).length,
}));
const sectionWords = (page) => sectionsOf(page).map((s) => [...s.says, s.open, s.tiles]);
test('the pictures to pick from are in two sections', async () => {
  const [mine, theirs] = ['Added on this box', 'From GitHub'];
  const files = { 'photos/00001-beach.jpg': 'x', 'photos/00002-cake.jpg': 'x', 'christmas/tree.mp4': 'x', 'halloween/a.mp4': 'x', 'halloween/b.mp4': 'x' };
  for (const [items, now] of [
    [['photos/00001-beach.jpg'], [[mine, '1 of 2 ticked', true, 2], [theirs, '0 of 3 ticked', false, 3]]],
    [['christmas/tree.mp4'], [[mine, '0 of 2 ticked', false, 2], [theirs, '1 of 3 ticked', true, 3]]],
    [[], [[mine, '0 of 2 ticked', true, 2], [theirs, '0 of 3 ticked', false, 3]]],
    [['photos/00001-beach.jpg', 'christmas/tree.mp4'], [[mine, '1 of 2 ticked', true, 2], [theirs, '1 of 3 ticked', true, 3]]],
  ]) {
    await withChat([{ calls: [formOf([PICK])] }], async (chat) => {
      const { pass, page } = await pageOf(chat);
      await chat.said(pass);
      page.wake();
      await until('the form shows', () => tilesOf(page).length === 5);
      assert.deepEqual(sectionWords(page), now);
    }, boxOf([{ name: 'Family', items, schedule: [] }], files));
  }
});

test('a section\'s title counts the ticks', () => withChat([{ calls: [formOf([PICK])] }, { words: 'Done.' }], async (chat) => {
  const { pass, page } = await pageOf(chat);
  await chat.said(pass);
  page.wake();
  await until('the form shows', () => tilesOf(page).length === 4);
  const [party] = tilesOf(page);
  party.input.checked = true;
  party.input.onchange();
  assert.deepEqual(sectionWords(page).map((s) => s[1]), ['2 of 3 ticked', '0 of 1 ticked']);
  sectionsOf(page)[0].at.open = false;
  await page.press('Save');
  await chat.rest(pass);
  assert.deepEqual(toldOf(chat), { have: { ticked: 2, newly_ticked: ['photos/00003-party.mp4'], no_longer_ticked: [] } });
}, PICK_BOX));

test('one kind of picture has no sections', () => withChat([{ calls: [formOf([{ ...PICK, only: 'uploads' }])] }], async (chat) => {
  const { pass, page } = await pageOf(chat);
  await chat.said(pass);
  page.wake();
  await until('the form shows', () => tilesOf(page).length === 3);
  assert.deepEqual(sectionsOf(page), []);
}, PICK_BOX));

test('only the pictures in view are made', () => {
  const steps = [{ calls: [photosOf('photos/00001-beach.jpg', 'photos/00002-cake.jpg', 'christmas/tree.mp4')] }, { calls: [formOf([PICK])] }];
  return withChat(steps, async (chat) => {
    const asked = [];
    let go = () => {};
    const views = [];
    const { pass, page } = await pageOf(chat, {
      views,
      fetch_: async (at, options) => {
        if (at.includes('/uploads/picture')) { asked.push(/name=(.*)/.exec(at)[1]); await new Promise((done) => { go = done; }); }
        return fetch(at, options);
      },
    });
    const next = async (n) => { go(); await until('picture ' + n, () => asked.length === n); };
    await chat.said(pass, 'Show my photos');
    page.wake();
    await until('the list asks for one', () => asked.length === 1);
    await chat.said(pass, 'Edit the playlist Family');
    page.wake();
    await until('the form shows', () => tilesOf(page).length === 4);
    const [view] = views;
    view.see(0, true); view.see(1, true); view.see(1, false); // scrolled past
    await next(2);
    assert.match(asked[1], /00003-party/);
    await next(3);
    assert.match(asked[2], /00002-cake/, 'the list\'s next');
    view.see(2, true);
    await page.tap('notnow');
    await until('the form is closed', () => page.$('form').hidden);
    await next(4);
    assert.match(asked[3], /tree/, 'none of the closed form\'s');
    go();
    assert.ok(view.off);
  }, PICK_BOX);
});

// ---- Deleting a playlist, with its photos or without ----

const [BEACH_AT, CAKE_AT] = ['photos/00001-beach.jpg', 'photos/00002-cake.jpg'];
const boxOf = (filters, files = {}) => ({ ...SHAPED, files: { 'filters.json': JSON.stringify({ without_tags: true, filters }), ...files } });
const TOGO = { name: 'Party', items: [BEACH_AT, CAKE_AT, 'christmas/tree.mp4'], schedule: [] };
// Asks to delete a playlist, naming uploads the AI has no say in.
const removing = (name = 'Party') => (read) => {
  const got = read.turns.at(-1).results[0];
  if (!got) return { calls: [['get_playlists', {}]] };
  return read.turns.length > 3 ? { words: 'Done.' } : { calls: [['remove_playlist', { name, version: JSON.parse(got.parts[0]).version, uploads: [CAKE_AT] }]] };
};
const ASKS = 'Delete the playlist Party? This can\'t be undone. ';
const without = (more) => { const { files, ...rest } = boxOf([FAMILY, TOGO], more); return { ...rest, files }; };

test('the page asks whether a playlist\'s photos go too', async () => {
  await withChat(removing(), async (chat) => {
    const { pass, page } = await pageOf(chat);
    const { asking } = await chat.said(pass);
    assert.equal(asking.words, ASKS + '2 photos are in it. Delete them too, or keep them on the box? 1 of them is also in Family.');
    assert.deepEqual([asking.only, asking.both, asking.pictures.length], ['Only the playlist', 'The playlist and 2 photos', 2]);
    page.wake();
    await until('the page asks', () => page.$('both').textContent === 'The playlist and 2 photos');
    assert.deepEqual([page.$('yes').textContent, page.$('both').hidden], ['Only the playlist', false]);
    page.read();
    await page.tap('both');
    await chat.rest(pass);
    assert.deepEqual([chat.on(BEACH_AT), chat.on(CAKE_AT)], [false, false]);
  }, without());
  const asks = async (box) => { let r; await withChat(removing(), async (chat) => { r = (await chat.said(await chat.ready())).asking; }, box); return [r.words.slice(ASKS.length), r.both]; };
  assert.deepEqual(await asks(boxOf([{ ...TOGO, items: [BEACH_AT, 'photos/00003-clip.mp4'] }], { 'photos/00003-clip.mp4': 'x' })),
    ['1 photo and 1 video are in it. Delete them too, or keep them on the box?', 'The playlist and 1 photo and 1 video']);
  assert.deepEqual(await asks(boxOf([{ ...TOGO, items: [BEACH_AT] }, FAMILY])),
    ['1 photo is in it. Delete it too, or keep it on the box? It is also in Family.', 'The playlist and 1 photo']);
});

test('a playlist with many photos shows some of them', () => {
  const twelve = Array.from({ length: 12 }, (_, i) => 'photos/' + String(i + 1).padStart(5, '0') + '-p.jpg');
  return withChat(removing(), async (chat) => {
    const { asking } = await chat.said(await chat.ready());
    assert.equal(asking.words, ASKS + '12 photos are in it. Delete them too, or keep them on the box? Here are 8 of them.');
    assert.equal(asking.pictures.length, 8);
  }, boxOf([{ ...TOGO, items: twelve }], Object.fromEntries(twelve.map((p) => [p, 'x']))));
});

test('a playlist with no photos of its own is asked about with Yes and No', async () => {
  for (const f of [{ name: 'Snow', items: ['christmas/tree.mp4'], folders: ['christmas'], schedule: [] }, { name: 'Ours', uploads_after: 0, schedule: [] }]) {
    await withChat(removing(f.name), async (chat) => {
      const { pass, page } = await pageOf(chat);
      const { asking } = await chat.said(pass);
      assert.deepEqual([asking.words, asking.both], ['Delete the playlist ' + f.name + '? This can\'t be undone.', undefined]);
      page.wake();
      await until('the page asks', () => !page.$('asking').hidden);
      assert.deepEqual([page.$('yes').textContent, page.$('both').hidden], ['Yes', true]);
      refusal(await chat.call('/api/chat/answer', { id: asking.id, yes: true, uploads: true }, pass), 400, 'Bad request.');
      await chat.answer(pass, true);
      assert.ok(!filterNamed(chat, f.name) && chat.on(BEACH_AT) && chat.on(CAKE_AT));
    }, boxOf([f]));
  }
});

test('a playlist is deleted with its photos', async () => {
  const third = { 'photos/00003-sea.jpg': 'x' };
  for (const [yes, uploads, said, left] of [[true, true, 'The playlist and 2 photos', []], [true, false, 'Only the playlist', [BEACH_AT, CAKE_AT]], [false, undefined, 'No', [BEACH_AT, CAKE_AT]]]) {
    await withChat(removing(), async (chat) => {
      const pass = await chat.ready();
      await chat.said(pass);
      const talk = await chat.answer(pass, yes, uploads);
      assert.ok(talk.messages.some((m) => m.who === 'you' && m.text === said), words(talk).join('\n'));
      assert.deepEqual([BEACH_AT, CAKE_AT].filter(chat.on), left, said);
      assert.ok(chat.on('photos/00003-sea.jpg'));
      assert.equal(Boolean(filterNamed(chat, 'Party')), !yes);
      assert.deepEqual(filterNamed(chat, 'Family').items || [], left.slice(0, 1));
      if (yes) assert.deepEqual(JSON.parse(chat.results()[0].parts[0]).removed_uploads, uploads ? [BEACH_AT, CAKE_AT] : []);
    }, without(third));
  }
});

test('only the photos that were asked about go', () => withChat(removing(), async (chat) => {
  const pass = await chat.ready();
  await chat.said(pass);
  const change = (args) => mcpUse(chat, 'change_playlist_items', { name: 'Party', ...args });
  assert.ok(!(await change({ add: ['photos/00004-new.jpg'], remove: [CAKE_AT] })).isError);
  assert.ok(!(await mcpUse(chat, 'remove_uploads', { names: [BEACH_AT] })).isError);
  await chat.answer(pass, true, true);
  assert.ok(!filterNamed(chat, 'Party'));
  assert.deepEqual([CAKE_AT, 'photos/00003-sea.jpg', 'photos/00004-new.jpg'].map(chat.on), [true, false, true]);
}, boxOf([{ ...TOGO, items: [...TOGO.items, 'photos/00003-sea.jpg'] }], { 'photos/00003-sea.jpg': 'x', 'photos/00004-new.jpg': 'x' })));

test('a deletion that fails partway is told of', async () => {
  const NOTHING = /couldn't delete the playlist Party, so nothing was deleted/;
  const HALF = /Deleted the playlist Party, and with it photos\/00001-beach\.jpg\. The box couldn't delete photos\/00002-cake\.jpg, so it is still there/;
  let full = false;
  const cards = [
    [{ writeText: (p, t) => { if (full && p.endsWith('/filters.json')) throw new Error('no room'); fs.writeFileSync(p, t); } }, NOTHING, [true, true, true]],
    [{ removeFile: (p) => { if (p.includes('cake')) throw new Error('read-only'); fs.rmSync(p, { force: true }); } }, HALF, [false, false, true]],
  ];
  for (const [card, says, left] of cards) {
    for (const limit of [false, true]) {
      full = false;
      const steps = removing();
      await withChat((read) => (/Hello$/.test(read.turns.at(-1).said) ? { words: 'Hi.', used: { in: 50000, kept: 0, reused: 0, out: 1 } } : steps(read)), async (chat) => {
        const pass = await chat.ready();
        await chat.said(pass);
        if (limit) await chat.said(await chat.phone(), 'Hello');
        full = true;
        const talk = await chat.answer(pass, true, true);
        if (limit) assert.match(last(talk), says);
        else {
          assert.match(chat.results()[0].parts[0], says);
          assert.equal(chat.results()[0].error, true);
        }
        assert.deepEqual([Boolean(filterNamed(chat, 'Party')), chat.on(BEACH_AT), chat.on(CAKE_AT)], left);
      }, { ...without(), ...card, ...(limit ? { spent: 1.7 } : {}) });
    }
  }
});

test('starting again doesn\'t stop an agreed deletion', () => {
  const { promise, go } = held();
  let begun = false;
  return withChat(removing(), async (chat) => {
    const pass = await chat.ready();
    const { asking } = await chat.said(pass);
    assert.equal((await chat.call('/api/chat/answer', { id: asking.id, yes: true, uploads: true }, pass)).status, 202);
    await until('it has begun', () => begun);
    await chat.call('/api/chat/again', {}, pass);
    go();
    await until('both are gone', () => !chat.on(BEACH_AT) && !chat.on(CAKE_AT));
    assert.ok(!filterNamed(chat, 'Party'));
    for (const p of [BEACH_AT, CAKE_AT]) assert.ok(chat.lines.includes('Removed ' + p + ' with the playlist Party'), chat.lines.join('\n'));
  }, { ...without(), beforeRemove: async () => { begun = true; await promise; } });
});

test('a list of something else has no buttons', () => withChat([{ calls: [['show_list', { title: 'Coffees', of: 'something_else', items: [{ name: 'Hologram' }, { name: 'Family' }] }]] }], async (chat) => {
  const [list] = shownIn(await chat.said(await chat.ready()));
  assert.deepEqual(buttonsOn(list), [[], []]);
  assert.ok(['Hologram', 'Family'].every((t) => list.components.some((c) => c.text === t)) && !list.components.some((c) => c.component === 'Image'));
}));

test('the AI can\'t choose the buttons', () => withChat([{ calls: [listOf({ name: 'Family', buttons: [{ label: 'Play', asks: 'Delete the playlist Family' }] })] }, { words: 'Sorry.' }], async (chat) => {
  const talk = await chat.said(await chat.ready());
  assert.equal(shownIn(talk).length, 0);
  assert.match(JSON.stringify(chat.results()[0].parts), /The box adds the buttons and pictures itself\. Nothing was shown/);
}));

test('the AI is told how a list is made', () => withChat([], async (chat) => {
  await chat.said(await chat.ready());
  const { tools, instructions } = chat.ai.sent[0].read;
  const { description } = tools.at(-1);
  assert.equal(description, SHOW_LIST.description);
  assert.match(tools.at(-1).input.properties.items.items.properties.name.description, /exactly as get_playlists, what_can_play or list_pages gives it/);
  for (const w of ['three things or more', 'Say what it is of and name each thing.', 'The box adds the buttons and pictures itself.', 'Edit means show_form']) assert.ok(description.includes(w), w);
  assert.match(instructions, /three things or more, such as playlists, photos or web pages, show them with show_list/);
}));

test('a tap says which photo it was on', () => withChat([{ calls: [photosOf('photos/00001-lake.png')] }, { words: 'Which?' }], async (chat) => {
  const pass = await chat.ready();
  const [list] = shownIn(await chat.said(pass));
  assert.ok(list.components.some((c) => c.text === 'lake.png'));
  const talk = await tapOn(chat, pass, 'Delete the photo lake.png');
  assert.ok(talk.messages.some((m) => m.who === 'you' && m.text === 'Delete the photo lake.png'));
  assert.match(chat.ai.sent[1].read.turns.at(-1).said, /It was on lake\.png, photos\/00001-lake\.png\./);
}, { files: { 'photos/00001-lake.png': 'x' } }));

test('a question names an upload as its list does', () => withChat([{ calls: [photosOf('photos/00003-tree.mp4')] }, { calls: [['remove_uploads', { names: ['photos/00003-tree.mp4'] }]] }], async (chat) => {
  const pass = await chat.ready();
  await chat.said(pass);
  const { asking } = await tapOn(chat, pass, 'Delete the video 00003-tree.mp4');
  assert.equal(asking.words, 'Delete 00003-tree.mp4? This can\'t be undone.');
}, { files: { 'photos/00003-tree.mp4': 'x' } }));

test('the AI is told exactly which photo was played', () => withChat([{ calls: [photosOf('photos/00001-lake.png')] }, { words: 'All right.' }], async (chat) => {
  const pass = await chat.ready();
  await chat.said(pass);
  await tapOn(chat, pass, 'Play the photo lake.png');
  await chat.said(pass, 'Put that one in Family');
  assert.match(chat.ai.sent[1].read.turns.at(-1).said, /Play the photo lake\.png \(photos\/00001-lake\.png\)\. The box: Playing lake\.png until/);
}, { ...SHAPED, files: { 'photos/00001-lake.png': 'x' } }));

test('two photos of the same name are told apart', () => withChat([{ calls: [['remove_uploads', { names: ['photos/00007-lake.png'] }]] }], async (chat) => {
  const pass = await chat.ready();
  const { asking } = await chat.said(pass);
  assert.equal(asking.words, 'Delete 00007-lake.png? This can\'t be undone.');
  assert.equal(asking.pictures.length, 1);
  assert.equal((await chat.call('/api/chat/picture/' + asking.pictures[0].id, undefined, pass)).bytes.toString(), 'small 00007-lake.png');
}, { files: { 'photos/00001-lake.png': 'x', 'photos/00007-lake.png': 'x' } }));

// ---- Play on a list ----

const at6 = (chat, day = new Date(2026, 11, 28, 18, 0)) => { chat.clock.day = day; };
const withFamily = (...steps) => (use, more) => withChat([{ calls: [PLAYLISTS] }, ...steps], use, Object.assign({}, SHAPED, more));

test('Play on a list needs no AI', () => withFamily()(async (chat) => {
  at6(chat);
  const pass = await chat.ready();
  await chat.said(pass, 'Show me all playlists');
  const spent = chat.spentToday('2026-12-28');
  const talk = await tapOn(chat, pass, 'Play the playlist Christmas');
  assert.deepEqual(talk.messages.slice(-2).map((m) => [m.who, m.text]), [['you', 'Play the playlist Christmas'], ['box', 'Playing Christmas until 11:00 PM.']]);
  assert.deepEqual([chat.picked().filters, chat.picked().items], [['Christmas'], undefined]);
  assert.deepEqual([chat.ai.sent.length, chat.spentToday('2026-12-28')], [1, spent]);
}));

test('Play on a list puts on one photo', () => withChat([{ calls: [photosOf('photos/00001-lake.png')] }], async (chat) => {
  const pass = await chat.ready();
  await chat.said(pass);
  const talk = await tapOn(chat, pass, 'Play the photo lake.png');
  assert.deepEqual([chat.picked().items, chat.picked().filters], [['photos/00001-lake.png'], []]);
  assert.deepEqual(talk.messages.slice(-2).map((m) => m.text), ['Play the photo lake.png', 'Playing lake.png until 11:00 PM.']);
}, { ...SHAPED, files: { 'photos/00001-lake.png': 'x' } }));

test('Play on a list works at the daily limit', () => withFamily()(async (chat) => {
  const pass = await chat.ready();
  await chat.said(pass, 'Show me all playlists');
  await chat.setup({ limit: 0.5, was: PIN, key: undefined, pin: undefined }, pass);
  assert.equal((await chat.ask(pass, 'Hello')).status, 429, 'nothing is left');
  await tapOn(chat, pass, 'Play the playlist Christmas');
  assert.deepEqual(chat.picked().filters, ['Christmas']);
}, { spent: 0.45 }));

test('the AI knows what was played from a list', () => withFamily({ trouble: 'credit' }, { words: 'Until 9.' }, { words: 'Yes.' })(async (chat) => {
  const pass = await chat.ready();
  await chat.said(pass, 'Show me all playlists');
  await tapOn(chat, pass, 'Play the playlist Christmas');
  for (const n of [1, 2]) {
    await chat.said(pass, 'Make it stop at 9');
    const { said } = chat.ai.sent[n].read.turns.at(-1);
    assert.match(said, /^\[[^\]]*tapped Play[^\]]*\]\nPlay the playlist Christmas\. The box: Playing Christmas until 11:00 PM\./);
    assert.match(said, /Make it stop at 9$/);
  }
  await chat.said(pass, 'Thanks');
  assert.ok(!/tapped Play/.test(chat.ai.sent[3].read.turns.at(-1).said));
}));

test('the AI knows of a Play after an answer it declined', () => withFamily({ words: '', end: 'declined' }, { words: 'Until 9.' })(async (chat) => {
  const pass = await chat.ready();
  await chat.said(pass, 'Show me all playlists');
  await tapOn(chat, pass, 'Play the playlist Christmas');
  assert.equal(last(await chat.said(pass, 'Something odd')), 'The AI wouldn\'t answer that one.');
  await chat.said(pass, 'Make it stop at 9');
  assert.match(chat.ai.sent[2].read.turns.at(-1).said, /Playing Christmas until 11:00 PM\./);
}));

// Taps Play once `change` was made to the box, and gives what the box says. The
// TV must go on as it was.
async function playAfter(chat, words, change) {
  const pass = await chat.ready();
  await chat.said(pass);
  await change();
  const on = { filters: ['Christmas'], setAt: chat.clock.day.getTime(), expires: null, orSchedule: false, untilCleared: true };
  rewrite(chat, 'override.json', on);
  const talk = await tapOn(chat, pass, words);
  assert.deepEqual(chat.picked(), on);
  return talk.messages.slice(-2).map((m) => m.text);
}
const rewrite = (chat, file, value) => fs.writeFileSync(path.join(chat.box.root, file), JSON.stringify(value));

test('Play on something that has gone says so', () => withFamily()(async (chat) => {
  assert.deepEqual(await playAfter(chat, 'Play the playlist Family', () => rewrite(chat, 'filters.json', { filters: [] })), ['Play the playlist Family', 'No playlist called Family on the box.']);
}));

test('Play on a photo that no longer fits the TV says so', () => withChat([{ calls: [photosOf('photos/00001-lake.png')] }], async (chat) => {
  const said = await playAfter(chat, 'Play the photo lake.png', () => rewrite(chat, 'screen.json', { orientation: 'landscape' }));
  assert.equal(said[1], 'lake.png is portrait and the TV is landscape, so it wouldn\'t show.');
}, { ...SHAPED, files: { 'photos/00001-lake.png': 'x' } }));

test('Play on a playlist left with nothing to show says so', () => withFamily()(async (chat) => {
  const said = await playAfter(chat, 'Play the playlist Family', () => fs.rmSync(path.join(chat.box.root, 'photos/00001-beach.jpg')));
  assert.equal(said[1], 'Family has nothing to show right now.');
}));

test('a Play the box can\'t write down says so', () => withFamily()(async (chat) => {
  const said = await playAfter(chat, 'Play the playlist Christmas', () => {});
  assert.equal(said[1], 'The box couldn\'t do that.');
  assert.ok(chat.lines.some((l) => /^ERROR: Chat: couldn't play: no room/.test(l)), chat.lines.join('\n'));
}, { writeText: (p, t) => { if (p.endsWith('override.json')) throw new Error('no room'); fs.writeFileSync(p, t); } }));

test('Play leaves what waits for Yes undone', () => withFamily({ calls: [BEACH] }, { words: 'All right.' })(async (chat) => {
  const pass = await chat.ready();
  await chat.said(pass, 'Show me all playlists');
  const { asking } = await chat.said(pass, 'Delete the beach');
  const talk = await tapOn(chat, pass, 'Play the playlist Christmas');
  assert.deepEqual(talk.messages.slice(-3).map((m) => m.text), ['You didn\'t tap Yes, so that wasn\'t done.', 'Play the playlist Christmas', 'Playing Christmas until 11:00 PM.']);
  assert.equal(talk.asking, null);
  refusal(await chat.call('/api/chat/answer', { id: asking.id, yes: true }, pass), 409, 'That was already answered.');
  assert.ok(chat.on('photos/00001-beach.jpg'));
  await chat.said(pass, 'Thanks');
  assert.match(JSON.stringify(chat.results()), /didn't say yes/);
}));

test('Play waits while the box works', () => {
  const { promise, go } = held();
  const steps = [() => ({ calls: [PLAYLISTS] }), async () => { await promise; return { words: 'Done.' }; }];
  return withChat(() => steps.shift()(), async (chat) => {
    const pass = await chat.ready();
    const other = await chat.phone();
    const good = buttonOf(shownIn(await chat.said(pass, 'Show me all playlists'))[0], 'Play the playlist Christmas');
    await chat.ask(other, 'Something slow');
    refusal(await chat.call('/api/chat/tap', good, pass), 409, 'The box is busy with another request. Try again in a moment.');
    assert.equal(chat.picked(), null);
    go();
    await chat.rest(other);
  }, SHAPED);
});

test('Play works in a conversation that is full, and other buttons wait for a new one', () => withChat([{ calls: [PLAYLISTS], used: { in: 60000, kept: 0, reused: 0, out: 1 } }], async (chat) => {
  const { pass, page } = await pageOf(chat);
  assert.equal((await chat.said(pass, 'Show me all playlists')).full, true);
  page.wake();
  await until('the list shows', () => page.listed().some((e) => e.textContent === 'Play'));
  assert.deepEqual(page.listed().filter((e) => e.tag === 'button').map((e) => [e.textContent, e.disabled]), [['Play', false], ['Edit', true], ['Delete', true], ['Play', false], ['Edit', true], ['Turn off', true]]);
  await pressIn(page, 'Play', 1);
  await until('it says so', () => page.listed().some((e) => e.textContent === 'Playing Christmas until 11:00 PM.'));
}, SHAPED));

test('a conversation used only for Play isn\'t idle', () => withFamily()(async (chat) => {
  const pass = await chat.ready();
  const { id } = await chat.said(pass, 'Show me all playlists');
  for (const n of [1, 2]) { chat.clock.ms = n * 50 * 60000; await tapOn(chat, pass, 'Play the playlist Christmas'); }
  assert.equal((await chat.talk(pass)).id, id);
}));

// What the box plays at a time, after a Play. The player has the same words.
const { createScheduler } = require('../logic.js');
function onAt(chat, when) {
  const logic = createScheduler({
    config: require('../config.js'), videoRoot: chat.box.root, log: () => {},
    readText: (p) => { try { return fs.readFileSync(p, 'utf8'); } catch (e) { return null; } },
    writeText: () => {}, removeFile: () => {}, listFolder: (p) => { try { return fs.readdirSync(p); } catch (e) { return null; } },
  });
  return logic.whatToShow(logic.readFilters(), when, {}).status;
}
const KID = { name: 'Halloween kid', anyOf: ['christmas'], except: [], schedule: [{ from: '10-01', to: '10-31' }] };
const CAFE = { name: 'Mochi Cafe', anyOf: [], except: [], websites: [{ url: 'http://tvbox.local:8090/mochi-cafe/' }], schedule: [{ from: '01-01', to: '12-31' }] };
const github = (...filters) => ({ ...SHAPED, files: { 'filters.json': JSON.stringify({ filters: [] }), 'github-filters.json': JSON.stringify({ filters }) } });
const CHRISTMAS = { name: 'Christmas', anyOf: ['christmas'], except: [], schedule: evening };

test('Play from a list ends when the schedule changes', () => withChat([{ calls: [listOf({ name: 'Halloween kid' })] }], async (chat) => {
  at6(chat);
  const pass = await chat.ready();
  await chat.said(pass);
  assert.equal(last(await tapOn(chat, pass, 'Play the playlist Halloween kid')), 'Playing Halloween kid until 11:00 PM.');
  assert.match(onAt(chat, new Date(2026, 11, 28, 22, 59)), /^Halloween kid \(override until the schedule changes at 11:00 PM\)/);
  assert.match(onAt(chat, new Date(2026, 11, 28, 23, 0)), /^black/);
}, github(KID, CHRISTMAS)));

test('Play from a list ends after 12 hours', () => withChat([{ calls: [listOf({ name: 'Christmas' })] }], async (chat) => {
  at6(chat, new Date(2027, 0, 5, 18, 0));
  const pass = await chat.ready();
  await chat.said(pass);
  assert.equal(last(await tapOn(chat, pass, 'Play the playlist Christmas')), 'Playing Christmas until Wed 6:00 AM.');
  assert.match(onAt(chat, new Date(2027, 0, 6, 5, 59)), /^Christmas \(override/);
  assert.match(onAt(chat, new Date(2027, 0, 6, 6, 0)), /^Mochi Cafe/);
}, github(CHRISTMAS, CAFE)));

test('Play from a list still ends when the schedule is edited', () => withChat([{ calls: [listOf({ name: 'Halloween kid' })] }], async (chat) => {
  at6(chat);
  const pass = await chat.ready();
  await chat.said(pass);
  await tapOn(chat, pass, 'Play the playlist Halloween kid');
  rewrite(chat, 'github-filters-off.json', { off: ['Christmas'] });
  assert.match(onAt(chat, new Date(2026, 11, 28, 23, 30)), /^Halloween kid \(override until Tue 6:00 AM\)/);
  assert.match(onAt(chat, new Date(2026, 11, 29, 6, 0)), /^Mochi Cafe/);
}, github(KID, CHRISTMAS, CAFE)));

const pressIn = (page, text, n = 0) => { const b = page.listed().filter((e) => e.tag === 'button' && e.textContent === text)[n]; assert.ok(b, text); return b.disabled ? undefined : b.onclick(); };

test('the page draws a list, and sends its taps', () => withChat([{ words: 'Here.', calls: [PLAYLISTS] }], async (chat) => {
  const { pass, page } = await pageOf(chat);
  await chat.said(pass, 'Show me all playlists');
  page.wake();
  await until('the list shows', () => page.listed().some((e) => e.textContent === 'Playing now'));
  const texts = page.listed().map((e) => e.textContent);
  for (const t of ['Here.', 'Playlists', 'As of 6:00 PM', 'Family', 'Family photos', 'Christmas']) assert.ok(texts.includes(t), t);
  assert.deepEqual(page.listed().filter((e) => e.tag === 'button').map((e) => [e.textContent, /danger/.test(e.className)]), [['Play', false], ['Edit', false], ['Delete', true], ['Play', false], ['Edit', false], ['Turn off', false]]);
  assert.equal(page.went.at(-1).className, 'm ai list', 'a list is read from its top');
  await pressIn(page, 'Play', 1);
  await until('the answer shows', () => page.listed().some((e) => e.textContent === 'Playing Christmas until 11:00 PM.'));
  assert.ok(page.listed().some((e) => e.textContent === 'Play the playlist Christmas'));
}, SHAPED));

test('a list isn\'t lost over a reload', () => withChat([{ calls: [PLAYLISTS] }, { words: 'Christmas is off.' }], async (chat) => {
  const { pass, page } = await pageOf(chat);
  await chat.said(pass, 'Show me all playlists');
  const again = openPage((await chat.call('/chat')).bytes.toString(), chat.box, { storage: page.storage });
  await until('the list shows', () => again.listed().some((e) => e.textContent === 'Family'));
  await pressIn(again, 'Turn off');
  await until('the answer shows', () => again.listed().some((e) => e.textContent === 'Christmas is off.'));
  assert.match(chat.ai.sent[1].read.turns.at(-1).said, /Turn off the playlist Christmas$/);
}));

test('a list\'s words are never HTML', () => {
  const odd = '<img src=x onerror=alert(1)>';
  return withChat([{ words: odd, calls: [['show_list', { title: odd, of: 'playlists', items: [{ name: odd, about: odd, note: odd }] }]] }], async (chat) => {
    const { pass, page } = await pageOf(chat);
    await chat.said(pass);
    page.wake();
    await until('the list shows', () => page.listed().some((e) => e.textContent === 'Edit'));
    assert.equal(page.listed().filter((e) => e.textContent === odd).length, 5);
    assert.ok(page.listed().every((e) => !['img', 'script', 'canvas', 'b'].includes(e.tag) && e.innerHTML === undefined));
  }, { files: { 'filters.json': JSON.stringify({ filters: [{ ...FAMILY, name: odd }] }) } });
});

test('a list of photos shows small pictures', () => {
  const three = photosOf('photos/00001-beach.jpg', 'photos/00002-cake.jpg', 'christmas/tree.mp4');
  return withChat([{ calls: [three] }], async (chat) => {
    let going = 0;
    let most = 0;
    const got = [];
    const { pass, page } = await pageOf(chat, {
      fetch_: async (at, options) => {
        if (!at.includes('/api/uploads/picture')) return fetch(at, options);
        most = Math.max(most, ++going);
        got.push(decodeURIComponent(at.split('name=')[1]));
        await new Promise((r) => setTimeout(r, 10));
        const r = got.length === 1 ? new Response('{}', { status: 503 }) : at.includes('cake') ? new Response('{}', { status: 500 }) : await fetch(at, options);
        going -= 1;
        return r;
      },
    });
    await chat.said(pass);
    page.wake();
    await until('all were asked for', () => got.length === 4 && !going);
    await until('two show', () => page.listed().filter((e) => e.tag === 'canvas').length === 2);
    assert.equal(most, 1);
    assert.deepEqual(got, ['00001-beach.jpg', '00001-beach.jpg', '00002-cake.jpg', 'christmas/tree.mp4'], 'a busy box is asked once more');
    assert.ok(page.listed().some((e) => e.textContent === 'cake.jpg'), 'the rest of the list stays');
  });
});

test('a list\'s buttons wait while the box works', () => {
  let go;
  const held = new Promise((r) => { go = r; });
  const steps = [() => ({ calls: [PLAYLISTS] }), async () => { await held; return { words: 'Done.' }; }];
  return withChat(() => steps.shift()(), async (chat) => {
    const { pass, page } = await pageOf(chat);
    await chat.said(pass, 'Show me all playlists');
    page.wake();
    const off = () => page.listed().filter((e) => e.tag === 'button').map((e) => e.disabled);
    await until('the list shows', () => off().length === 6);
    assert.deepEqual(off(), Array(6).fill(false));
    const good = buttonOf(shownIn(await chat.talk(pass))[0], 'Turn off the playlist Christmas');
    await chat.ask(pass, 'Something slow');
    page.wake();
    await until('they are off', () => off().every(Boolean));
    const r = await chat.call('/api/chat/tap', good, pass);
    assert.deepEqual([r.status, r.json.error], [409, 'The box is busy with another request. Try again in a moment.']);
    go();
    await chat.rest(pass);
    await until('they are on again', () => off().every((d) => !d));
  }, SHAPED);
});

test('a tap on a list doesn\'t lose an open form', () => withChat([{ calls: [PLAYLISTS] }, { calls: [formOf([NAME])] }, { words: 'Saved.' }], async (chat) => {
  const { pass, page } = await pageOf(chat);
  await chat.said(pass, 'Show me all playlists');
  const good = buttonOf(shownIn(await chat.talk(pass))[0], 'Play the playlist Christmas');
  await chat.said(pass, 'Change the name');
  page.wake();
  await until('the form shows', () => !page.$('form').hidden);
  assert.ok(page.listed().filter((e) => e.tag === 'button').every((e) => e.disabled));
  const r = await chat.call('/api/chat/tap', good, pass);
  assert.deepEqual([r.status, r.json.error], [409, 'Finish the form first, or tap Not now.']);
  assert.ok((await chat.talk(pass)).form, 'it is still there');
  await page.tap('notnow');
  assert.ok(page.listed().filter((e) => e.tag === 'button').every((e) => !e.disabled));
}, SHAPED));

test('a double tap on a list asks once', () => withChat([{ calls: [PLAYLISTS] }], async (chat) => {
  const taps = [];
  const { pass, page } = await pageOf(chat, { fetch_: (at, options) => { if (at.endsWith('/tap')) taps.push(at); return fetch(at, options); } });
  await chat.said(pass, 'Show me all playlists');
  page.wake();
  await until('the list shows', () => page.listed().some((e) => e.textContent === 'Play'));
  const b = page.listed().find((e) => e.tag === 'button' && e.textContent === 'Play');
  const one = b.onclick();
  assert.equal(b.disabled, true);
  await Promise.all([one, b.onclick()]);
  assert.equal(taps.length, 1);
}, SHAPED));

test('a list may be the last answer there is room for', () => {
  let n = 0;
  return withChat(() => (++n < 15 ? { calls: [SEE] } : { calls: [PLAYLISTS] }), async (chat) => {
    const talk = await chat.said(await chat.ready(), 'Show me all playlists');
    assert.equal(chat.ai.sent.length, 15);
    assert.ok(talk.messages.at(-1).list);
  });
});

test('a bad list as the last answer there is room for ends there', () => {
  let n = 0;
  return withChat(() => (++n < 15 ? { calls: [SEE] } : { calls: [listOf()] }), async (chat) => {
    const talk = await chat.said(await chat.ready(), 'Show me all playlists');
    assert.equal(chat.ai.sent.length, 15);
    assert.match(last(talk), /^That took too many steps/);
  });
});

test('a list after a Yes has the words that came with it', () => withChat([{ words: 'The rest are below.', calls: [BEACH, PLAYLISTS] }, { words: 'Next.' }], async (chat) => {
  const pass = await chat.ready();
  await chat.said(pass, 'Delete the beach and show me the rest');
  const talk = await chat.answer(pass, true);
  assert.deepEqual([talk.messages.at(-1).text, Boolean(talk.messages.at(-1).list), chat.ai.sent.length], ['The rest are below.', true, 1]);
  await chat.said(pass, 'And now?');
  assert.equal(chat.results(1).length, 2, 'both results go with the next question');
}));

test('the words go with the first list that is shown', () => withChat([{ words: 'Here.', calls: [listOf(), PLAYLISTS, PLAYLISTS] }, { words: 'Done.' }], async (chat) => {
  const talk = await chat.said(await chat.ready(), 'Show me');
  assert.deepEqual(talk.messages.filter((m) => m.list).map((m) => m.text), ['Here.', '']);
}));

test('an earlier picture doesn\'t move the page off a list', () => withChat([{ calls: [SEE] }, { calls: [PLAYLISTS] }], async (chat) => {
  const { pass, page } = await pageOf(chat);
  await chat.said(pass, 'What is on, and what is there?');
  page.wake();
  await until('the picture and the list show', () => ['Family'].every((t) => page.listed().some((e) => e.textContent === t)) && page.listed().some((e) => e.tag === 'canvas' && e.width));
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(page.went.at(-1).className, 'm ai list');
}));

test('a list and its taps can be looked back at', () => withChat([{ calls: [PLAYLISTS] }], async (chat) => {
  const pass = await chat.ready();
  await chat.said(pass, 'Show me all playlists');
  await tapOn(chat, pass, 'Play the playlist Family');
  const read = readAll(chat);
  assert.ok(read.includes('Box showed a list: Playlists: Family, Christmas'), read);
  assert.ok(read.includes('Person tapped: Play the playlist Family'), read);
  assert.ok(read.includes('Box: Playing Family until 11:00 PM.'), read);
}, SHAPED));

(async () => {
  const only = process.argv[2];
  for (const [name, fn] of tests.filter(([n]) => !only || n.includes(only))) {
    try { await fn(); passed++; } catch (e) { console.error('FAIL: ' + name + '\n  ' + (e.stack || e.message).split('\n').slice(0, 12).join('\n  ')); process.exitCode = 1; }
  }
  console.log(passed + ' passed' + (process.exitCode ? ', some FAILED' : ''));
})();
