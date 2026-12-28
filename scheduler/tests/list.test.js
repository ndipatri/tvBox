// Tests for the chat's lists (scheduler/list.js), run with Node:
//   node scheduler/tests/list.test.js
'use strict';
const assert = require('assert');
const list = require('../list.js');

let passed = 0;
const tests = [];
function test(name, fn) { tests.push([name, fn]); }

// What the tools that only look say is on the box.
const BOX = {
  get_playlists: {
    playlists: [{ name: 'Family' }, { name: 'Snow', off: true }, { name: 'Wide' }, { name: 'Sign', websites: [{ url: 'http://x/' }] }, { name: 'Christmas', github: 0 }, { name: 'Thanksgiving', github: 1 }],
    off: ['Thanksgiving'], plays_now: { Family: ['a'], Snow: ['b'], Wide: [], Sign: [], Christmas: ['c'], Thanksgiving: ['d'] },
  },
  what_can_play: {
    items: [
      { name: 'christmas/tree.mp4', kind: 'video', suits_the_tv: true, title: 'The tree' }, { name: 'easter/egg.mp4', kind: 'video', suits_the_tv: true },
      { name: 'photos/00001-a b&c.jpg', kind: 'photo', suits_the_tv: true }, { name: 'photos/00002-wide.png', kind: 'photo', suits_the_tv: false },
    ],
  },
  list_pages: { pages: [{ name: 'menu' }] },
  list_tags: { tags: [{ name: 'babies', suits_the_tv: true, can_change: true }, { name: 'wide', suits_the_tv: false, can_change: true }, { name: 'christmas', suits_the_tv: true, can_change: false }, { name: 'easter', suits_the_tv: false, can_change: false }] },
};
const made = (of, ...items) => {
  const l = list.read({ title: 'Things', of, items: items.map((i) => (typeof i === 'string' ? { name: i } : i)) });
  assert.equal(l.wrong, undefined);
  return list.fill(l, of === 'something_else' ? null : BOX[list.LOOKS[of]]);
};
const messageOf = (l) => list.message('l1', l, 'As of 6:00 PM');
const partsOf = (l) => Object.fromEntries(messageOf(l).message.createSurface.components.map((c) => [c.id, c]));
const asked = (l) => l.items.map((i) => i.buttons.map((b) => b.asks));
const FAMILY = { name: 'Family', about: 'Our photos.\nEvery evening', note: 'Playing now' };

test('a list becomes an A2UI message', () => {
  const l = made('playlists', FAMILY, 'Christmas');
  const { message: m } = messageOf(l);
  assert.deepEqual([m.version, m.createSurface.surfaceId, m.createSurface.catalogId], ['1.0', 'l1', 'tvbox:list-1']);
  const parts = partsOf(l);
  assert.deepEqual(parts.root.children.map((id) => parts[id].text || parts[id].component), ['Things', 'As of 6:00 PM', 'List']);
  assert.deepEqual(parts.list.children.map((id) => parts[id].component), ['Card', 'Card']);
  const texts = Object.values(parts).filter((p) => p.component === 'Text').map((p) => p.text);
  for (const t of ['Family', 'Playing now', 'Our photos.\nEvery evening', 'Christmas', 'Delete', 'Turn off']) assert.equal(texts.filter((x) => x === t).length, 1, t);
  // Every part is there, and in exactly one other.
  const inside = Object.values(parts).flatMap((p) => p.children || (p.child ? [p.child] : []));
  assert.deepEqual([...inside, 'root'].sort(), m.createSurface.components.map((c) => c.id).sort());
});

test('each thing has the buttons for what can be done to it', () => {
  assert.deepEqual(asked(made('playlists', 'Family', 'Snow', 'Wide', 'Sign', 'Christmas', 'Thanksgiving')), [
    ['Play the playlist Family', 'Edit the playlist Family', 'Delete the playlist Family'],
    ['Play the playlist Snow', 'Edit the playlist Snow', 'Turn on the playlist Snow', 'Delete the playlist Snow'],
    ['Edit the playlist Wide', 'Delete the playlist Wide'],
    ['Play the playlist Sign', 'Edit the playlist Sign', 'Delete the playlist Sign'],
    ['Play the playlist Christmas', 'Edit the playlist Christmas', 'Turn off the playlist Christmas'],
    ['Play the playlist Thanksgiving', 'Edit the playlist Thanksgiving', 'Turn on the playlist Thanksgiving'],
  ]);
  assert.deepEqual(asked(made('photos_and_videos', 'photos/00001-a b&c.jpg', 'photos/00002-wide.png', 'christmas/tree.mp4', 'easter/egg.mp4')), [
    ['Play the photo a b&c.jpg', 'Edit the tags of the photo a b&c.jpg', 'Delete the photo a b&c.jpg'],
    ['Edit the tags of the photo wide.png', 'Delete the photo wide.png'], ['Play the video The tree'], ['Play the video egg.mp4'],
  ]);
  assert.deepEqual(asked(made('pages', 'menu')), [['Edit the page menu', 'Delete the page menu']]);
  assert.deepEqual(asked(made('tags', 'babies', 'wide', 'christmas', 'easter')), [
    ['Play the tag babies', 'Edit the tag babies', 'Delete the tag babies'], ['Edit the tag wide', 'Delete the tag wide'], ['Play the tag christmas'], [],
  ]);
  assert.deepEqual(messageOf(made('tags', 'babies')).taps.get('i0_b0').play, { tag: 'babies', called: 'babies' });
  assert.deepEqual(asked(made('something_else', 'Hologram')), [[]]);
});

test('a tap on a button is known by what the box kept', () => {
  const { message, taps } = messageOf(made('photos_and_videos', 'christmas/tree.mp4', 'photos/00001-a b&c.jpg'));
  assert.deepEqual([...taps.keys()], message.createSurface.components.filter((c) => c.component === 'Button').map((c) => c.id));
  assert.deepEqual(taps.get('i1_b0'), { asks: 'Play the photo a b&c.jpg', on: 'a b&c.jpg, photos/00001-a b&c.jpg', play: { item: 'photos/00001-a b&c.jpg', called: 'a b&c.jpg' } });
  assert.equal(taps.get('i1_b2').play, undefined);
  assert.deepEqual(messageOf(made('playlists', 'Family')).taps.get('i0_b0').play, { playlist: 'Family', called: 'Family' });
  assert.ok(!JSON.stringify(message).includes('"photos/00001'), 'the phone has no need of its whole name');
});

test('a thing is found by the names it goes by', () => {
  const names = (l) => l.items.map((i) => i.name);
  assert.deepEqual(names(made('playlists', 'family', 'CHRISTMAS')), ['Family', 'Christmas']);
  assert.deepEqual(names(made('photos_and_videos', '00001-a b&c.jpg', 'A b&c.jpg', 'the tree', 'egg.mp4')), ['a b&c.jpg', 'a b&c.jpg', 'The tree', 'egg.mp4']);
});

test('a picture is the box\'s own small one', () => {
  const urls = Object.values(partsOf(made('photos_and_videos', 'photos/00001-a b&c.jpg', 'christmas/tree.mp4'))).filter((p) => p.component === 'Image').map((p) => p.url);
  assert.deepEqual(urls, ['/api/uploads/picture?name=00001-a%20b%26c.jpg', '/api/uploads/picture?name=christmas%2Ftree.mp4']);
});

test('no two things are called the same', () => {
  const all = ['photos/00001-lake.png', 'photos/00007-lake.png', 'photos/00009-00007-lake.png', 'photos/00010-sea.png'].map((name) => ({ name }));
  assert.deepEqual(all.map((i) => list.calledOf(i, all)), ['00001-lake.png', 'photos/00007-lake.png', '00009-00007-lake.png', 'sea.png']);
  const videos = [{ name: 'a/one.mp4', title: 'Snow' }, { name: 'b/one.mp4', title: 'Snow' }, { name: 'b/two.mp4', title: 'Snow' }, { name: 'b/three.mp4', title: 'Three' }];
  assert.deepEqual(videos.map((i) => list.calledOf(i, videos)), ['a/one.mp4', 'b/one.mp4', 'two.mp4', 'Three']);
});

test('what can\'t be shown says which item and why', () => {
  const wrong = (given) => { const r = list.read(given); assert.deepEqual(Object.keys(r), ['wrong'], JSON.stringify(given)); return r.wrong; };
  const T = { title: 'T', of: 'playlists' };
  const of = (item) => ({ ...T, items: [{ name: 'A' }, item] });
  const many = (n) => Array.from({ length: n }, () => ({ name: 'A' }));
  for (const [given, says] of [
    [null, /must be an object/], [{ of: 'pages', items: many(1) }, /needs title/], [{ ...T, title: ' ', items: many(1) }, /needs title/],
    [{ title: 'T', items: many(1) }, /needs of, one of playlists, photos_and_videos, pages, tags, something_else/], [{ ...T, of: 'toString', items: many(1) }, /needs of/],
    [{ ...T, items: [] }, /at least one item/], [T, /at least one item/], [{ ...T, items: many(31) }, /at most 30 items, and this has 31/],
    [{ ...T, items: many(1), rows: 1 }, /can't have rows/],
    [of('B'), /^Item 2 must be an object/], [of({}), /^Item 2 needs name/], [of({ name: '' }), /^Item 2 needs name/], [of({ name: 'B', url: 'x' }), /^Item 2 can't have url/],
    [of({ name: 'B', buttons: [] }), /^Item 2 can't have buttons.*The box adds the buttons and pictures itself\./], [of({ name: 'B', picture: 'x' }), /The box adds the buttons and pictures itself\./],
    [of({ name: 'B', about: 'x'.repeat(201) }), /^Item 2 \(B\) has about of 201 letters, and the most is 200/], [of({ name: 'B', about: 'a\nb\nc' }), /over 2 lines/],
    [of({ name: 'B', note: 7 }), /^Item 2 \(B\) needs note as words/],
  ]) assert.match(wrong(given), says);
  assert.equal(list.read({ ...T, items: many(30) }).wrong, undefined, 'the most there can be');
  assert.equal(list.read({ ...T, items: [{ name: 'A', about: null, note: '' }] }).wrong, undefined, 'what may be left out can be empty');
  for (const [of_, name, says] of [['playlists', 'Easter', /^Item 1 \(Easter\) isn't a playlist on the box\. Name it as get_playlists does\./],
    ['photos_and_videos', 'photos/00009-gone.jpg', /^Item 1 .*isn't a photo or video on the box\. Name it as what_can_play does\./], ['pages', 'toString', /isn't a page on the box\. Name it as list_pages does\./]]) {
    assert.match(made(of_, name).wrong, says);
  }
});

test('the tool says what the checks hold it to', () => {
  const { properties, required } = list.SHOW_LIST.inputSchema;
  const item = properties.items.items.properties;
  for (const [k, schema] of Object.entries({ title: properties.title, name: item.name, about: item.about, note: item.note })) {
    assert.ok(schema.description.endsWith('At most ' + list.LETTERS[k] + ' letters.'), k);
  }
  assert.equal(properties.items.description, 'At most ' + list.MOST.items + '.');
  assert.deepEqual(properties.of.enum, [...Object.keys(list.LOOKS), 'something_else']);
  assert.deepEqual([required, Object.keys(item)], [['title', 'of', 'items'], ['name', 'about', 'note']]);
});

test('a video that can\'t be played by itself has no Play', () => {
  const item = (name) => ({ name, kind: 'video', suits_the_tv: true });
  const given = list.read({ title: 'Videos', of: 'photos_and_videos', items: [{ name: 'christmas/a + b.mp4' }, { name: 'christmas/c.mp4' }] });
  assert.deepEqual(list.fill(given, { items: [item('christmas/a + b.mp4'), item('christmas/c.mp4')] }).items.map((i) => i.buttons.map((b) => b.label)), [[], ['Play']]);
});

(async () => {
  for (const [title, fn] of tests) {
    try { await fn(); passed++; } catch (e) { console.error('FAIL: ' + title + '\n  ' + (e.stack || e.message).split('\n').slice(0, 14).join('\n  ')); process.exitCode = 1; }
  }
  console.log(passed + ' passed' + (process.exitCode ? ', some FAILED' : ''));
})();
