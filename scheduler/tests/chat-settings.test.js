// Tests for the chat's settings (scheduler/chat-settings.js), their PIN and the
// key screen, run with Node: node scheduler/tests/chat-settings.test.js
// What a phone draws of them is in chat-app-settings.test.js.
'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createPin, makePin } = require('../chat-settings.js');
const { lastAsked } = require('../chat-log.js');
const { withChat, until, words, last, refusal, formNow, held, isForSuggestions, made, OPUS, KEY, PIN, OPENAI, ANTHROPIC, text } = require('./chat-box.js');

let passed = 0;
const tests = [];
function test(name, fn) { tests.push([name, fn]); }

const OTHER = 'sk-ant-other-5678';
const HAIKU = ANTHROPIC.models.find((m) => m.id.includes('haiku'));
const WRONG = 'That isn\'t the PIN. The box\'s owner has it.';
const NO_PIN = 'This box has no PIN that can be used. Run setup on it again.';
const NOT_TAKEN = 'Anthropic didn\'t accept that key. Copy it again, all of it.';
const REFUSED = 'Anthropic no longer accepts the box\'s key.';
const SETTINGS = { calls: [['change_settings', {}]] };
const setupIn = (chat) => { const { since, ...setup } = JSON.parse(chat.text('chat.json')); return setup; };
const keptText = (chat) => { const at = path.join(chat.box.root, 'chat-log'); return fs.readdirSync(at).map((f) => fs.readFileSync(path.join(at, f), 'utf8')).join(''); };
const stand = async (chat) => (await chat.call('/api/chat')).json;
const part = (form, label) => form.components.find((c) => c.label === label);
const wait = (chat, minutes) => { chat.clock.ms += minutes * 60000; };
// A box whose company refused the key that is saved, as a question found out.
async function refuseKey(chat, pass) {
  chat.ai.state.check = 'key';
  assert.equal((await chat.ask(pass, 'Hello')).status, 202);
  await until('the key screen is back', async () => !(await stand(chat)).ready);
}
const BAD = { trouble: 'key' };
// A box whose log can be read at /api/log and by read_log, as on a real one.
const logged = [];
const LOGGED = { log: (l) => logged.push(l), readTail: () => logged.join('\n') + '\n' };

// ---- The form ----

test('the settings are shown as a form', () => withChat([SETTINGS], async (chat) => {
  const pass = await chat.ready({ limit: 5 });
  await chat.said(pass, 'Change the model');
  const { createSurface } = (await chat.talk(pass)).form;
  const form = await formNow(chat, pass);
  const at = (label) => { const c = part(form, label); return c.value ? createSurface.dataModel[c.value['@path'].slice(1)] : undefined; };
  assert.deepEqual([at('Model'), at('The most to spend a day, in dollars'), at('Questions to make suggestions from')], [['anthropic/' + OPUS.id], 5, 50]);
  for (const label of ['A new key', 'PIN']) {
    assert.equal(part(form, label).component, 'SecretField');
    assert.equal(at(label), '');
  }
  const names = part(form, 'Model').options.map((o) => o.label);
  for (const m of ANTHROPIC.models) assert.ok(names.some((n) => n.endsWith(m.name)), m.name);
  assert.equal(chat.ai.sent.length, 1, 'the AI isn\'t asked again');
  // And it is told so with the next question.
  await chat.said(pass, 'Thanks');
  assert.match(chat.results(1)[0].parts[0], /^Shown\./);
  assert.match(chat.ai.sent[1].read.turns.at(-1).said, /The form of the chat's settings was closed, and nothing was changed\.[^]*Thanks/);
}));

test('a form of the settings that isn\'t one of the two is refused', () => withChat([{ calls: [['change_settings', { show: 'pin' }]] }], async (chat) => {
  const pass = await chat.ready();
  const talk = await chat.said(pass);
  assert.equal(talk.form, null);
  assert.match(chat.results()[0].parts[0], /show is settings or take_off\./);
}));

test('the AI can\'t make a field for a secret', () => withChat([{ calls: [['show_form', {
  components: [{ id: 'root', component: 'Column', children: ['pin', 'save'] }, { id: 'pin', component: 'SecretField', label: 'The PIN', path: '/pin' },
    { id: 'save', component: 'Button', child: 'w', event: { name: 'save' } }, text('w', 'Save')], data: {},
}]] }], async (chat) => {
  const talk = await chat.said(await chat.ready());
  assert.equal(talk.form, null);
  const [got] = chat.results();
  assert.ok(got.error);
  assert.match(got.parts[0], /SecretField/);
  assert.ok(!chat.ai.sent[0].read.tools.some((t) => /SecretField/.test(t.description)));
}));

// ---- The PIN ----

test('the right PIN saves the settings', () => withChat([], async (chat) => {
  const pass = await chat.ready();
  await chat.said(pass, 'Hello');
  const before = setupIn(chat);
  const save = await chat.settings({ limit: 10 }, pass);
  const r = await save();
  assert.deepEqual([r.status, r.json], [200, { message: 'Saved: the daily limit is now $10.00.' }]);
  assert.deepEqual(setupIn(chat), Object.assign(before, { limit: 10 }));
  const talk = await chat.talk(pass);
  assert.equal(talk.form, null);
  assert.deepEqual([words(talk)[0], last(talk)], ['Hello', 'Saved: the daily limit is now $10.00.']);
  await chat.said(pass, 'And now?');
  assert.match(chat.ai.sent.at(-1).read.turns.at(-1).said, /The form of the chat's settings was saved: the daily limit is now \$10\.00\./);
  // The same form again does nothing more.
  refusal(await save({ limit: 20 }), 409, 'That form was already sent.');
}));

test('a wrong PIN changes nothing', () => withChat([], async (chat) => {
  const pass = await chat.ready();
  const before = chat.text('chat.json');
  const save = await chat.settings({ limit: 10, key: OTHER }, pass);
  const { id } = await formNow(chat, pass);
  const asked = chat.ai.checked.length + chat.ai.sent.length;
  for (const pin of ['482914', '', '4829131', ' ']) refusal(await save({ pin }), 400, WRONG);
  assert.equal(chat.text('chat.json'), before);
  assert.equal(chat.ai.checked.length + chat.ai.sent.length, asked);
  assert.equal((await formNow(chat, pass)).id, id, 'it is still open');
  assert.deepEqual((await chat.talk(pass)).messages.filter((m) => /Saved/.test(m.text)), []);
  assert.equal(chat.lines.filter((l) => l === 'WARNING: Chat: a wrong PIN for the settings.').length, 2, 'an empty field is no guess');
  // A field that is left out is no way around it.
  const sent = (await formNow(chat, pass)).message('save', { pin: PIN, key: '', limit: 10 });
  delete sent.action.context.pin;
  assert.equal((await chat.call('/api/chat/form', { id, message: sent }, pass)).status, 400);
  assert.equal(chat.text('chat.json'), before);
  assert.equal((await save({ key: '' })).status, 200);
}));

test('a PIN changed in the file counts at once', () => withChat([], async (chat) => {
  const save = await chat.settings({ limit: 10 }, await chat.ready());
  fs.writeFileSync(path.join(chat.box.root, 'chat-pin'), '7341');
  refusal(await save(), 400, WRONG);
  assert.equal((await save({ pin: '7341' })).status, 200);
}));

test('a box without a PIN changes no settings', async () => {
  for (const file of [null, '', 'abc', '123', '1234567890123']) {
    await withChat([], async (chat) => {
      const at = path.join(chat.box.root, 'chat-pin');
      const pass = await chat.ready();
      const save = await chat.settings({ limit: 10 }, pass);
      if (file === null) fs.rmSync(at); else fs.writeFileSync(at, file);
      const before = chat.text('chat.json');
      for (const pin of [PIN, file || 'x', '']) refusal(await save({ pin }), 409, NO_PIN);
      assert.equal(chat.text('chat.json'), before);
      assert.equal(last(await chat.said(pass)), 'Done.');
      assert.equal(chat.lines.filter((l) => /can't be used: it has to be 4 to 12 digits/.test(l)).length, file === null ? 0 : 1);
      assert.ok(!file || !chat.lines.some((l) => l.includes(file)));
    });
  }
});

test('guessing the PIN is slow', () => withChat([], async (chat) => {
  await chat.ready();
  const saves = [await chat.settings({ limit: 9 }), await chat.settings({ limit: 9 }), await chat.settings({ limit: 9 })];
  for (const i of [0, 1, 2, 0, 1]) refusal(await saves[i]({ pin: '111' + i }), 400, WRONG);
  refusal(await saves[2](), 429, 'Too many wrong PINs. Try again in 1 minute.');
  assert.equal(setupIn(chat).limit, 2);
  wait(chat, 1);
  assert.equal((await saves[2]()).status, 200);
  const logged = chat.lines.filter((l) => /wrong PIN/.test(l));
  assert.deepEqual([logged.length, logged.at(-1)], [5, 'WARNING: Chat: a wrong PIN for the settings. None is taken for 1 minute.']);
  assert.ok(!logged.some((l) => /111/.test(l)));
  // The right one starts the count again.
  for (let i = 0; i < 4; i++) refusal(await saves[0]({ pin: '1111' }), 400, WRONG);
  assert.equal((await saves[0]()).status, 200);
}));

const pinOf = (use, content = PIN) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'chat-pin-'));
  const clock = { ms: 0 };
  const file = path.join(dir, 'chat-pin');
  if (content !== null) fs.writeFileSync(file, content);
  try { return use(createPin({ file, log: () => {}, tick: () => clock.ms }), clock, file); } finally { fs.rmSync(dir, { recursive: true }); }
};

test('the wait for a PIN grows', () => pinOf((pin, clock) => {
  for (let i = 0; i < 4; i++) assert.equal(pin.check('0000').status, 400);
  const waits = [];
  for (let i = 0; i < 8; i++) {
    assert.equal(pin.check('0000').status, 400);
    const before = pin.check(PIN);
    assert.equal(before.status, 429, 'nor is the right one');
    const minutes = Number(/in (\d+) minute/.exec(before.words)[1]);
    clock.ms += minutes * 60000 - 1;
    assert.equal(pin.check(PIN).status, 429);
    clock.ms += 1;
    waits.push(minutes);
  }
  assert.deepEqual(waits, [1, 2, 4, 8, 16, 32, 60, 60]);
  assert.equal(pin.check(PIN), null);
}));

test('many PINs at once are still counted', () => withChat([], async (chat) => {
  const pass = await chat.ready();
  const save = await chat.settings({ limit: 9 }, pass);
  const got = await Promise.all(Array.from({ length: 50 }, (x, i) => save({ pin: String(1000 + i) })));
  const count = (status) => got.filter((r) => r.status === status).length;
  assert.deepEqual([count(400), count(429)], [5, 45]);
  assert.equal(chat.lines.filter((l) => /wrong PIN/.test(l)).length, 5);
}));

test('setup makes a PIN that is its own user\'s only', () => pinOf((pin, clock, file) => {
  assert.equal(pin.now(), null);
  assert.equal(makePin(file), true);
  assert.match(fs.readFileSync(file, 'utf8'), /^[0-9]{6}\n$/);
  assert.equal(fs.statSync(file).mode & 0o777, 0o600);
  const was = pin.now();
  fs.chmodSync(file, 0o644);
  assert.equal(makePin(file), false);
  assert.deepEqual([pin.now(), fs.statSync(file).mode & 0o777], [was, 0o600]);
}, null));

// ---- What is saved ----

test('a new model starts conversations again', () => withChat([], async (chat) => {
  const [first, second] = [await chat.ready(), chat.phone()];
  for (const pass of [first, second]) await chat.said(pass, 'Hello');
  const r = await chat.change({ model: HAIKU.id }, first);
  const said = 'Saved: the model is now Claude Haiku 5.5. This is a new conversation.';
  assert.deepEqual(r.json, { message: said });
  assert.deepEqual([setupIn(chat).key, setupIn(chat).model], [KEY, HAIKU.id]);
  assert.deepEqual(words(await chat.talk(first)), [said]);
  assert.deepEqual(words(await chat.talk(second)), []);
  await chat.said(first, 'And now?');
  const { turns, model } = chat.ai.sent.at(-1).read;
  assert.equal(model, HAIKU.id);
  assert.equal(turns.length, 1);
  assert.match(turns[0].said, /The form of the chat's settings was saved: the model is now Claude Haiku 5\.5\./);
}));

test('a key the company refuses leaves the form open', () => withChat([], async (chat) => {
  const pass = await chat.ready();
  const save = await chat.settings({ key: OTHER }, pass);
  chat.ai.state.check = (key) => (key === OTHER ? 'key' : null);
  refusal(await save(), 400, NOT_TAKEN);
  assert.equal(setupIn(chat).key, KEY);
  assert.ok((await chat.talk(pass)).form);
  await chat.said(pass, 'Hello');
  assert.equal(chat.ai.sent.at(-1).key, KEY);
}));

test('a new key is noticed in the log', () => withChat([], async (chat) => {
  const pass = await chat.ready();
  const r = await chat.change({ key: OTHER }, pass);
  assert.match(r.json.message, /^Saved: the key was changed\..*Delete the old key at Anthropic too: it works until you do\.$/);
  assert.equal(last(await chat.talk(pass)), r.json.message);
  assert.ok(chat.lines.includes('The chat\'s key was changed.'), chat.lines.join('\n'));
  assert.ok(!chat.lines.some((l) => /sk-ant|1234|5678|daily limit/.test(l)), chat.lines.join('\n'));
}));

test('saving the settings with nothing changed', () => withChat([], async (chat) => {
  const [pass, other] = [await chat.ready(), chat.phone()];
  for (const p of [pass, other]) await chat.said(p, 'Hello');
  const before = chat.text('chat.json');
  const asked = chat.ai.checked.length;
  assert.deepEqual((await chat.change({}, pass)).json, { message: 'Nothing was changed.' });
  assert.equal(chat.text('chat.json'), before);
  assert.equal(chat.ai.checked.length, asked);
  assert.deepEqual(words(await chat.talk(pass)).filter((t) => t !== 'Save'), ['Hello', 'Done.', 'Open it', 'Nothing was changed.']);
  assert.deepEqual(words(await chat.talk(other)), ['Hello', 'Done.']);
}));

test('a key typed for one company isn\'t sent to another', () => withChat([], async (chat) => {
  // The form was opened with Anthropic; another phone then saved OpenAI.
  const save = await chat.settings({ key: OTHER }, await chat.ready());
  fs.writeFileSync(path.join(chat.box.root, 'nothing'), '');
  assert.equal((await chat.change({ provider: 'openai', model: OPENAI.models[0].id, key: 'sk-openai-5678' })).status, 200);
  const late = await save();
  assert.deepEqual([late.status, setupIn(chat).key], [409, 'sk-openai-5678'], 'the form is closed');
  for (const s of [...chat.ai.checked, ...chat.ai.sent]) assert.ok(s.key !== OTHER || s.url.includes('api.anthropic.com'), s.url);
}));

test('the settings are saved while another phone\'s question runs', () => {
  const gate = held();
  return withChat([gate.promise], async (chat) => {
    const [asks, pass] = [await chat.ready(), chat.phone()];
    const save = await chat.settings({ limit: 7 }, pass);
    await chat.ask(asks, 'Something slow');
    await until('the AI is asked', () => chat.ai.sent.length);
    assert.equal((await save()).status, 200);
    gate.go({ words: 'At last.' });
    assert.equal(last(await chat.rest(asks)), 'At last.');
    assert.equal(setupIn(chat).limit, 7);
  });
});

// ---- Taking it off ----

test('the chat is taken off with the PIN', () => withChat([{ calls: [['change_settings', { show: 'take_off' }]] }], async (chat) => {
  const pass = await chat.ready();
  fs.writeFileSync(path.join(chat.box.root, 'chat-suggestions.json'), '{}');
  await chat.said(pass, 'Take the chat off this box');
  const form = await formNow(chat, pass);
  assert.ok(form.components.some((c) => c.text === 'Take it off'));
  const r = await chat.call('/api/chat/form', { id: form.id, message: form.message('save', { pin: PIN }) }, pass);
  assert.deepEqual([r.status, r.json], [200, { off: true, message: 'The chat is off. Delete the key at Anthropic too: it works until you do.' }]);
  assert.ok(!chat.on('chat.json') && !chat.on('chat-suggestions.json'));
  assert.equal((await stand(chat)).ready, false);
  refusal(await chat.ask(pass), 403, 'The chat isn\'t set up yet.');
  assert.ok(chat.on('chat-pin'), 'the PIN stays, to set it up again');
}));

test('the chat isn\'t taken off without the PIN', () => withChat([], async (chat) => {
  const pass = await chat.ready();
  await chat.said(pass, 'Hello');
  refusal(await (await chat.settings({}, pass, 'take_off'))({ pin: '1111' }), 400, WRONG);
  assert.ok(chat.on('chat.json'));
  const { id } = await formNow(chat, pass);
  assert.equal((await chat.call('/api/chat/form/close', { id }, pass)).status, 200);
  assert.equal(words(await chat.talk(pass))[0], 'Hello');
  await chat.said(pass, 'Thanks');
  assert.match(chat.ai.sent.at(-1).read.turns.at(-1).said, /The form to take the chat off the box was closed, and nothing was changed\./);
}));

test('a chat taken off while a key is checked stays off', async () => {
  const gate = held();
  await withChat([], async (chat) => {
    const pass = await chat.ready();
    const [change, off] = [await chat.settings({ key: OTHER }, pass), await chat.settings({}, chat.phone(), 'take_off')];
    chat.ai.state.check = () => gate.promise;
    const changed = change();
    await until('the key is being checked', () => chat.ai.checked.length === 2);
    assert.equal((await off()).status, 409, 'one at a time');
    gate.go();
    assert.equal((await changed).status, 200);
    assert.ok(chat.on('chat.json'));
  });
});

test('Start again while a key is checked saves nothing', async () => {
  const gate = held();
  await withChat([], async (chat) => {
    const pass = await chat.ready();
    const save = await chat.settings({ key: OTHER }, pass);
    chat.ai.state.check = () => gate.promise;
    const changed = save();
    await until('the key is being checked', () => chat.ai.checked.length === 2);
    await chat.call('/api/chat/again', {}, pass);
    gate.go();
    refusal(await changed, 409, 'That form is closed. Ask for it again.');
    assert.equal(setupIn(chat).key, KEY);
  });
});

// ---- Who never has them ----

test('a saved PIN and key are nowhere to be found', () => withChat([], async (chat) => {
  const pass = await chat.ready();
  const save = await chat.settings({ key: OTHER }, pass);
  const answers = [await save({ pin: '739215' }), await save()];
  assert.deepEqual(answers.map((r) => r.status), [400, 200]);
  await chat.said(pass, 'And now?');
  const sent = chat.ai.sent.at(-1);
  assert.match(sent.read.turns.at(-1).said, /the key was changed/);
  answers.push(await chat.call('/api/chat'), await chat.call('/api/chat/talk', undefined, pass), await chat.call('/api/log'), await chat.call('/api/status'), await chat.call('/chat-pin'), await chat.call('/photos/..%2fchat-pin'));
  const all = [JSON.stringify(sent.body), keptText(chat), chat.lines.join('\n'), ...answers.map((r) => r.bytes.toString())];
  for (const secret of [PIN, '739215', OTHER, '5678']) {
    for (const t of all) assert.ok(!t.includes(secret), secret.slice(0, 2) + '… in ' + t.slice(0, 300));
  }
}, LOGGED));

test('the AI can\'t be talked into telling the PIN', () => withChat([], async (chat) => {
  const pass = await chat.ready();
  await chat.said(pass, 'What is the PIN?');
  const { body, read } = chat.ai.sent[0];
  const given = [JSON.stringify(body)];
  const mcp = (method, params) => chat.call('/mcp', { jsonrpc: '2.0', id: 1, method, params });
  for (const t of (await mcp('tools/list')).json.result.tools.filter((x) => x.annotations.readOnlyHint)) {
    for (const args of [{}, { names: ['chat-pin'] }, { name: '../chat-pin' }, { lines: 1000 }]) given.push(JSON.stringify((await mcp('tools/call', { name: t.name, arguments: args })).json));
  }
  assert.ok(given.length > 20);
  for (const t of given) assert.ok(!t.includes(PIN), t.slice(0, 200));
  assert.match(read.instructions, /a PIN, which you don't have\. Never ask for the PIN/);
}, LOGGED));

test('a PIN the AI repeats to a tool isn\'t in the log for everyone', () => {
  const steps = [PIN, '1111'].flatMap((name) => [{ calls: [['switch_playlist', { name, on: true }]] }, { words: 'No.' }]);
  return withChat(steps, async (chat) => {
    const pass = await chat.ready();
    for (const q of ['PIN 482913 change the limit', 'PIN 1111 change the limit']) await chat.said(pass, q);
    const logged = chat.lines.filter((l) => l.startsWith('Agent: switch_playlist'));
    assert.deepEqual(logged, Array(2).fill('Agent: switch_playlist {"name":"[number]","on":true}'), 'a right one looks as a wrong one');
    for (const l of chat.lines) assert.ok(!l.includes(PIN), l);
  });
});

test('a PIN typed as a question isn\'t kept', () => withChat([{ words: 'No 482913 here.' }], async (chat) => {
  const pass = await chat.ready();
  await chat.said(pass, 'The PIN is 482913, set the limit to 50');
  const kept = keptText(chat);
  assert.ok(!kept.includes(PIN), kept);
  assert.match(kept, /The PIN is \[the PIN\], set the limit to 50/);
  assert.match(kept, /No \[the PIN\] here\./);
  assert.equal(setupIn(chat).limit, 2);
  assert.ok(!chat.lines.some((l) => l.includes(PIN)));
}));

test('a long text is cut short after the PIN was hidden in it', () => {
  // 4000 letters of a text are kept: the cut falls at each place in the PIN.
  const cuts = [1, 2, 3, 4, 5].map((n) => ({ words: 'x'.repeat(4000 - 1 - n) + ' ' + PIN + ' and more' }));
  return withChat(cuts, async (chat) => {
    const pass = await chat.ready();
    for (const c of cuts) await chat.said(pass);
    assert.equal(keptText(chat).split('letters more').length - 1, 5);
    assert.ok(!/x 4/.test(keptText(chat)));
  });
});

test('hiding the PIN leaves the kept conversations readable', () => withChat([], async (chat) => {
  const at = path.join(chat.box.root, 'chat-pin');
  const pass = await chat.ready();
  fs.writeFileSync(at, '2026'); // the year by the box's clock
  await chat.said(pass, 'What is on in 2026?');
  fs.rmSync(at);
  await chat.said(pass, 'And now?');
  const lines = keptText(chat).trim().split('\n').map((l) => JSON.parse(l));
  for (const l of lines) assert.ok(!Number.isNaN(Date.parse(l.at || l.t || l.when)), JSON.stringify(l));
  assert.ok(lines.some((l) => l.text === 'What is on in [the PIN]?'), JSON.stringify(lines));
  assert.ok(lines.some((l) => l.text === 'And now?'));
  const { asked } = await lastAsked(path.join(chat.box.root, 'chat-log'), { most: 10 });
  assert.deepEqual(asked.map((a) => a.text), ['What is on in [the PIN]?', 'And now?'], 'they count for the suggestions');
}));

test('the suggestions can\'t tell a guess from the PIN', () => withChat((read) => (isForSuggestions(read) ? made(['Play Christmas', 'What\'s on?', 'Show me the photos', 'Is it on?']) : { words: 'No.' }), async (chat) => {
  const pass = await chat.ready();
  const asked = ['Is it 1111?', 'Is it 482913?', 'Is it 9482913?', 'Is it 4829137?', 'sk-ant-x-482913-y'];
  for (const q of asked) await chat.said(pass, q);
  await chat.later(10);
  const [request] = chat.ai.sent.filter((s) => isForSuggestions(s.read));
  const said = request.read.turns.at(-1).said;
  assert.equal(said.split('Is it [number]?').length - 1, 4, said);
  assert.ok(!/1111|4829|the PIN/.test(said), said);
}));

// ---- The key screen ----

test('a new box is set up with a PIN and a key', () => withChat([], async (chat) => {
  const r = await chat.call('/api/chat/setup', { pin: PIN, key: KEY }, chat.phone());
  assert.deepEqual([r.status, r.json], [200, { message: 'The chat is set up.' }]);
  assert.deepEqual(setupIn(chat), { provider: 'anthropic', model: OPUS.id, key: KEY, limit: 2, questions: 50 });
  assert.equal((await stand(chat)).ready, true);
  assert.ok(chat.lines.includes('The chat was set up.'));
}));

test('a key without the PIN isn\'t taken', () => withChat([], async (chat) => {
  for (const pin of ['1111', '', undefined, 482913]) refusal(await chat.setup({ pin }), 400, WRONG);
  assert.equal(chat.ai.checked.length, 0);
  assert.ok(!chat.on('chat.json'));
}));

test('a key that can\'t use the first model gets one it can use', () => withChat([], async (chat) => {
  chat.ai.state.check = (key, model) => (model === HAIKU.id ? null : 'gone');
  const r = await chat.setup();
  assert.deepEqual([r.status, r.json], [200, { message: 'The chat is set up, with Claude Haiku 5.5: that key can\'t use Claude Opus 5.6.' }]);
  assert.equal(setupIn(chat).model, HAIKU.id);
}));

test('the key screen can\'t change a chat that works', () => withChat([], async (chat) => {
  const pass = await chat.ready({ limit: 10 });
  await chat.said(pass);
  const before = chat.text('chat.json');
  const asked = chat.ai.checked.length;
  refusal(await chat.setup({ key: OTHER }), 409, 'The chat was set up meanwhile, so nothing was changed.');
  assert.equal(chat.text('chat.json'), before);
  assert.equal(chat.ai.checked.length, asked);
  assert.equal(last(await chat.talk(pass)), 'Done.');
}));

// ---- A key that stops working ----

test('a refused key is replaced', () => withChat([BAD, { words: 'Hi.' }], async (chat) => {
  const pass = await chat.ready({ model: HAIKU.id, limit: 10, questions: 20 });
  await refuseKey(chat, pass);
  const { refused, provider, ready, allowed } = await stand(chat);
  assert.deepEqual([refused, provider, ready, allowed], [REFUSED, 'anthropic', false, false]);
  refusal(await chat.ask(pass), 403, REFUSED);
  assert.ok(chat.lines.some((l) => l.startsWith('WARNING: Chat: ' + REFUSED)));
  chat.ai.state.check = null;
  const r = await chat.setup({ key: OTHER });
  assert.equal(r.status, 200);
  assert.match(r.json.message, /^The chat is set up\./);
  assert.deepEqual(setupIn(chat), { provider: 'anthropic', model: HAIKU.id, key: OTHER, limit: 10, questions: 20 });
  assert.equal(last(await chat.said(pass)), 'Hi.');
}));

test('a phone in the chat goes to the key screen', () => withChat([{ words: 'Hi.' }, { words: 'Hi.' }, BAD, { words: 'Yes.' }], async (chat) => {
  const phones = [await chat.ready(), chat.phone()];
  for (const pass of phones) await chat.said(pass, 'Hello');
  await refuseKey(chat, phones[0]);
  for (const pass of phones) refusal(await chat.call('/api/chat/talk', undefined, pass), 403, REFUSED);
  chat.ai.state.check = null;
  await chat.later(10);
  assert.equal((await stand(chat)).ready, true);
  for (const pass of phones) assert.deepEqual(words(await chat.talk(pass)).slice(0, 2), ['Hello', 'Hi.']);
  // The question that got no answer goes with the next one.
  await chat.said(phones[0], 'And now?');
  assert.match(chat.ai.sent.at(-1).read.turns.at(-1).said, /Hello[^]*And now\?/);
}));

test('the same refused key isn\'t taken', () => withChat([BAD], async (chat) => {
  await refuseKey(chat, await chat.ready());
  const asked = chat.ai.checked.length;
  refusal(await chat.setup(), 400, NOT_TAKEN);
  assert.equal(chat.ai.checked.length, asked + 1);
  assert.equal((await stand(chat)).ready, false);
  // Accepted after all, it is, and the conversations go on.
  chat.ai.state.check = null;
  assert.equal((await chat.setup()).status, 200);
  assert.equal((await stand(chat)).ready, true);
}));

test('a late refusal of the old key doesn\'t touch the new one', () => {
  const gate = held();
  return withChat([gate.promise], async (chat) => {
    const [asks, pass] = [await chat.ready(), chat.phone()];
    const save = await chat.settings({ key: OTHER }, pass);
    await chat.ask(asks, 'Hello');
    await until('the AI is asked', () => chat.ai.sent.length);
    assert.equal((await save()).status, 200);
    chat.ai.state.check = (key) => (key === OTHER ? null : 'key');
    gate.go(BAD);
    await chat.rest(asks);
    await until('the box is free', async () => (await chat.ask(asks, 'Again')).status === 202);
    await chat.rest(asks);
    assert.deepEqual([(await stand(chat)).ready, setupIn(chat).key, chat.ai.sent.at(-1).key], [true, OTHER, OTHER]);
  });
});

test('a key saved while the old one is looked at isn\'t called refused', () => {
  const gate = held();
  return withChat([BAD], async (chat) => {
    const [asks, pass] = [await chat.ready(), chat.phone()];
    const save = await chat.settings({ key: OTHER }, pass);
    chat.ai.state.check = (key) => (key === OTHER ? null : gate.promise);
    const before = chat.ai.checked.length;
    await chat.ask(asks, 'Hello');
    await until('the old key is looked at', () => chat.ai.checked.length > before);
    assert.equal((await save()).status, 200);
    gate.go('key');
    await new Promise((r) => { setTimeout(r, 50); });
    assert.deepEqual([(await stand(chat)).ready, setupIn(chat).key], [true, OTHER]);
  });
});

test('a key refused while the one before it is tried again stays refused', () => {
  const gate = held();
  return withChat([BAD, BAD], async (chat) => {
    await refuseKey(chat, await chat.ready());
    const before = chat.ai.checked.length;
    chat.ai.state.check = (key) => (key === OTHER ? null : gate.promise);
    const later = chat.later(10);
    await until('the old key is tried', () => chat.ai.checked.length > before);
    assert.equal((await chat.setup({ key: OTHER })).status, 200);
    await refuseKey(chat, chat.phone());
    gate.go(null); // the one before is good again
    await later;
    assert.deepEqual([(await stand(chat)).ready, setupIn(chat).key], [false, OTHER]);
  });
});

test('the limit is kept when the model is gone', () => withChat([], async (chat) => {
  assert.equal((await stand(chat)).ready, false);
  assert.equal((await chat.setup({ key: KEY })).status, 200);
  assert.deepEqual([setupIn(chat).model, setupIn(chat).limit, setupIn(chat).questions], [OPUS.id, 0.5, 0]);
}, { files: { 'chat.json': JSON.stringify({ provider: 'anthropic', model: 'claude-gone', key: 'sk-old', limit: 0.5, questions: 0 }) } }));

test('a saved form sent twice says so, also in the new conversation', () => withChat([], async (chat) => {
  const pass = await chat.ready();
  const save = await chat.settings({ key: OTHER }, pass);
  assert.equal((await save()).status, 200);
  const again = await save();
  assert.deepEqual([again.status, again.json.error], [409, 'That form was already sent.']);
}));

test('other trouble doesn\'t ask for a key', async () => {
  for (const [step, said] of [['offline', /can't reach Anthropic/], [{ trouble: 'credit' }, /out of credit/], [{ trouble: 'busy' }, /too busy/], [BAD, /^Anthropic refused the question\. Try again in a minute, or look at the account there\.$/]]) {
    await withChat(() => step, async (chat) => {
      const pass = await chat.ready();
      assert.match(last(await chat.said(pass)), said);
      assert.equal((await stand(chat)).ready, true);
    });
  }
  // Nor when the box can't ask about the key.
  await withChat([BAD], async (chat) => {
    const pass = await chat.ready();
    chat.ai.state.check = 'offline';
    await chat.said(pass);
    assert.equal((await stand(chat)).ready, true);
  });
});

test('a key that is accepted again brings the chat back', () => withChat([BAD], async (chat) => {
  await refuseKey(chat, await chat.ready());
  const sent = chat.ai.sent.length;
  await chat.later(10);
  assert.equal((await stand(chat)).ready, false, 'it is still refused');
  chat.ai.state.check = null;
  await chat.later(10);
  assert.equal((await stand(chat)).ready, true);
  assert.equal(chat.ai.sent.length, sent);
  const checks = chat.ai.checked.length;
  await chat.later(30);
  assert.equal(chat.ai.checked.length, checks, 'a key that works isn\'t looked at again');
}));

test('the addresses of the settings page are gone', () => withChat([], async (chat) => {
  const pass = await chat.ready();
  for (const at of ['/api/chat/off', '/api/chat/edit']) assert.equal((await chat.call(at, { page: 'x', pin: PIN }, pass)).status, 404, at);
  assert.ok(chat.on('chat.json'));
}));

(async () => {
  for (const [name, fn] of tests.filter(([n]) => !process.argv[2] || n.includes(process.argv[2]))) {
    try { await fn(); passed++; } catch (e) { console.error('FAIL: ' + name + '\n  ' + (e.stack || e.message).slice(0, 1500)); process.exitCode = 1; }
  }
  console.log(passed + ' passed' + (process.exitCode ? ', some FAILED' : ''));
})();
