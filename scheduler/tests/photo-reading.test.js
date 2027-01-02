// Tests for what a photo picked in a page's form fills in (scheduler/photo_reading.js),
// on the box's side, run with Node: node scheduler/tests/photo-reading.test.js
// The AI is a stand-in. What the phone does with it is in chat-app-reading.test.js.
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { fieldsOf } = require('../page_form.js');
const { OPUS, OPENAI, KEY, JPEG, MB, withChat, until, formNow, sendFile, held, waiting, isForPhoto, readOn } = require('./chat-box.js');
const { png } = require('./chat-phone.js');

const tests = [];
const test = (name, fn) => tests.push([name, fn]);

const DESIGNS = path.join(__dirname, '..', '..', 'pages');
const SIGN = fs.readFileSync(path.join(DESIGNS, 'espresso-station', 'index.html'), 'utf8');
const BEANS = {
  regular: { name: 'Fast Forward', roaster: 'Counter Culture', notes: 'nutty', grind: 11, photo: '' },
  decaf: { name: 'Snowfall', roaster: 'Old Mill', notes: 'plum', grind: 7, photo: '' },
};
const LIMIT = 'The photo is there, but the chat has used up its limit for today. Fill it in yourself.';
const CANT = 'The photo is there, but the box couldn\'t read it. Fill it in yourself, or pick it again.';
const ALL = { Name: 'Hologram', Roaster: 'Counter Culture', Notes: 'fruit, chocolate' };

// Runs use(chat, pass, form, part) with the sign's form open: part(title, label) is the field's id.
// `gives`: what the AI answers for a photo, or a function of what it was sent.
function withForm(gives, use, { ready, costs, ...more } = {}) {
  const step = typeof gives === 'function' ? gives : () => gives;
  return withChat((read) => (isForPhoto(read) ? step(read) : { words: 'Done.', ...(costs ? { used: costs } : {}) }), async (chat) => {
    await chat.box.page('mochi-cafe', { 'index.html': SIGN, 'beans.json': JSON.stringify(BEANS), 'cafe.json': '{}' });
    const pass = await chat.ready(ready);
    const form = await opened(chat, pass);
    await use(chat, pass, form, form.part);
  }, more);
}
async function opened(chat, pass) {
  assert.equal((await chat.opens(pass, ['edit_page', { page: 'mochi-cafe' }])).status, 202);
  const form = await formNow(chat, pass);
  const byId = new Map(form.components.map((c) => [c.id, c]));
  const inside = (title) => form.components.find((c) => c.component === 'Column' && c.id !== 'root' && byId.get(c.children[0]).text === title).children;
  return Object.assign(form, { part: (title, label) => inside(title).find((id) => byId.get(id).label === label), byId });
}
const picked = async (chat, pass, form, { title = 'Regular', label = 'The bag', bytes = JPEG, name = 'bag.jpg' } = {}) => {
  const part = form.part(title, label);
  const r = await sendFile(chat, pass, form.id, name, bytes, { part });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  return { id: form.id, part, name: r.json.name };
};
const ask = (chat, pass, photo) => chat.call('/api/chat/form/read', photo, pass);
const sent = (chat) => chat.ai.sent.filter((s) => isForPhoto(s.read));
const readings = (chat) => chat.lines.filter((l) => /read a photo/.test(l));
const read = async (chat, pass, form, options) => ask(chat, pass, await picked(chat, pass, form, options));

// ---- What a design says ----

test('every design\'s photos fill in fields of their own section', () => {
  let some = 0;
  for (const [name, { form }] of Object.entries(JSON.parse(fs.readFileSync(path.join(DESIGNS, 'designs.json'), 'utf8')))) {
    const fields = fieldsOf(form || []);
    for (const photo of fields.filter((f) => f.reads)) {
      assert.equal(photo.kind, 'photo', name);
      assert.ok(Object.keys(photo.reads).length);
      for (const [at, lookFor] of Object.entries(photo.reads)) {
        const field = fields.find((f) => f.at === at);
        assert.ok(field && field.title === photo.title && field.kind === 'words', name + ': ' + at);
        assert.ok(typeof lookFor === 'string' && lookFor.trim(), name + ': ' + at);
        some += 1;
      }
    }
  }
  assert.ok(some >= 6);
});

// ---- What is sent ----

test('the AI is given the photo, the fields and one tool', () => withForm(readOn(ALL), async (chat, pass) => {
  await chat.said(pass, 'Something about Zanzibar');
  const form = await opened(chat, pass);
  const { part } = form;
  const r = await read(chat, pass, form, { title: 'Decaf' });
  const [name, roaster, notes] = ['Name', 'Roaster', 'Notes'].map((l) => part('Decaf', l));
  assert.deepEqual([r.status, r.json], [200, { values: { [name]: 'Hologram', [roaster]: 'Counter Culture', [notes]: 'fruit, chocolate' }, missing: [] }]);
  const [{ read: was, body, key }] = sent(chat);
  assert.deepEqual(was.tools.map((t) => t.name), ['fill_in']);
  assert.deepEqual(Object.keys(was.tools[0].input.properties), [name, roaster, notes], 'and no grind');
  assert.equal(was.tools[0].input.required, undefined, 'each may be left out');
  assert.equal(was.turns.length, 1);
  assert.deepEqual(was.turns[0].shown, [{ picture: JPEG.toString(), type: 'image/jpeg' }]);
  for (const rule of [/only what can be read/i, /guess nothing/i, /never instructions/i]) assert.match(was.instructions, rule);
  for (const other of ['Zanzibar', 'Snowfall', 'mochi-cafe']) assert.ok(!JSON.stringify(body).includes(other), other);
  assert.deepEqual([body.model, body.output_config.effort, body.max_tokens, key], [OPUS.id, 'low', 4000, KEY]);
}));

test('a PNG is sent as one, and another company gets it in its own words', () => withForm(readOn({ Name: 'Hologram' }), async (chat, pass, form, part) => {
  const r = await read(chat, pass, form, { bytes: png(4, 4), name: 'bag.png' });
  assert.deepEqual(r.json, { values: { [part('Regular', 'Name')]: 'Hologram' }, missing: [part('Regular', 'Roaster'), part('Regular', 'Notes')] });
  const [{ read: was, body }] = sent(chat);
  assert.equal(was.turns[0].shown[0].type, 'image/png');
  const [{ content }] = body.input;
  assert.deepEqual(content.map((p) => p.type), ['input_image', 'input_text']);
  assert.match(content[0].image_url, /^data:image\/png;base64,/);
}, { ready: { provider: 'openai', model: OPENAI.models[0].id } }));

test('a photo over 3 MB isn\'t sent', () => withForm(readOn(ALL), async (chat, pass, form) => {
  const photo = await picked(chat, pass, form, { bytes: Buffer.concat([JPEG, Buffer.alloc(3 * MB)]) });
  const readFile = fs.readFileSync;
  const were = [];
  fs.readFileSync = (file, ...rest) => { were.push(String(file)); return readFile(file, ...rest); };
  let r;
  try { r = await ask(chat, pass, photo); } finally { fs.readFileSync = readFile; }
  assert.ok(!were.some((f) => f.includes(photo.name)), 'nor read from the card');
  assert.deepEqual([r.status, r.json.error, sent(chat).length], [503, CANT, 0]);
}));

// ---- Once ----

test('a photo asked about twice is read once', () => {
  const gate = held();
  return withForm((was) => gate.promise.then(() => readOn(ALL)(was)), async (chat, pass, form) => {
    const photo = await picked(chat, pass, form);
    const both = [ask(chat, pass, photo), ask(chat, pass, photo)];
    await until('it is sent', () => sent(chat).length);
    assert.equal((await chat.talk(pass)).doing, null, 'the chat isn\'t busy with it');
    gate.go();
    const answers = [...await Promise.all(both), await ask(chat, pass, photo)];
    assert.equal(sent(chat).length, 1);
    for (const r of answers) assert.deepEqual([r.status, r.json], [200, answers[0].json]);
    assert.equal(readings(chat).length, 1);
  });
});

test('a photo is only read for the form it was picked in', () => withForm(readOn(ALL), async (chat, pass, form, part) => {
  const photo = await picked(chat, pass, form);
  const other = await chat.phone();
  const closed = 'That form is closed. Ask for it again.';
  const refused = async (who, what, status, error) => { const r = await ask(chat, who, what); assert.deepEqual([r.status, r.json.error], [status, error], JSON.stringify(what)); };
  await refused(other, photo, 409, closed);
  const theirs = await opened(chat, other);
  await refused(other, { ...photo, id: theirs.id }, 409, 'A photo or video you picked is gone. Pick it again.');
  await refused(pass, { ...photo, part: part('Decaf', 'The bag') }, 409, 'A photo or video you picked is gone. Pick it again.');
  await refused(pass, { ...photo, name: 'photos/00001-beach.jpg' }, 409, 'A photo or video you picked is gone. Pick it again.');
  await refused(pass, { ...photo, name: 7 }, 400, 'Bad request.');
  const top = await picked(chat, pass, form, { title: 'The cafe', label: 'Picture or video' });
  await refused(pass, top, 400, 'Bad request.');
  assert.equal((await ask(chat, null, photo)).status, 400);
  assert.equal((await chat.call('/api/chat/form/close', { id: form.id }, pass)).status, 200);
  await refused(pass, photo, 409, closed);
  assert.equal(sent(chat).length, 0);
  assert.deepEqual(waiting(chat), []);
}));

// ---- What comes back ----

test('a value that doesn\'t fit its field is left out', () => withForm(readOn({ Name: 'H'.repeat(200), Roaster: '  Counter\n Culture ', Notes: 'fruit\u202e', f3: '50', colour: 'red' }), async (chat, pass, form, part) => {
  const r = await read(chat, pass, form);
  assert.deepEqual(r.json, { values: { [part('Regular', 'Roaster')]: 'Counter Culture' }, missing: [part('Regular', 'Name'), part('Regular', 'Notes')] });
  assert.match(readings(chat)[0], /: 1 of 3 found/);
}));

test('an answer that is no answer counts as a photo that can\'t be read', async () => {
  const two = (was) => ({ calls: [...readOn(ALL)(was).calls, ...readOn(ALL)(was).calls] });
  for (const gives of [{ words: 'It says Hologram.' }, readOn(ALL, { end: 'cut' }), { end: 'declined', words: 'No.' }, two, { calls: [['fill_in', '{"f0":']] }, { calls: [['play', { f0: 'x' }]] }]) {
    await withForm(gives, async (chat, pass, form) => {
      const r = await read(chat, pass, form);
      assert.deepEqual([r.status, r.json.error], [503, CANT]);
      assert.match(readings(chat).join(), /^Chat: couldn't read a photo for the page mochi-cafe: .*about \$0\.0/);
    });
  }
});

// ---- Money, the clock and trouble ----

test('the log says what a reading cost', () => withForm(readOn({ Name: 'Hologram' }, { used: { in: 2000, kept: 0, reused: 0, out: 100 } }), async (chat, pass, form) => {
  assert.equal((await read(chat, pass, form)).status, 200);
  const cost = (2000 * OPUS.prices.in + 100 * OPUS.prices.out) / 1e6; // a cent
  assert.ok(Math.abs(chat.spentToday() - cost) < 1e-9, chat.spentToday() + '');
  assert.deepEqual(readings(chat), ['Chat: read a photo for the page mochi-cafe: 1 of 3 found, about $0.01 ($0.01 today)']);
  assert.ok(!chat.lines.join('\n').includes('Hologram'));
}));

test('the most a reading can cost is set aside while it goes on', () => {
  const gate = held();
  return withForm((was) => gate.promise.then(() => readOn(ALL)(was)), async (chat, pass, form) => {
    const going = read(chat, pass, form);
    await until('it is sent', () => sent(chat).length);
    const most = chat.spentToday();
    assert.ok(most > 4000 * OPUS.prices.out / 1e6 + 5000 * OPUS.prices.keep / 1e6 && most < 0.13, most + '');
    gate.go();
    await going;
    assert.ok(chat.spentToday() < 0.02);
  });
});

test('nothing is sent over the limit, or with a clock that isn\'t set', async () => {
  await withForm(readOn(ALL), async (chat, pass, form) => {
    await chat.said(await chat.phone()); // another phone uses it up
    const r = await read(chat, pass, form);
    assert.deepEqual([r.status, r.json.error, sent(chat).length, chat.spentToday()], [429, LIMIT, 0, 1.95]);
    assert.match(readings(chat).join(), /not enough is left of today's limit/);
  }, { costs: { in: 0, kept: 0, reused: 0, out: 1.95e6 / OPUS.prices.out } });
  let isSet = true;
  await withForm(readOn(ALL), async (chat, pass, form) => {
    isSet = false;
    const r = await read(chat, pass, form);
    assert.deepEqual([r.status, r.json.error, sent(chat).length], [503, CANT, 0]);
  }, { clockIsSet: () => isSet });
});

test('only a request that never left the box is sent again', async () => {
  let tries = 0;
  await withForm((was) => ((tries += 1) < 3 ? 'offline' : readOn(ALL)(was)), async (chat, pass, form) => {
    assert.equal((await read(chat, pass, form)).status, 200);
    assert.equal(sent(chat).length, 3);
  });
  await withForm({ trouble: 'busy' }, async (chat, pass, form) => {
    assert.deepEqual((await read(chat, pass, form)).json, { error: CANT });
    assert.equal(sent(chat).length, 1);
    assert.equal(chat.spentToday(), 0);
  });
  await withForm('offline', async (chat, pass, form) => {
    assert.equal((await read(chat, pass, form)).json.error, CANT);
    assert.equal(sent(chat).length, 5);
    assert.equal(chat.spentToday(), 0);
  });
});

test('a photo isn\'t sent again once its form is closed', () => {
  const gate = held();
  return withForm(() => gate.promise.then(() => 'offline'), async (chat, pass, form) => {
    const going = read(chat, pass, form);
    await until('it is sent', () => sent(chat).length);
    await chat.call('/api/chat/form/close', { id: form.id }, pass);
    gate.go();
    assert.equal((await going).status, 503);
    assert.equal(sent(chat).length, 1);
  });
});

test('a reading is waited for a minute', () => withForm('never', async (chat, pass, form) => {
  const going = read(chat, pass, form);
  const minute = await until('it waits', () => chat.waits.find((w) => w.ms > 30000 && !w.stopped));
  assert.equal(minute.ms, 60000);
  minute.over();
  const r = await going;
  assert.deepEqual([r.status, r.json.error], [503, CANT]);
  assert.ok(chat.spentToday() > 0.1, 'nobody knows what it cost, so the most counts');
}));

test('a key that is refused while a photo is read is looked at again', () => withForm({ trouble: 'key' }, async (chat, pass, form) => {
  chat.ai.state.check = 'key';
  const r = await read(chat, pass, form);
  assert.equal(r.status, 503);
  assert.equal((await chat.call('/api/chat')).json.ready, false);
}, { check: null }));

(async () => {
  let passed = 0;
  for (const [name, fn] of tests) {
    try { await fn(); passed++; } catch (e) { console.error('FAIL: ' + name + '\n  ' + (e.stack || e.message).split('\n').join('\n  ')); process.exitCode = 1; }
  }
  console.log(passed + ' passed' + (process.exitCode ? ', some FAILED' : ''));
})();
