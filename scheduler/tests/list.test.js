// Tests for the chat's lists (scheduler/list.js), run with Node:
//   node scheduler/tests/list.test.js
'use strict';
const assert = require('assert');
const list = require('../list.js');

let passed = 0;
const tests = [];
function test(name, fn) { tests.push([name, fn]); }

const PLAY = { label: 'Play', asks: 'Play the playlist Family' };
const FAMILY = { name: 'Family', about: 'Our photos.\nEvery evening', note: 'Playing now', buttons: [PLAY, { label: 'Delete', asks: 'Delete the playlist Family' }] };
const made = (...items) => list.read({ title: 'Playlists', items });
const wrong = (given) => { const r = list.read(given); assert.deepEqual(Object.keys(r), ['wrong'], JSON.stringify(given)); return r.wrong; };
const partsOf = (l) => Object.fromEntries(list.message('l1', l, 'As of 6:00 PM').createSurface.components.map((c) => [c.id, c]));

test('a list becomes an A2UI message', () => {
  const l = made(FAMILY, { name: 'Christmas' });
  const m = list.message('l1', l, 'As of 6:00 PM');
  assert.deepEqual([m.version, m.createSurface.surfaceId, m.createSurface.catalogId], ['1.0', 'l1', 'tvbox:list-1']);
  const parts = partsOf(l);
  assert.deepEqual(parts.root.children.map((id) => parts[id].text || parts[id].component), ['Playlists', 'As of 6:00 PM', 'List']);
  assert.deepEqual(parts.list.children.map((id) => parts[id].component), ['Card', 'Card']);
  const texts = Object.values(parts).filter((p) => p.component === 'Text').map((p) => p.text);
  for (const t of ['Family', 'Playing now', 'Our photos.\nEvery evening', 'Christmas', 'Play', 'Delete']) assert.equal(texts.filter((x) => x === t).length, 1, t);
  // Every part is there, and in exactly one other.
  const inside = Object.values(parts).flatMap((p) => p.children || (p.child ? [p.child] : []));
  assert.deepEqual([...inside, 'root'].sort(), m.createSurface.components.map((c) => c.id).sort());
});

test('a button gives what it asks for', () => {
  const m = list.message('l1', made({ name: 'Christmas' }, FAMILY), '');
  assert.equal(list.asksOf(m, 'i1_b1'), 'Delete the playlist Family');
  for (const id of ['i0_b0', 'i1', 'root', '__proto__', undefined, 7]) assert.equal(list.asksOf(m, id), null, String(id));
});

test('a picture is the box\'s own small one', () => {
  const l = made({ name: 'Beach', picture: 'photos/00001-a b&c.jpg' }, { name: 'Tree', picture: 'christmas/tree.mp4' });
  const urls = Object.values(partsOf(l)).filter((p) => p.component === 'Image').map((p) => p.url);
  assert.deepEqual(urls, ['/api/uploads/picture?name=00001-a%20b%26c.jpg', '/api/uploads/picture?name=christmas%2Ftree.mp4']);
  assert.equal(list.picturesWrong(l, ['photos/00001-a b&c.jpg', 'christmas/tree.mp4']), null);
  assert.match(list.picturesWrong(l, ['photos/00001-a b&c.jpg']), /^Item 2 \(Tree\) .*christmas\/tree\.mp4/);
  assert.match(list.picturesWrong(made({ name: 'X', picture: 'https://example.com/x.jpg' }), []), /^Item 1 \(X\)/);
});

test('what can\'t be shown says which item and why', () => {
  const many = (n, v) => Array.from({ length: n }, () => v);
  const of = (item) => ({ title: 'T', items: [{ name: 'A' }, item] });
  for (const [given, says] of [
    [null, /must be an object/], [{ items: [{ name: 'A' }] }, /needs title/], [{ title: ' ', items: [{ name: 'A' }] }, /needs title/],
    [{ title: 'T', items: [] }, /at least one item/], [{ title: 'T' }, /at least one item/], [{ title: 'T', items: many(31, { name: 'A' }) }, /at most 30 items, and this has 31/],
    [{ title: 'T', items: [{ name: 'A' }], rows: 1 }, /can't have rows/],
    [of('B'), /^Item 2 must be an object/], [of({}), /^Item 2 needs name/], [of({ name: '' }), /^Item 2 needs name/], [of({ name: 'B', url: 'x' }), /^Item 2 can't have url/],
    [of({ name: 'B', about: 'x'.repeat(201) }), /^Item 2 \(B\) has about of 201 letters, and the most is 200/], [of({ name: 'B', about: 'a\nb\nc' }), /over 2 lines/],
    [of({ name: 'B', note: 7 }), /^Item 2 \(B\) needs note as words/], [of({ name: 'B', picture: 7 }), /picture/], [of({ name: 'B', buttons: 'Play' }), /buttons as a list/],
    [of({ name: 'B', buttons: many(5, PLAY) }), /^Item 2 \(B\) has 5 buttons, and the most is 4/],
    [of({ name: 'B', buttons: [{ label: 'Play' }] }), /^A button of Item 2 \(B\) needs asks/], [of({ name: 'B', buttons: [{ label: 'Play', asks: ' ' }] }), /needs asks/],
    [of({ name: 'B', buttons: [{ asks: 'Play it' }] }), /needs label/], [of({ name: 'B', buttons: [{ ...PLAY, tool: 'play' }] }), /can't have tool/],
  ]) assert.match(wrong(given), says);
  assert.equal(made(...many(30, { ...FAMILY, buttons: many(4, PLAY) })).wrong, undefined, 'the most there can be');
  assert.equal(made({ name: 'A', about: null, note: '', picture: null, buttons: null }).wrong, undefined, 'what may be left out can be empty');
});

test('the tool says what the checks hold it to', () => {
  const { properties } = list.SHOW_LIST.inputSchema;
  const item = properties.items.items.properties;
  const button = item.buttons.items.properties;
  for (const [k, schema] of Object.entries({ title: properties.title, name: item.name, about: item.about, note: item.note, label: button.label, asks: button.asks })) {
    assert.ok(schema.description.endsWith('At most ' + list.LETTERS[k] + ' letters.'), k);
  }
  assert.deepEqual([properties.items.description, item.buttons.description], ['At most ' + list.MOST.items + '.', 'At most ' + list.MOST.buttons + '.']);
});

(async () => {
  for (const [title, fn] of tests) {
    try { await fn(); passed++; } catch (e) { console.error('FAIL: ' + title + '\n  ' + (e.stack || e.message).split('\n').slice(0, 14).join('\n  ')); process.exitCode = 1; }
  }
  console.log(passed + ' passed' + (process.exitCode ? ', some FAILED' : ''));
})();
