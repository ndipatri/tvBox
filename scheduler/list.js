// The chat's lists: the tool show_list, whether what the AI gave it can be
// shown, and the message made of it, in the A2UI 1.0 format (https://a2ui.org)
// with a catalog of the box's own. A button on a list only asks for something,
// in words, as if the person had typed them (chat.js): it does nothing itself.
'use strict';
const VERSION = '1.0';
const CATALOG = 'tvbox:list-1';
const MOST = { items: 30, buttons: 4, lines: 2 };
const LETTERS = { title: 80, name: 120, about: 200, note: 40, label: 20, asks: 200 };

const text = (description, most) => ({ type: 'string', description: description + ' At most ' + most + ' letters.' });
const SHOW_LIST = {
  name: 'show_list',
  description: 'Shows the person a list in the chat, with buttons on each item. Use it whenever you would name three things or more, such as playlists, photos, videos or pages, and answer in words when it is fewer. ' +
    'Ask for it last, once you know everything in it. It ends your answer, so add nothing about it in words: what must be said goes in the title. Over ' + MOST.items + ' things, show the first and say so in the title. ' +
    'about is for what matters most, such as what a playlist plays and when. note is for how it is now, such as Playing now or Turned off. ' +
    'A button asks you for what its asks says, as if the person typed it, so name the thing in full there, such as Delete the playlist Party. ' +
    'Give each item every button that fits it, in this order. ' +
    'This box\'s own playlist: Play, Edit, Delete. A playlist from GitHub: Play, Edit, and Turn off, or Turn on when it is off; it can\'t be deleted. ' +
    'An uploaded photo or video: Play, Edit (its tags), Delete. A video from GitHub: Play. A page this box hosts: Edit, Delete. No Play for what suits_the_tv says is the wrong shape. ' +
    'When a button is tapped, look at what is there now first. Edit means show_form, filled in with what is there now. Play with no time given means until schedule.',
  inputSchema: {
    type: 'object',
    properties: {
      title: text('What the list is of.', LETTERS.title),
      items: {
        type: 'array',
        description: 'At most ' + MOST.items + '.',
        items: {
          type: 'object',
          properties: {
            name: text('Its name, as the person knows it.', LETTERS.name),
            about: text('A line or two about it.', LETTERS.about),
            note: text('How it is now, in a word or two.', LETTERS.note),
            picture: { type: 'string', description: 'For a photo or video: its name as what_can_play gives it, such as photos/00001-beach.jpg. A small picture of it is shown.' },
            buttons: {
              type: 'array',
              description: 'At most ' + MOST.buttons + '.',
              items: {
                type: 'object',
                properties: { label: text('One or two words.', LETTERS.label), asks: text('What it asks for.', LETTERS.asks) },
                required: ['label', 'asks'],
              },
            },
          },
          required: ['name'],
        },
      },
    },
    required: ['title', 'items'],
  },
};

const isPlain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

// ---- Reading what the AI gave ----

class Wrong extends Error {}
const refuse = (why) => { throw new Wrong(why); };

function only(given, where, allowed) {
  if (!isPlain(given)) refuse(where + ' must be an object.');
  const strange = Object.keys(given).find((k) => !allowed.includes(k));
  if (strange) refuse(where + ' can\'t have ' + strange + ', only ' + allowed.join(', ') + '.');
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

// What the AI gave show_list as { title, items }, or { wrong } saying which
// item and why.
function read(given) {
  try { return readAll(given); } catch (e) {
    if (e instanceof Wrong) return { wrong: e.message };
    throw e;
  }
}
function readAll(given) {
  only(given, 'show_list', ['title', 'items']);
  const title = words(given, 'title', 'The list', true);
  if (!Array.isArray(given.items) || !given.items.length) refuse('A list needs at least one item.');
  if (given.items.length > MOST.items) refuse('A list has at most ' + MOST.items + ' items, and this has ' + given.items.length + '.');
  const items = given.items.map((item, i) => {
    let where = 'Item ' + (i + 1);
    only(item, where, ['name', 'about', 'note', 'picture', 'buttons']);
    const name = words(item, 'name', where, true);
    where += ' (' + name + ')';
    const about = words(item, 'about', where);
    if (about.split('\n').length > MOST.lines) refuse(where + ' has about of over ' + MOST.lines + ' lines.');
    const picture = item.picture === null || item.picture === undefined ? '' : item.picture;
    const buttons = item.buttons === null || item.buttons === undefined ? [] : item.buttons;
    if (typeof picture !== 'string') refuse(where + ' needs picture as the name of a photo or video.');
    if (!Array.isArray(buttons)) refuse(where + ' needs buttons as a list.');
    if (buttons.length > MOST.buttons) refuse(where + ' has ' + buttons.length + ' buttons, and the most is ' + MOST.buttons + '.');
    return {
      name, about, note: words(item, 'note', where), picture,
      buttons: buttons.map((b) => {
        only(b, 'A button of ' + where, ['label', 'asks']);
        return { label: words(b, 'label', 'A button of ' + where, true), asks: words(b, 'asks', 'A button of ' + where, true) };
      }),
    };
  });
  return { title, items };
}

// Why its pictures can't be shown, or null. `known`: the names of the photos
// and videos on the box.
function picturesWrong({ items }, known) {
  const i = items.findIndex((item) => item.picture && !known.includes(item.picture));
  return i < 0 ? null : 'Item ' + (i + 1) + ' (' + items[i].name + ') has a picture that isn\'t of a photo or video on the box: ' + items[i].picture + '. Name it as what_can_play does.';
}

// ---- The messages ----

// The list as an A2UI message. `when`: words for when it was made.
function message(id, { title, items }, when) {
  const components = [];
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
        children: item.buttons.map(({ label, asks }, n) => add({
          id: at + '_b' + n, component: 'Button', child: say(at + '_b' + n + '_label', label), action: { event: { name: 'ask', context: { asks } } },
        })),
      }));
    }
    add({ id: at, component: 'Card', child: add({ id: at + '_in', component: 'Column', children: shown }) });
  });
  add({ id: 'root', component: 'Column', children: [say('title', title), say('when', when, 'caption'), add({ id: 'list', component: 'List', children: items.map((item, i) => 'i' + i) })] });
  return { version: VERSION, createSurface: { surfaceId: id, catalogId: CATALOG, components } };
}

// What a button of that message asks for, or null when it has no such button.
function asksOf({ createSurface: { components } }, button) {
  const part = components.find((c) => c.id === button && c.component === 'Button');
  return part ? part.action.event.context.asks : null;
}

module.exports = { SHOW_LIST, MOST, LETTERS, CATALOG, read, picturesWrong, message, asksOf };
