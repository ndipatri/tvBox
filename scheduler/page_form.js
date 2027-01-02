// The form for a page the box hosts: what can be changed on it, as its design
// says (`form` in pages/designs.json), filled in with what the page has now,
// and saved by the box itself. The chat (chat.js) shows it.
//
// A design's form is a list of { title, fields }. A field is { label, at, kind }:
// `at` is where its value is in the page's data, as in the design's parts, such
// as `beans.json decaf.grind`, and `kind` is one of KINDS. Nothing here knows
// of any design or what is in one.
'use strict';
const fs = require('fs');
const path = require('path');
const forms = require('./form.js');
const { NoVideo, BUSY } = require('./page_video.js');

// What a field may have besides its label, at and kind.
const KINDS = {
  words: ['most'], // the most letters
  number: ['min', 'max'],
  slider: ['min', 'max', 'steps', 'start'],
  // `folder` on the page, which its data leaves out of the name; `called`, how
  // a new file's name begins; `shape`, the width of its room on the page over
  // the height; `place`, the `at` of the slider that moves it there; and
  // `reads`, what a photo from the phone fills in (photo_reading.js): the `at` of
  // fields for words in the same section, each with what to look for.
  photo: ['folder', 'called', 'shape', 'place', 'reads'],
  'photo or video': ['folder', 'called', 'shape', 'place'],
};
const PHOTO_ROOM = 4 * 1000 * 1000; // more than a photo made for a page takes
const CHANGED = (title) => title + ' was changed since this form opened. Ask for it again.';

const tidy = (text) => text.trim().replace(/\s+/g, ' ');
const isPicture = (field) => field.kind.startsWith('photo');
const has = (o, k) => o !== null && typeof o === 'object' && Object.prototype.hasOwnProperty.call(o, k);

// Every field, with its section's title, its id in the form, its file and its
// place there: { …, title, id: 'f3', file: 'beans.json', keys: ['decaf', 'grind'] }.
function fieldsOf(form) {
  return form.flatMap(({ title, fields }) => fields.map((field) => ({ title, field }))).map(({ title, field }, i) => {
    const [file, keys] = field.at.split(' ');
    return Object.assign({}, field, { title, id: 'f' + i, file, keys: keys.split('.') });
  });
}
// What the page's data has for a field, or undefined.
const rawOf = ({ file, keys }, data) => keys.reduce((o, k) => (has(o, k) ? o[k] : undefined), data[file]);

// What the form shows for that. What isn't of the field's kind is shown empty.
function shownOf(field, raw) {
  if (isPicture(field)) return '';
  const words = typeof raw === 'string' ? tidy(raw) : typeof raw === 'number' ? String(raw) : '';
  if (field.kind === 'words') return words.length <= 500 ? words : '';
  const n = words === '' ? NaN : Number(words);
  const fits = n >= field.min && n <= field.max;
  return fits ? n : field.kind === 'slider' ? field.start : '';
}
// The file a picture's field names, as the page has it, or null.
const fileIn = (field, raw) => (typeof raw === 'string' && raw.trim() ? field.folder + '/' + raw.trim() : null);

// What a photo for that field of the form fills in: [{ id, label, most, lookFor }].
function readsOf(form, id) {
  const fields = fieldsOf(form);
  const { reads = {} } = fields.find((f) => f.id === id) || {};
  return fields.filter((f) => has(reads, f.at)).map(({ id: field, at, label, most }) => ({ id: field, label, most, lookFor: reads[at] }));
}

// The form of `page`, as form.js reads one, and what each field shows, by its id.
// `data`: the page's files of data, by name.
function formOf(form, page, data) {
  const fields = fieldsOf(form);
  const shown = Object.fromEntries(fields.map((f) => [f.id, shownOf(f, rawOf(f, data))]));
  const text = (id, words) => ({ id, component: 'Text', text: words });
  const components = [
    { id: 'root', component: 'Column', children: ['page', ...form.map((s, i) => 's' + i), 'save'] }, text('page', 'The page ' + page),
    ...form.flatMap(({ title }, i) => {
      const mine = fields.filter((f) => f.title === title).map((f) => f.id);
      return [{ id: 's' + i, component: 'Card', child: 's' + i + '_all' }, { id: 's' + i + '_all', component: 'Column', children: ['s' + i + '_title', ...mine] }, text('s' + i + '_title', title)];
    }),
    ...fields.map((f) => partOf(f, fields, page, shown[f.id], rawOf(f, data))),
    { id: 'save', component: 'Button', child: 'save_words', event: { name: 'save' }, variant: 'primary' }, text('save_words', 'Save'),
  ];
  const starts = fields.filter((f) => !isPicture(f) && shown[f.id] !== '').map((f) => [f.id, shown[f.id]]);
  return { given: { components, data: Object.fromEntries(starts) }, shown };
}
function partOf(field, fields, page, shown, raw) {
  const { id, label, kind, min, max } = field;
  const part = { id, label, path: '/' + id };
  if (kind === 'words') {
    // What is there already may be longer, and mustn't keep the rest from being saved.
    return Object.assign(part, { component: 'TextField', checks: [{ call: 'length', max: Math.max(field.most, shown.length) }] });
  }
  if (kind === 'number') return Object.assign(part, { component: 'TextField', variant: 'number', checks: [{ call: 'numeric', min, max }] });
  if (kind === 'slider') return Object.assign(part, { component: 'Slider', min, max, steps: field.steps });
  const now = fileIn(field, raw) && page + '/' + fileIn(field, raw);
  const mover = field.place && fields.find((f) => f.at === field.place);
  return Object.assign(part, { component: 'PicturePicker', takes: kind === 'photo' ? 'photos' : 'both' },
    now && forms.isShown(now) ? { now } : {}, field.shape ? { shape: field.shape } : {}, mover ? { mover: mover.id, middle: mover.start } : {}, field.reads ? { reads: true } : {});
}

// What the person changed: [{ field, now }], from what was shown and filled in.
function changesIn(form, shown, filled) {
  return fieldsOf(form)
    .map((field) => ({ field, now: field.kind === 'words' ? tidy(filled[field.id]) : filled[field.id] }))
    .filter(({ field, now }) => now !== shown[field.id]);
}

// 'Decaf, name and grind; The cafe, small line'
function changedWords(changes) {
  const titles = [...new Set(changes.map((c) => c.field.title))];
  return titles.map((title) => {
    const labels = changes.filter((c) => c.field.title === title).map((c) => c.field.label[0].toLowerCase() + c.field.label.slice(1));
    return title + ', ' + (labels.length > 1 ? labels.slice(0, -1).join(', ') + ' and ' + labels.at(-1) : labels[0]);
  }).join('; ');
}

// Why a form can't be saved, in words for the person, and the status for it.
class NotSaved extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const refusedBy = ({ status, body }) => new NotSaved(status, JSON.parse(body).error);

// `options`: { pages (pages.js's), pageVideos (page_video.js's), keepFreeBytes,
//   pagePhoto(file) -> promise of a JPEG's bytes, made afresh for a page,
//   fileCalled(name) -> { file, kind } of a photo or video on the box, or null,
//   now() -> Date, log }
function createPageForms({ pages, pageVideos, keepFreeBytes, pagePhoto, fileCalled, now, log }) {
  // The page's data, as it is now: { <file>: its values }; throws NotSaved.
  function dataOf(page, form) {
    return Object.fromEntries([...new Set(fieldsOf(form).map((f) => f.file))].map((file) => {
      const { data, refused } = pages.dataIn(page, file);
      if (refused) throw refusedBy(refused);
      return [file, data];
    }));
  }

  // Opens a page's form: { given (for form.js's read), edit }, where `edit` is
  // what save needs; throws NotSaved.
  function open(page) {
    const there = typeof page === 'string' ? pages.list().find((p) => p.name === page) : null;
    if (!there) throw new NotSaved(404, "There's no page called " + page + '.');
    const form = pages.formOf(page);
    if (!form) {
      const design = there.about && pages.designs().find((d) => d.about === there.about);
      throw new NotSaved(400, design ? 'The page ' + page + ' is from before its design, ' + design.name + ', had a form.' : 'The page ' + page + ' has no form.');
    }
    const data = dataOf(page, form);
    const { given, shown } = formOf(form, page, data);
    return { given, edit: { page, form, shown, was: fieldsOf(form).map((f) => rawOf(f, data)) } };
  }

  // Throws when a section the person changed isn't as the form showed it.
  function checkSame({ page, form, was }, changes) {
    const data = dataOf(page, form);
    const titles = new Set(changes.map((c) => c.field.title));
    const other = fieldsOf(form).find((f, i) => titles.has(f.title) && JSON.stringify(rawOf(f, data)) !== JSON.stringify(was[i]));
    if (other) throw new NotSaved(409, CHANGED(other.title));
  }

  // Looks at what was filled in before the form is taken: throws NotSaved or
  // NoVideo when it can't be saved. `picked`: { <name>: { file, kind } } of what came from the
  // phone. Otherwise gives { changes, take() }, where take() makes the files
  // the save's own and gives { save(onDoing) }, or letGo(), for when it isn't taken.
  async function prepare(edit, filled, picked) {
    const changes = changesIn(edit.form, edit.shown, filled);
    if (!changes.length) return { changes, letGo: () => {} };
    checkSame(edit, changes);
    const media = changes.filter((c) => isPicture(c.field)).map((c) => {
      const found = picked[c.now] || fileCalled(c.now);
      if (!found) throw new NotSaved(404, c.field.label + ': that is no longer on the box. Pick another.');
      return Object.assign({ change: c, own: Boolean(picked[c.now]) }, found);
    });
    const videos = media.filter((m) => m.kind === 'video');
    const letGo = videos.length ? pageVideos.hold() : () => {};
    if (!letGo) throw new NoVideo(503, BUSY);
    try {
      if (videos.length) pageVideos.checkRoom();
      if (media.length && !pages.hasRoom(PHOTO_ROOM * media.length, keepFreeBytes)) throw new NotSaved(507, "There isn't enough room on the box for that.");
      for (const m of videos) m.seen = await pageVideos.look(m.file);
    } catch (e) {
      letGo();
      throw e;
    }
    return { changes, letGo, take: () => take(edit, changes, media, letGo) };
  }

  function take(edit, changes, media, letGo) {
    const dir = pages.workFolder();
    try {
      media.forEach((m, i) => {
        if (!m.own) return;
        const mine = path.join(dir, 'from-' + i);
        fs.renameSync(m.file, mine);
        m.file = mine;
      });
    } catch (e) {
      pages.clearWork(dir);
      throw e;
    }
    return { save: (onDoing) => save(edit, changes, media, dir, onDoing).finally(() => { letGo(); pages.clearWork(dir); }) };
  }

  // Makes what was picked ready, and then changes the page in one step: throws
  // NotSaved or NoVideo, with the page as it was.
  async function save(edit, changes, media, dir, onDoing) {
    const { page } = edit;
    for (const [i, m] of media.entries()) {
      if (m.kind === 'video') {
        const mine = path.join(dir, 'video-' + i);
        fs.mkdirSync(mine);
        const tell = (part) => onDoing('Putting the video on the page, ' + Math.floor(part * 100) + '%');
        tell(0);
        m.from = await pageVideos.make(m.file, m.seen, mine, { name: page, onPart: tell });
      } else {
        onDoing('Putting the photo on the page…');
        m.from = path.join(dir, 'photo-' + i);
        let made;
        try { made = await pagePhoto(m.file); } catch (e) {
          if (e.busy) throw new NotSaved(503, 'The box is busy with other pictures. Try again in a minute.');
          log("WARNING: Pages: couldn't make a photo for " + page + ': ' + e.message);
          throw new NotSaved(500, "The box couldn't read that photo.");
        }
        fs.writeFileSync(m.from, made);
      }
    }
    // Nothing is waited for from here on, so nothing can change in between.
    checkSame(edit, changes);
    const names = new Set();
    for (const m of media) {
      m.name = newName(page, m.change.field, m.kind === 'video' ? '.mp4' : '.jpg', names);
      names.add(m.change.field.folder + '/' + m.name);
    }
    const all = fieldsOf(edit.form);
    const wasOf = (field) => edit.was[all.findIndex((f) => f.id === field.id)];
    const data = {};
    for (const c of changes) {
      const was = wasOf(c.field);
      const put = media.find((m) => m.change === c);
      (data[c.field.file] = data[c.field.file] || []).push(Object.assign({ at: c.field.keys, now: put ? put.name : c.now }, was === undefined ? {} : { was }));
    }
    const done = pages.save(page, {
      files: media.map((m) => ({ file: m.change.field.folder + '/' + m.name, from: m.from })),
      data,
      replaced: [...new Set(media.map((m) => fileIn(m.change.field, wasOf(m.change.field))).filter(Boolean))],
    });
    if (done.status !== 200) throw refusedBy(done);
    return Object.fromEntries(Object.entries(data).flatMap(([file, those]) => those.map((c) => [file + ' ' + c.at.join('.'), c.now])));
  }
  // decaf-2027-01-01-08-15-30.jpg, by the box's clock, with -2 and so on when that is there.
  function newName(page, { folder, called }, ending, taken) {
    const two = (n) => String(n).padStart(2, '0');
    const t = now();
    const start = [called, t.getFullYear(), two(t.getMonth() + 1), two(t.getDate()), two(t.getHours()), two(t.getMinutes()), two(t.getSeconds())].join('-');
    for (let n = 1; ; n++) {
      const name = start + (n > 1 ? '-' + n : '') + ending;
      const cant = taken.has(folder + '/' + name) ? { status: 409 } : pages.add(page, folder + '/' + name);
      if (!cant) return name;
      if (cant.status !== 409) throw refusedBy(cant);
    }
  }

  return { open, prepare };
}

module.exports = { createPageForms, NotSaved, KINDS, tidy, fieldsOf, readsOf, formOf, changesIn, changedWords };
