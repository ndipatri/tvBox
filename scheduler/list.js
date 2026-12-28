// The chat's lists: the tool show_list, whether what the AI gave it can be
// shown, and the message made of it, in the A2UI 1.0 format (https://a2ui.org)
// with a catalog of the box's own. The AI says what the list is of and names
// each thing. The box looks each one up, and puts on it the buttons for what can
// be done to it, and its picture: an AI may forget them, and one did. Play the
// box does itself. Any other button asks for something in words, as if the
// person had typed them (chat.js).
'use strict';
const VERSION = '1.0';
const CATALOG = 'tvbox:list-1';
const MOST = { items: 30, lines: 2 };
const LETTERS = { title: 80, name: 120, about: 200, note: 40 };
// What a list can be of, and the tool that says what the box has of it. A list
// of something else has no buttons.
const LOOKS = { playlists: 'get_playlists', photos_and_videos: 'what_can_play', pages: 'list_pages', tags: 'list_tags' };
const OF = [...Object.keys(LOOKS), 'something_else'];
const ITSELF = 'The box adds the buttons and pictures itself.';

const text = (description, most) => ({ type: 'string', description: description + ' At most ' + most + ' letters.' });
const SHOW_LIST = {
  name: 'show_list',
  description: 'Shows the person a list in the chat. Use it whenever you would name three things or more, such as playlists, photos, videos, pages or tags, and answer in words when it is fewer. ' +
    'Say what it is of and name each thing. ' + ITSELF + ' They are Play, Edit, Delete, Turn on and Turn off, each where it can be done. ' +
    'A list of playlists, photos and videos, pages or tags has only things of that kind that are on the box. Use something_else for anything else, such as the coffees on a sign: it has no buttons. ' +
    'Ask for it last, once you know everything in it. It ends your answer, so add nothing about it in words: what must be said goes in the title. Over ' + MOST.items + ' things, show the first and say so in the title. ' +
    'about is for what matters most, such as what a playlist plays and when. note is for how it is now, such as Playing now or Turned off. ' +
    'The box does Play by itself, and tells you with the next question. Any other button asks you for it in words: look at what is there now first. Edit means show_form, filled in with what is there now.',
  inputSchema: {
    type: 'object',
    properties: {
      title: text('What the list is of, in words.', LETTERS.title),
      of: { type: 'string', enum: OF, description: 'What kind of thing is in it.' },
      items: {
        type: 'array',
        description: 'At most ' + MOST.items + '.',
        items: {
          type: 'object',
          properties: {
            name: text('Its name, exactly as ' + Object.values(LOOKS).join(', ').replace(/, (?=[^,]*$)/, ' or ') + ' gives it, such as photos/00001-beach.jpg.', LETTERS.name),
            about: text('A line or two about it, with no file name.', LETTERS.about),
            note: text('How it is now, in a word or two.', LETTERS.note),
          },
          required: ['name'],
        },
      },
    },
    required: ['title', 'of', 'items'],
  },
};

const isPlain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

// ---- Reading what the AI gave ----

class Wrong extends Error {}
const refuse = (why) => { throw new Wrong(why); };

function only(given, where, allowed) {
  if (!isPlain(given)) refuse(where + ' must be an object.');
  const strange = Object.keys(given).find((k) => !allowed.includes(k));
  if (strange) refuse(where + ' can\'t have ' + strange + ', only ' + allowed.join(', ') + '.' + (['buttons', 'picture'].includes(strange) ? ' ' + ITSELF : ''));
}
// One text of it, without the space around it. '' when it may be left out and is.
function words(given, key, where, needed) {
  const v = given[key];
  if (!needed && (v === undefined || v === null)) return '';
  if (typeof v !== 'string') refuse(where + ' needs ' + key + ' as words.');
  const said = v.trim();
  if (needed && !said) refuse(where + ' needs ' + key + '.');
  if (said.length > LETTERS[key]) refuse(where + ' has ' + key + ' of ' + said.length + ' letters, and the most is ' + LETTERS[key] + '.');
  return said;
}

// What the AI gave show_list as { title, of, items }, or { wrong } saying which
// item and why.
function read(given) {
  try { return readAll(given); } catch (e) {
    if (e instanceof Wrong) return { wrong: e.message };
    throw e;
  }
}
function readAll(given) {
  only(given, 'show_list', ['title', 'of', 'items']);
  const title = words(given, 'title', 'The list', true);
  if (!OF.includes(given.of)) refuse('The list needs of, one of ' + OF.join(', ') + '.');
  if (!Array.isArray(given.items) || !given.items.length) refuse('A list needs at least one item.');
  if (given.items.length > MOST.items) refuse('A list has at most ' + MOST.items + ' items, and this has ' + given.items.length + '.');
  const items = given.items.map((item, i) => {
    let where = 'Item ' + (i + 1);
    only(item, where, ['name', 'about', 'note']);
    const name = words(item, 'name', where, true);
    where += ' (' + name + ')';
    const about = words(item, 'about', where);
    if (about.split('\n').length > MOST.lines) refuse(where + ' has about of over ' + MOST.lines + ' lines.');
    return { name, about, note: words(item, 'note', where) };
  });
  return { title, of: given.of, items };
}

// ---- What the box has of it ----

const same = (a, b) => typeof a === 'string' && a.toLowerCase() === b.toLowerCase();

// The names a photo or video could go by, the plainest first and its whole
// name last. An upload is kept as photos/<number>-<its name on the phone>.
function namesOf({ name, title }) {
  const file = name.slice(name.lastIndexOf('/') + 1);
  return (name.startsWith('photos/') ? [file.replace(/^\d+-/, ''), file] : title ? [title, file] : [file]).concat(name);
}
// What the person is told it is called: the first of its names that no other
// one of `all` has too.
function calledOf(item, all) {
  const others = all.filter((i) => i.name !== item.name).flatMap(namesOf);
  return namesOf(item).find((n) => !others.includes(n)) || item.name;
}

// The thing of that name in what the tool for that kind of list answered, as
// { called, exact, picture, buttons }, or null. Each button has a label, what
// it asks for, and `play` when the box does it itself.
const FIND = {
  playlists({ playlists, off, plays_now: playsNow }, name) {
    const p = playlists.find((x) => x.name === name) || playlists.find((x) => same(x.name, name));
    if (!p) return null;
    const github = p.github !== undefined;
    const isOff = p.off === true || (github && off.includes(p.name));
    const shows = (playsNow[p.name] || []).length > 0 || Boolean(p.website || (p.websites || []).length);
    const button = (label) => ({ label, asks: label + ' the playlist ' + p.name });
    return {
      called: p.name,
      exact: p.name,
      buttons: [
        shows && Object.assign(button('Play'), { play: { playlist: p.name, called: p.name } }), button('Edit'),
        isOff ? button('Turn on') : github && button('Turn off'), !github && button('Delete'),
      ].filter(Boolean),
    };
  },
  photos_and_videos({ items }, name) {
    const called = items.filter((x) => namesOf(x).some((n) => same(n, name)));
    const i = items.find((x) => x.name === name) || (called.length === 1 ? called[0] : null);
    if (!i) return null;
    const plain = calledOf(i, items);
    const it = 'the ' + i.kind + ' ' + plain;
    const upload = i.name.startsWith('photos/');
    const plays = i.suits_the_tv && !i.name.includes(' + '); // the player takes none with that by itself
    return {
      called: plain,
      exact: i.name,
      picture: i.name,
      buttons: [
        plays && { label: 'Play', asks: 'Play ' + it, play: { item: i.name, called: plain } },
        upload && { label: 'Edit', asks: 'Edit the tags of ' + it }, upload && { label: 'Delete', asks: 'Delete ' + it },
      ].filter(Boolean),
    };
  },
  pages({ pages }, name) {
    const p = pages.find((x) => same(x.name, name));
    return p ? { called: p.name, exact: p.name, buttons: ['Edit', 'Delete'].map((label) => ({ label, asks: label + ' the page ' + p.name })) } : null;
  },
  // The form for `upload` adds photos and deletes them, so it has Edit too.
  tags({ tags }, name) {
    const t = tags.find((x) => same(x.name, name));
    if (!t) return null;
    const button = (label) => ({ label, asks: label + ' the tag ' + t.name });
    return {
      called: t.name,
      exact: t.name,
      buttons: [
        t.suits_the_tv && Object.assign(button('Play'), { play: { tag: t.name, called: t.name } }), (t.can_change || t.name === 'upload') && button('Edit'), t.can_change && button('Delete'),
      ].filter(Boolean),
    };
  },
};
const KIND = { playlists: 'playlist', photos_and_videos: 'photo or video', pages: 'page', tags: 'tag' };

// A list that was read, with what the box has of each thing on it, or
// { wrong }. `has`: what the tool in LOOKS answered.
function fill({ title, of, items }, has) {
  if (of === 'something_else') return { title, items: items.map((i) => Object.assign({}, i, { exact: i.name, buttons: [] })) };
  const found = items.map((i) => FIND[of](has, i.name));
  const gone = found.indexOf(null);
  if (gone >= 0) return { wrong: 'Item ' + (gone + 1) + ' (' + items[gone].name + ') isn\'t a ' + KIND[of] + ' on the box. Name it as ' + LOOKS[of] + ' does.' };
  return { title, items: items.map(({ about, note }, i) => Object.assign({ name: found[i].called, about, note }, found[i])) };
}

// ---- The messages ----

// The list as { message, taps }: an A2UI message, and by the id of each button
// what a tap on it asks for, the thing it is on, and `play`. The phone isn't
// sent the second. `when`: words for when the list was made.
function message(id, { title, items }, when) {
  const components = [];
  const taps = new Map();
  const add = (part) => { components.push(part); return part.id; };
  const say = (at, words_, variant) => add(Object.assign({ id: at, component: 'Text', text: words_ }, variant && { variant }));
  items.forEach((item, i) => {
    const at = 'i' + i;
    const top = item.note
      ? add({ id: at + '_top', component: 'Row', children: [say(at + '_name', item.name), say(at + '_note', item.note, 'caption')], justify: 'spaceBetween' })
      : say(at + '_name', item.name);
    const told = item.about ? [top, say(at + '_about', item.about, 'caption')] : [top];
    const shown = !item.picture ? told : [add({
      id: at + '_row', component: 'Row',
      children: [
        add({ id: at + '_picture', component: 'Image', url: '/api/uploads/picture?name=' + encodeURIComponent(item.picture.replace(/^photos\//, '')), description: item.name, variant: 'smallFeature', fit: 'contain' }),
        add({ id: at + '_words', component: 'Column', children: told }),
      ],
    })];
    if (item.buttons.length) {
      shown.push(add({
        id: at + '_buttons', component: 'Row',
        children: item.buttons.map(({ label, asks, play }, n) => {
          const b = at + '_b' + n;
          taps.set(b, { asks, on: item.name + (item.exact === item.name ? '' : ', ' + item.exact), play });
          return add({ id: b, component: 'Button', child: say(b + '_label', label), action: { event: { name: play ? 'play' : 'ask', context: { asks } } } });
        }),
      }));
    }
    add({ id: at, component: 'Card', child: add({ id: at + '_in', component: 'Column', children: shown }) });
  });
  add({ id: 'root', component: 'Column', children: [say('title', title), say('when', when, 'caption'), add({ id: 'list', component: 'List', children: items.map((item, i) => 'i' + i) })] });
  return { message: { version: VERSION, createSurface: { surfaceId: id, catalogId: CATALOG, components } }, taps };
}

module.exports = { SHOW_LIST, LOOKS, MOST, LETTERS, CATALOG, read, fill, calledOf, message };
