// A box with a chat and a stand-in AI behind it, and what the chat's tests ask
// that AI for, for chat.test.js and the chat-app-*.test.js files. Not a test itself.
'use strict';
const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const http = require('http');
const path = require('path');
const { withBox } = require('./hosted_page.js');
const { standIn } = require('./chat_companies.js');
const { chatAdapters } = require('../website.js');
const forms = require('../form.js');

const PROVIDERS = chatAdapters(() => {});
const [ANTHROPIC, OPENAI] = PROVIDERS;
const OPUS = ANTHROPIC.models.find((m) => m.id === 'claude-opus-5-6'); // whose prices the sums below are in
// What the AI answers when it is asked for suggestions, and whether it is.
const made = (suggestions, more) => ({ calls: [['show_suggestions', { suggestions }]], ...more });
const isForSuggestions = (read) => read.tools.some((t) => t.name === 'show_suggestions');
// What it answers when it is given a photo to read, by the fields' labels, and whether it is.
const isForPhoto = (read) => read.tools.some((t) => t.name === 'fill_in');
const readOn = (values, more) => (read) => {
  const fields = Object.entries(read.tools[0].input.properties);
  const idOf = (label) => { const [id] = fields.find(([, f]) => f.description.startsWith(label + ': ')) || [label]; return id; };
  return { calls: [['fill_in', Object.fromEntries(Object.entries(values).map(([label, v]) => [idOf(label), v]))]], ...more };
};
const KEY = 'sk-ant-test-1234';
const PIN = '482913'; // for the chat's settings
const FREE = { in: 0, kept: 0, reused: 0, out: 0 };
const newPass = () => crypto.randomBytes(32).toString('hex'); // a phone's own number
const evening = [{ from: '12-01', to: '12-31', times: [{ start: '17:00', stop: '23:00' }] }];
const FAMILY = { name: 'Family', items: ['photos/00001-beach.jpg'], schedule: evening };

const FILES = {
  'chat-pin': PIN + '\n',
  'christmas/tree.mp4': 'x', 'photos/00001-beach.jpg': 'x', 'photos/00002-cake.jpg': 'x', status: 'Christmas\n',
  'filters.json': JSON.stringify({ filters: [FAMILY] }),
  'github-filters.json': JSON.stringify({ filters: [{ name: 'Christmas', anyOf: ['christmas'], except: [], schedule: evening }] }),
};

const MONDAY = '2026-12-21';
const MINUTE = 60000;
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
  const opening = []; // the box's own forms the AI is to open next: see chat.opens()
  const ai = standIn((read, one) => (opening.length && / Open it$|\nOpen it$/.test(read.turns.at(-1).said || '') ? { calls: [opening.shift()], used: FREE } : list ? list.shift() || { words: 'Done.' } : steps(read, one)), { check });
  let gone = 0; // of the minutes in later()
  const clock = { ms: 0, day: new Date(2026, 11, 21, 18, 0) };
  const waits = []; // what was waited for: { ms, over() }
  const timers = []; // what the chat does every so often: { ms, work() }
  const wait = (ms, signal) => new Promise((resolve, reject) => {
    const w = { ms, over: resolve };
    waits.push(w);
    if (signal) signal.addEventListener('abort', () => { w.stopped = true; reject(new Error('stopped')); });
    if (ms < 30000) resolve();
  });
  const given = Object.assign({}, FILES, spent === undefined ? {} : { 'chat-spent.json': JSON.stringify({ [MONDAY]: spent }) }, files);
  await withBox(async (box) => {
    const keptIn = path.join(box.root, 'chat-log');
    const keptNow = () => new Map((fs.existsSync(keptIn) ? fs.readdirSync(keptIn) : []).map((f) => [path.join(keptIn, f), fs.readFileSync(path.join(keptIn, f), 'utf8')]));
    const chat = {
      box, ai, lines, waits, clock, timers,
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
      // What the key screen sends.
      setup: (body = {}, pass = newPass()) => chat.call('/api/chat/setup', Object.assign({ provider: 'anthropic', pin: PIN, key: KEY }, body), pass),
      // Has the AI open one of the box's own forms on that phone: `call` is the
      // tool and its arguments. Nothing of it counts in what the test looks at:
      // what was sent, spent, logged and kept. What ask() answered, when it is refused.
      opens: async (pass, call) => {
        const [logged, kept] = [lines.length, keptNow()];
        opening.push(call);
        const r = await chat.ask(pass, 'Open it');
        if (r.status !== 202) { opening.pop(); return r; }
        await chat.rest(pass);
        ai.sent.splice(ai.sent.findIndex((s) => /Open it$/.test(s.read.turns.at(-1).said || '')), 1);
        lines.splice(logged, lines.length - logged);
        for (const file of keptNow().keys()) kept.has(file) ? fs.writeFileSync(file, kept.get(file)) : fs.rmSync(file);
        return r;
      },
      // The settings' form on that phone, filled in with `body` and the PIN:
      // gives what Save sends. `pin` in it is another one.
      settings: async (body = {}, pass = newPass(), show = 'settings') => {
        const r = await chat.opens(pass, ['change_settings', { show }]);
        assert.equal(r.status, 202, JSON.stringify(r.json));
        const form = await formNow(chat, pass);
        const { provider, model, ...values } = body;
        return (more = {}) => chat.call('/api/chat/form', { id: form.id, message: form.message('save', Object.assign({ pin: PIN }, show === 'settings' ? { key: '' } : {}, model ? { model: [(provider || 'anthropic') + '/' + model] } : {}, values, more)) }, pass);
      },
      // Changes only what is given, as a person does in the form.
      change: async (body, pass) => {
        const mine = pass || newPass();
        const r = await (await chat.settings(body, mine))();
        if (!pass) await chat.call('/api/chat/again', {}, mine);
        return r;
      },
      takeOff: async (pass = newPass()) => (await chat.settings({}, pass, 'take_off'))(),
      // Sets it up, and gives the phone's number.
      ready: async ({ provider = 'anthropic', key = KEY, ...rest } = {}) => {
        const pass = newPass();
        const r = await chat.setup({ provider, key }, pass);
        assert.equal(r.status, 200, r.status + ' ' + r.bytes);
        if (Object.keys(rest).length) assert.equal((await chat.change(Object.assign({ provider }, rest))).status, 200);
        return pass;
      },
      phone: newPass,
      // So many minutes go by, and whatever the chat does every so many is done.
      later: async (minutes) => {
        for (let i = 0; i < minutes; i++) {
          clock.ms += MINUTE;
          clock.day = new Date(clock.day.getTime() + MINUTE);
          gone += MINUTE;
          for (const t of timers) if (gone % t.ms === 0) await t.work();
        }
      },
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
    chat: Object.assign(offered ? { fetch: ai.fetch } : { adapters: chatAdapters(ai.fetch) }, { wait, tick: () => clock.ms, every: (ms, work) => { timers.push({ ms, work }); } }, forChat),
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

const CAKE = ['remove_uploads', { names: ['photos/00002-cake.jpg'] }];
const filterNamed = (chat, name) => JSON.parse(chat.text('filters.json')).filters.find((f) => f.name === name);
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

const mcpUse = async (chat, name, args) => (await chat.call('/mcp', { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } })).json.result;
const CHANGE = ['change_page_data', { name: 'cafe', file: 'beans.json', changes: [{ at: ['regular', 'name'], was: 'Milano', now: 'Hologram' }, { at: ['regular', 'grind'], was: 11, now: 11.5 }] }];
const beansOf = (chat) => JSON.parse(chat.box.file('cafe/beans.json')).regular;
const withCafe = (chat) => chat.box.page('cafe', { 'beans.json': JSON.stringify(BEANS) });
const STARTS = { id: 'starts', component: 'DateTimeInput', label: 'Starts', path: '/starts' };
const STOPS = { id: 'stops', component: 'DateTimeInput', label: 'Stops', path: '/stops' };
const FIRST_DAY = { id: 'first', component: 'DayPicker', label: 'First day', path: '/first' };
const TWO_PHOTOS = formOf(['Regular', 'Decaf'].map((label) => ({ id: label, component: 'PhotoPicker', label, path: '/' + label })));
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
const TOO_BIG = 'Too big: a video here can be at most 200 MB.';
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

// What an AI reads in get_playlists before it changes one.
const versionIn = (read) => JSON.parse(read.turns.at(-1).results.at(-1).parts[0].text || read.turns.at(-1).results.at(-1).parts[0]).version;

const PICK = { id: 'have', component: 'MediaPicker', label: 'In this playlist', path: '/have', playlist: 'Family' };
const PICK_BOX = { files: { 'photos/00003-party.mp4': 'x' } };

// What the AI was told was filled in, by the parts' paths.
const toldOf = (chat) => JSON.parse(/filled in: (\{.*\})/.exec(chat.results()[0].parts[0])[1]).values;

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

module.exports = {
  PROVIDERS, ANTHROPIC, OPENAI, OPUS, KEY, PIN, newPass, evening, FAMILY, FILES, MONDAY, BEACH, SEE, BEACH_ASK, withChat, until, words, last, refusal, held,
  CAKE, filterNamed, text, button, formOf, NAME, GRIND, BAG, COFFEE, BEANS, JPEG, formNow, mcpUse, CHANGE, beansOf, withCafe, STARTS, STOPS, FIRST_DAY,
  TWO_PHOTOS, PICTURES, PARTY, MB, filesDir, waiting, uploads, sendFile, CLIP, TOO_BIG, FAMILY_ITEM, CHRISTMAS_ITEM, listOf, PLAYLISTS, photosOf,
  SHAPED, shownIn, buttonOf, tapOn, versionIn, PICK, PICK_BOX, toldOf, BEACH_AT, CAKE_AT, boxOf, TOGO, removing, ASKS, without, made, isForSuggestions, isForPhoto, readOn,
};
