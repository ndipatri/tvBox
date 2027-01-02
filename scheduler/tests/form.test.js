// Tests for the chat's forms (scheduler/form.js), run with Node:
//   node scheduler/tests/form.test.js
'use strict';
const assert = require('assert');
const vm = require('vm');
const fs = require('fs');
const path = require('path');
const form = require('../form.js');

let passed = 0;
const tests = [];
function test(name, fn) { tests.push([name, fn]); }

const root = (...children) => ({ id: 'root', component: 'Column', children });
const words = { id: 'savewords', component: 'Text', text: 'Save' };
const save = { id: 'save', component: 'Button', child: 'savewords', event: { name: 'save' } };
const name = { id: 'name', component: 'TextField', label: 'Name', path: '/decaf/name', checks: [{ call: 'required', message: 'Give the coffee\'s name.' }] };
const grind = { id: 'grind', component: 'TextField', variant: 'number', label: 'Grind', path: '/decaf/grind', checks: [{ call: 'numeric', min: 0, max: 50 }] };
// A form of these parts, with a button; `data` what it holds.
const made = (parts, data = {}) => form.read({ components: [root(...parts.map((p) => p.id), 'save'), ...parts, save, words], data });
const fine = (parts, data) => { const m = made(parts, data); assert.equal(m.wrong, undefined, m.wrong); return m; };
const NOW = new Date(Date.UTC(2026, 11, 27, 12, 0));
const filled = (m, values, more = {}) => {
  const message = form.tapped('f1', m.components, 'save', values, NOW);
  return form.answerOf('f1', m.components, Object.assign({}, message, { action: Object.assign({}, message.action, more) }), (part, v) => v === 'chat-good');
};

test('a form\'s own words become A2UI\'s', () => {
  const m = fine([name, grind], { decaf: { name: 'Hologram', grind: 11 } });
  const { version, createSurface } = form.message('f1', m);
  assert.deepEqual([version, createSurface.surfaceId, createSurface.catalogId], ['1.0', 'f1', 'tvbox:form-1']);
  assert.deepEqual(createSurface.dataModel, { decaf: { name: 'Hologram', grind: 11 } });
  const byId = Object.fromEntries(createSurface.components.map((c) => [c.id, c]));
  assert.deepEqual(byId.grind, { id: 'grind', component: 'TextField', label: 'Grind', variant: 'number', value: { '@path': '/decaf/grind' },
    '@checks': [{ condition: { '@call': 'numeric', args: { value: { '@path': '/decaf/grind' }, min: 0, max: 50 } } }] });
  assert.deepEqual(byId.save, { id: 'save', component: 'Button', child: 'savewords',
    action: { event: { name: 'save', context: { 'decaf.name': { '@path': '/decaf/name' }, 'decaf.grind': { '@path': '/decaf/grind' } } } } });
});

test('each part starts with what it was given, or empty', () => {
  const parts = [name, grind, { id: 'on', component: 'CheckBox', label: 'On', path: '/on' },
    { id: 'kind', component: 'ChoicePicker', label: 'Kind', path: '/kind', options: [{ label: 'A', value: 'a' }, { label: 'B', value: 'b' }] },
    { id: 'photo', component: 'PhotoPicker', label: 'Photo', path: '/photo' }];
  assert.deepEqual(fine(parts).dataModel, { decaf: { name: '', grind: '' }, on: false, kind: [], photo: '' });
  assert.deepEqual(fine(parts, { decaf: { name: null, grind: '11.5' }, on: true, kind: 'b' }).dataModel, { decaf: { name: '', grind: 11.5 }, on: true, kind: ['b'], photo: '' });
});

test('what is wrong with a form names the part', () => {
  const slider = { id: 'size', component: 'Slider', label: 'Size', path: '/size', min: 0, max: 10 };
  const other = (more) => [Object.assign({}, name, more)];
  for (const [m, says] of [
    [form.read({ components: 'x' }), /components/], [form.read({ components: [] }), /root/], [form.read({ components: [null] }), /components\[0\]/],
    [form.read({ components: [root('save'), save, words], extra: 1 }), /extra/],
    [made(other({ component: 'Video' })), /name.*Video/], [made(other({ variant: 'obscured' })), /name.*variant/], [made(other({ colour: 'red' })), /name.*colour/],
    [made(other({ label: undefined })), /name.*label/], [made(other({ label: 5 })), /name.*label/], [made(other({ id: 'a-b' })), /letters, digits and _/],
    [made(other({ path: 'decaf' })), /name.*path/], [made(other({ path: '/__proto__/x' })), /name.*path/],
    [made([name, Object.assign({}, grind, { id: 'name' })]), /two parts.*name/],
    [made([name, Object.assign({}, grind, { path: '/decaf/name' })]), /\/decaf\/name/], [made([name, Object.assign({}, grind, { path: '/decaf' })]), /\/decaf/],
    [form.read({ components: [root('save', 'gone'), save, words] }), /gone/],
    [form.read({ components: [root('box', 'save'), { id: 'box', component: 'Card', child: 'box' }, save, words] }), /box/],
    [form.read({ components: [root('save'), save, words, name] }), /name.*isn't in/],
    [form.read({ components: [root('name'), name] }), /button/i],
    [form.read({ components: [root('save'), Object.assign({}, save, { event: { name: 'save', sends: ['/gone'] } }), words] }), /\/gone/],
    [form.read({ components: [root('save'), Object.assign({}, save, { child: 'root' }), words] }), /save|root/],
    [made([slider]), /size.*number to start/], [made([slider], { size: 11 }), /size/], [made([Object.assign({}, slider, { max: 0 })], { size: 0 }), /size/],
    [made([{ id: 'pic', component: 'Image', url: 'https://example.com/a.jpg' }]), /pic.*page/], [made([{ id: 'pic', component: 'Image', url: '../a.jpg' }]), /pic/],
    [made([{ id: 'pic', component: 'Image', url: 'menu/index.html' }]), /pic/],
    [made([{ id: 'photo', component: 'PhotoPicker', label: 'P', path: '/photo' }], { photo: 'old.jpg' }), /photo.*empty/],
    [made([{ id: 'k', component: 'ChoicePicker', label: 'K', path: '/k', options: [] }]), /k.*options/],
    [made([{ id: 'k', component: 'ChoicePicker', label: 'K', path: '/k', options: [{ label: 'A', value: 'a' }] }], { k: ['z'] }), /k/],
    [made([name], { decaf: { naem: 'x' } }), /decaf\/naem/], [made([name], { decaf: { name: 'x'.repeat(501) } }), /name.*500/],
    [made([grind], { decaf: { grind: 'fine' } }), /grind.*number/], [made(other({ checks: [{ call: 'regex' }] })), /name.*checks/], [made(other({ checks: [{ call: 'numeric' }] })), /name.*min/],
    [made([name], { 'decaf/name': 'Hologram' }), /decaf\/name.*objects/], [made(other({ id: 'constructor' })), /constructor/], [made(other({ id: '__proto__' })), /__proto__/],
    [made(other({ checks: [{ call: 'length', min: 9, max: 2 }] })), /name.*min/],
    [made(Array.from({ length: 9 }, (x, i) => ({ id: 'p' + i, component: 'PhotoPicker', label: 'P', path: '/p' + i, checks: [{ call: 'required' }] }))), /8 photos/],
    [made(Array.from({ length: 58 }, (x, i) => ({ id: 't' + i, component: 'Text', text: 'x' }))), /60/],
  ]) assert.match(m.wrong || 'nothing is wrong: ' + JSON.stringify(m), says);
  assert.equal(made(Array.from({ length: 57 }, (x, i) => ({ id: 't' + i, component: 'Text', text: 'x' }))).wrong, undefined, 'and 60 are taken');
});

test('what is typed is checked beside its part', () => {
  const { components } = fine([name, grind]);
  const part = (id) => components.find((c) => c.id === id);
  assert.equal(form.wrongWith(part('name'), ' '), 'Give the coffee\'s name.');
  assert.equal(form.wrongWith(part('name'), 'Hologram'), null);
  assert.equal(form.wrongWith(part('grind'), 80), 'Give a number from 0 to 50.');
  assert.equal(form.wrongWith(part('grind'), ''), null, 'empty is only wrong when it is needed');
  assert.equal(form.wrongWith(part('grind'), undefined), 'Type a number.');
  assert.deepEqual(['11.5', ' 11,5 ', '', '0', '-2', 'fine', '1e999', '1 2', '1,000', '12,500'].map((t) => form.valueOf(part('grind'), t)), [11.5, 11.5, '', 0, -2, undefined, undefined, undefined, undefined, undefined]);
  const long = fine([Object.assign({}, name, { checks: [{ call: 'length', min: 2, max: 4 }] })]).components[1];
  assert.deepEqual(['a', 'abc', 'abcde'].map((v) => form.wrongWith(long, v)), ['Use 2 to 4 letters.', null, 'Use 2 to 4 letters.']);
});

test('only an answer that fits the form is taken', () => {
  const kind = { id: 'kind', component: 'ChoicePicker', label: 'Kind', path: '/kind', options: [{ label: 'A', value: 'a' }, { label: 'B', value: 'b' }] };
  const slider = { id: 'size', component: 'Slider', label: 'Size', path: '/size', min: 0, max: 10, steps: 20 };
  const m = fine([name, grind, kind, slider, { id: 'on', component: 'CheckBox', label: 'On', path: '/on' }, { id: 'photo', component: 'PhotoPicker', label: 'Photo', path: '/photo' }], { size: 5 });
  const good = { name: 'Hologram', grind: 11.5, kind: ['a'], size: 5.5, on: true, photo: 'chat-good' };
  assert.deepEqual(filled(m, good), { button: 'save', label: 'Save', secrets: {}, photos: ['chat-good'], files: [],
    values: { 'decaf.name': 'Hologram', 'decaf.grind': 11.5, kind: ['a'], size: 5.5, on: true, photo: 'chat-good' },
    shown: ['Name: Hologram', 'Grind: 11.5', 'Kind: A', 'Size: 5.5', 'On: yes', 'Photo: a new photo'] });
  for (const odd of [{ name: 'x'.repeat(501) }, { name: 5 }, { name: '' }, { grind: '11.5' }, { grind: 80 }, { grind: Infinity }, { kind: ['z'] }, { kind: ['a', 'b'] }, { kind: 'a' }, { size: 11 }, { size: '' }, { on: 'yes' }, { photo: 'chat-other' }, { photo: 5 }]) {
    assert.ok(filled(m, Object.assign({}, good, odd)).wrong, JSON.stringify(odd));
  }
  const { context } = form.tapped('f1', m.components, 'save', good, NOW).action;
  const { on, ...less } = context;
  for (const odd of [{ name: 'other' }, { sourceComponentId: 'name' }, { sourceComponentId: 'gone' }, { surfaceId: 'f2' }, { context: null }, { context: less }, { context: Object.assign({ extra: 1 }, context) }]) {
    assert.ok(filled(m, good, odd).wrong, JSON.stringify(odd));
  }
  for (const odd of [null, {}, { version: '1.0' }, { version: '0.9', action: form.tapped('f1', m.components, 'save', good, NOW).action }]) assert.ok(form.answerOf('f1', m.components, odd, () => true).wrong);
});

test('a button sends only what it names', () => {
  const skip = [{ id: 'skip', component: 'Button', child: 'skipwords', event: { name: 'skip', sends: [] } }, { id: 'skipwords', component: 'Text', text: 'Skip' }];
  const m = form.read({ components: [root('name', 'save', 'skip'), name, save, words, ...skip] });
  assert.equal(m.wrong, undefined, m.wrong);
  assert.deepEqual(form.sendsOf(m.components, 'skip'), []);
  assert.deepEqual(form.sendsOf(m.components, 'save').map((p) => p.id), ['name']);
  assert.deepEqual(form.answerOf('f1', m.components, form.tapped('f1', m.components, 'skip', { name: '' }, NOW), () => false), { button: 'skip', label: 'Skip', values: {}, secrets: {}, photos: [], files: [], shown: [] });
});

const starts = { id: 'starts', component: 'DateTimeInput', label: 'Starts', path: '/starts' };
const first = { id: 'first', component: 'DayPicker', label: 'First day', path: '/first' };
const needed = (part) => Object.assign({}, part, { checks: [{ call: 'required' }] });

test('a time and a day start as given, or empty', () => {
  assert.deepEqual(fine([starts, first]).dataModel, { starts: '', first: '' });
  assert.deepEqual(fine([starts, first], { starts: '9:00', first: '12-01' }).dataModel, { starts: '09:00', first: '12-01' });
  const { components } = fine([starts, first]);
  assert.deepEqual(components.find((c) => c.id === 'starts'), { id: 'starts', component: 'DateTimeInput', label: 'Starts', enableTime: true, value: { '@path': '/starts' } });
  assert.equal(made([Object.assign({}, starts, { enableTime: true, enableDate: false })]).wrong, undefined, 'said as A2UI has it');
  for (const [m, says] of [
    [made([starts], { starts: '5 PM' }), /starts.*HH:MM/], [made([starts], { starts: 17 }), /starts.*HH:MM/], [made([starts], { starts: '24:00' }), /starts/],
    [made([first], { first: '11-4thu' }), /first.*MM-DD.*TextField/], [made([first], { first: '02-29' }), /first/], [made([first], { first: '12-' }), /first/],
    [made([Object.assign({}, starts, { enableDate: true })]), /starts.*enableDate/], [made([Object.assign({}, first, { checks: [{ call: 'length', min: 1 }] })]), /first.*checks/],
  ]) assert.match(m.wrong || 'nothing wrong', says);
});

test('a time and a day are checked, and said as people say them', () => {
  const [time, day] = fine([needed(starts), needed(first)]).components.filter((c) => c.value);
  for (const v of ['00:00', '09:05', '23:59']) assert.equal(form.wrongWith(time, v), null, v);
  for (const v of ['25:00', '5 PM', '9:00', '17:60', undefined, null, 17]) assert.equal(form.wrongWith(time, v), 'Pick the whole time.', String(v));
  for (const v of ['01-31', '02-28', '04-30', '12-31']) assert.equal(form.wrongWith(day, v), null, v);
  assert.equal(form.wrongWith(day, '02-'), 'Pick the day too.');
  for (const v of ['04-31', '02-29', '00-01', '13-01', '12-00', '1-1', '13-', undefined, null, 5]) assert.equal(form.wrongWith(day, v), 'Pick a month and a day.', String(v));
  assert.deepEqual([time, day].map((p) => form.wrongWith(p, '')), ['This is needed.', 'This is needed.']);
  const m = fine([starts, first]);
  const said = (a, b) => filled(m, { starts: a, first: b }).shown;
  assert.deepEqual(said('17:00', '12-01'), ['Starts: 5:00 PM', 'First day: December 1']);
  assert.deepEqual(said('00:05', '02-28'), ['Starts: 12:05 AM', 'First day: February 28']);
  assert.deepEqual(said('12:30', ''), ['Starts: 12:30 PM', 'First day: (empty)']);
});

test('forms work the same in a page', () => {
  const page = {};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'form.js'), 'utf8'), page);
  assert.deepEqual(Object.keys(page.tvboxForm).sort(), Object.keys(form).sort());
  assert.ok(!fs.readFileSync(path.join(__dirname, '..', 'form.js'), 'utf8').includes('</script'));
});

test('a secret is apart from all else that was filled in', () => {
  const pin = { id: 'pin', component: 'SecretField', label: 'PIN', path: '/pin' };
  const input = { components: [root('name', 'pin', 'save'), name, pin, save, words], data: {} };
  assert.match(form.read(input).wrong, /SecretField/, 'no AI can use one');
  const { components } = form.read(input, undefined, true);
  const got = form.answerOf('f1', components, form.tapped('f1', components, 'save', { name: 'Milano', pin: '482913' }, NOW), () => false);
  assert.deepEqual(got.secrets, { pin: '482913' });
  assert.ok(!JSON.stringify(Object.assign({}, got, { secrets: null })).includes('482913'));
  assert.ok(got.shown.some((l) => /Milano/.test(l)) && !got.shown.some((l) => /PIN/.test(l)));
});

(async () => {
  for (const [title, fn] of tests) {
    try { await fn(); passed++; } catch (e) { console.error('FAIL: ' + title + '\n  ' + (e.stack || e.message).split('\n').slice(0, 14).join('\n  ')); process.exitCode = 1; }
  }
  console.log(passed + ' passed' + (process.exitCode ? ', some FAILED' : ''));
})();
