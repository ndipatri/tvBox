// The chat's forms: what one may be made of, and whether what was filled in
// fits it. An AI describes a form with the tool show_form (chat-form.js), and
// this makes it a message in the A2UI 1.0 format (https://a2ui.org), with a
// catalog of the box's own: fewer of A2UI's parts, and some it doesn't have, to
// pick a photo, files for the TV, what is on the box by its pictures, or a day of the year.
// The box makes some forms itself, for a video or a page (page_form.js). Those
// can have one part more, to choose one photo or video.
//
// The box and the chat's page both use this, so it has no DOM and no Node in
// it. The page's checks are only for the person: the box does its own.
(function (root) {
  'use strict';
  const VERSION = '1.0';
  const CATALOG = 'tvbox:form-1';
  const MOST_PARTS = 60;
  const MOST_LETTERS = 500; // in any one text
  const MOST_OPTIONS = 100; // a playlist each, guests' too
  const MOST_PHOTOS = 8;
  // Photos and videos for the TV, picked with a FilePicker.
  const MB = 1024 * 1024;
  const MOST_FILES = 20; // in a form
  const MOST_BYTES = { photo: 20 * MB, video: 200 * MB };
  const KINDS = { jpg: 'photo', jpeg: 'photo', png: 'photo', mp4: 'video', mov: 'video', m4v: 'video' };
  const FILE_ENDING = /\.([a-z0-9]+)$/i;

  // 'photo', 'video' or null, by a file's name.
  function kindOf(name) {
    const [, ending = ''] = FILE_ENDING.exec(name) || [];
    return has(KINDS, ending.toLowerCase()) ? KINDS[ending.toLowerCase()] : null;
  }
  // Why the box can't take a file of that name and size, or null.
  function fileWrong(name, bytes) {
    const kind = kindOf(name);
    if (!kind) return 'Only JPEG or PNG photos and MP4, MOV or M4V videos can be added.';
    return bytes > MOST_BYTES[kind] ? 'Too big: a ' + kind + ' here can be at most ' + MOST_BYTES[kind] / MB + ' MB.' : null;
  }
  // '2 photos and 1 video'
  function kindsInWords(kinds) {
    return ['photo', 'video'].map((k) => [k, kinds.filter((x) => x === k).length]).filter(([, n]) => n)
      .map(([k, n]) => n + ' ' + k + (n === 1 ? '' : 's')).join(' and ');
  }

  // A day of the year is MM-DD, with no year, as playlists have it. February has
  // 28, as a playlist can't count on the 29th.
  const MONTHS = [['January', 31], ['February', 28], ['March', 31], ['April', 30], ['May', 31], ['June', 30], ['July', 31], ['August', 31], ['September', 30], ['October', 31], ['November', 30], ['December', 31]];
  const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
  // Of 'MM-DD', or 'MM-' when no day is picked yet: its month's [name, days].
  const monthOf = (day) => (typeof day === 'string' && /^\d\d-(\d\d)?$/.test(day) && MONTHS[Number(day.slice(0, 2)) - 1]) || null;

  const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const isPlain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
  const ID = /^[A-Za-z_][A-Za-z0-9_]{0,59}$/; // as A2UI has them, in plain letters
  const isId = (v) => typeof v === 'string' && ID.test(v);
  const isWords = (v) => typeof v === 'string' && v.trim() !== '' && v.length <= MOST_LETTERS;
  const isNumber = (v) => typeof v === 'number' && Number.isFinite(v);
  const isPath = (v) => typeof v === 'string' && /^(\/[A-Za-z0-9_-]{1,40}){1,4}$/.test(v) && !/\/__proto__(\/|$)/.test(v);
  // A picture on a page the box hosts, such as mochi-cafe/photos/decaf-1.jpg.
  const isPicture = (v) => typeof v === 'string' && /^[a-z0-9][a-z0-9-]{0,39}(\/[A-Za-z0-9_-][A-Za-z0-9_.-]*){1,6}\.(jpe?g|png|gif|webp)$/i.test(v);

  // The same, or a video, of a name a page can have.
  const isShown = (v) => isPicture(v) || (typeof v === 'string' && isPicture(v.replace(/\.(mp4|webm)$/i, '.jpg')));

  // ---- The parts ----

  // What each may have, and what it can't go without. `is` checks a value and
  // `must` says what it should be.
  const WORDS = { is: isWords, must: 'some words, at most ' + MOST_LETTERS + ' letters' };
  const CHILD = { is: isId, must: 'the id of one part, of letters, digits and _' };
  const CHILDREN = { is: (v) => Array.isArray(v) && v.length > 0 && v.every(isId), must: 'a list of ids of parts, of letters, digits and _' };
  const PATH = { is: isPath, must: 'where its value is in data, such as /decaf/name' };
  const NUMBER = { is: isNumber, must: 'a number' };
  const oneOf = (...these) => ({ is: (v) => these.includes(v), must: these.join(' or ') });
  const isCheck = (v) => isPlain(v) && ['required', 'numeric', 'length'].includes(v.call) &&
    Object.keys(v).every((k) => ['call', 'message', 'min', 'max'].includes(k)) &&
    (v.message === undefined || isWords(v.message)) && ['min', 'max'].every((k) => v[k] === undefined || (v.call !== 'required' && isNumber(v[k]))) &&
    (v.call === 'required' || v.min !== undefined || v.max !== undefined) && !(v.min > v.max);
  const CHECKS = { is: (v) => Array.isArray(v) && v.length <= 5 && v.every(isCheck), must: 'a list of { call: required }, or { call: numeric or length } with min, max or both, min not over max' };
  const NEEDED = { is: (v) => CHECKS.is(v) && v.every((c) => c.call === 'required'), must: 'a list of { call: required }' };
  const isOption = (v) => isPlain(v) && isWords(v.label) && isWords(v.value) && Object.keys(v).length === 2;
  const OPTIONS = {
    is: (v) => Array.isArray(v) && v.length > 0 && v.length <= MOST_OPTIONS && v.every(isOption) && new Set(v.map((o) => o.value)).size === v.length,
    must: '1 to ' + MOST_OPTIONS + ' options, each { label, value }, no two values the same',
  };
  // A photo's or video's name on the box: an upload's, or GitHub's, all videos.
  const isMedia = (v) => /^photos\/\d{5,}-/.test(v) || kindOf(v) === 'video';
  const EVENT = {
    is: (v) => isPlain(v) && isId(v.name) && Object.keys(v).every((k) => ['name', 'sends'].includes(k)) && (v.sends === undefined || (Array.isArray(v.sends) && v.sends.every(isPath))),
    must: '{ name, sends }, with a name of letters, digits and _, and sends a list of paths',
  };
  const PARTS = {
    Column: { needs: { children: CHILDREN } },
    Row: { needs: { children: CHILDREN } },
    Card: { needs: { child: CHILD } },
    Divider: { needs: {} },
    Text: { needs: { text: WORDS }, may: { variant: oneOf('body', 'caption') } },
    Image: { needs: { url: { is: isPicture, must: 'a picture on a page this box hosts, as <page>/<file>' } }, may: { description: WORDS } },
    TextField: { needs: { label: WORDS, path: PATH }, may: { variant: oneOf('shortText', 'longText', 'number'), placeholder: WORDS, checks: CHECKS } },
    CheckBox: { needs: { label: WORDS, path: PATH } },
    ChoicePicker: { needs: { label: WORDS, path: PATH, options: OPTIONS }, may: { variant: oneOf('mutuallyExclusive', 'multipleSelection'), checks: CHECKS } },
    Slider: { needs: { label: WORDS, path: PATH, max: NUMBER }, may: { min: NUMBER, steps: { is: (v) => Number.isInteger(v) && v >= 1 && v <= 1000, must: 'a whole number, 1 to 1000' } } },
    DateTimeInput: { needs: { label: WORDS, path: PATH }, may: { enableTime: oneOf(true), enableDate: oneOf(false), checks: NEEDED } },
    DayPicker: { needs: { label: WORDS, path: PATH }, may: { checks: NEEDED } },
    PhotoPicker: { needs: { label: WORDS, path: PATH }, may: { checks: CHECKS } },
    FilePicker: { needs: { label: WORDS, path: PATH }, may: { checks: CHECKS } },
    MediaPicker: { needs: { label: WORDS, path: PATH }, may: { playlist: WORDS, only: oneOf('uploads'), checks: CHECKS } },
    Button: { needs: { child: CHILD, event: EVENT }, may: { variant: oneOf('default', 'primary', 'borderless') } },
  };
  // For the box's own forms only, so the AI is told of none of it. `now` is the
  // one there is, `shape` the width of its room over the height, and `mover` the
  // id of the slider that moves it there, which `middle` is the start of. With
  // `reads`, a photo from the phone fills in other fields: the page asks the box.
  const OWN_PARTS = {
    // What is typed in it goes to the box and nowhere else: answerOf() gives
    // it apart, and the page keeps it nowhere.
    SecretField: { needs: { label: WORDS, path: PATH } },
    PicturePicker: {
      needs: { label: WORDS, path: PATH, takes: oneOf('photos', 'videos', 'both') },
      may: { now: { is: isShown, must: 'a picture or video on a page' }, shape: { is: (v) => isNumber(v) && v > 0, must: 'a number over 0' }, mover: CHILD, middle: NUMBER, reads: oneOf(true), checks: NEEDED },
    },
  };
  const FROM_PHONE = /^chat-[0-9a-f]{32}$/; // a file picked on the phone, once the box has it
  const takesKind = (part, kind) => part.takes === 'both' || part.takes === kind + 's';
  const pathOf = (part) => (part.value ? part.value['@path'] : null); // of a part once it is A2UI's
  const keyOf = (path) => path.slice(1).split('/').join('.');
  const isNumeric = (part) => part.component === 'TextField' && part.variant === 'number';

  // The pictures a form shows from pages, in its order: as <page>/<file>.
  const picturesOf = (components) => components.map((p) => (p.component === 'Image' ? p.url : p.component === 'PicturePicker' ? p.now : undefined)).filter(Boolean);

  // ---- Reading what the AI gave ----

  class Wrong extends Error {}
  const refuse = (why) => { throw new Wrong(why); };

  // What the AI gave show_form, { components, data }, as { components,
  // dataModel } in A2UI's words, or { wrong } saying which part and why.
  // `media`, for a MediaPicker: the box's photos and videos in the order to show
  // them, { name, called, playlists: those it is in }, and all the playlists' names.
  // `own`: the box made it itself, and may use OWN_PARTS.
  function read(given, media = { items: [], playlists: [] }, own = false) {
    try { return readAll(given, media, own); } catch (e) {
      if (e instanceof Wrong) return { wrong: e.message };
      throw e;
    }
  }
  function readAll(given, media, own) {
    if (!isPlain(given)) refuse('show_form takes components and data.');
    const { components, data = {}, ...strange } = given;
    if (Object.keys(strange).length) refuse('show_form has no ' + Object.keys(strange)[0] + '.');
    if (!Array.isArray(components)) refuse('components must be a list of parts.');
    if (!isPlain(data)) refuse('data must be an object.');
    if (components.length > MOST_PARTS) refuse('A form has at most ' + MOST_PARTS + ' parts, and this has ' + components.length + '. Ask for less at once.');
    const byId = new Map();
    components.forEach((part, i) => {
      if (!isPlain(part)) refuse('components[' + i + '] must be an object.');
      if (!isId(part.id)) refuse('components[' + i + '] needs an id of letters, digits and _, not ' + JSON.stringify(part.id) + '.');
      // The page keeps things by id, and an object has these already.
      if (part.id in {}) refuse('Call the part ' + part.id + ' something else.');
      if (byId.has(part.id)) refuse('There are two parts called ' + part.id + '.');
      byId.set(part.id, part);
      checkPart(part, own);
    });
    if (!byId.has('root')) refuse('One part must have the id root: the one all the others are in.');
    checkTree(byId);

    const inputs = components.filter((p) => p.path !== undefined);
    if (inputs.filter((p) => p.component === 'PhotoPicker' && (p.checks || []).some((c) => c.call === 'required')).length > MOST_PHOTOS) refuse('A form can take at most ' + MOST_PHOTOS + ' photos.');
    const pickers = components.filter((p) => p.component === 'MediaPicker');
    if (pickers.length > 1) refuse('A form can have one MediaPicker.');
    for (const p of pickers) {
      if (!shownBy(p, media).length) refuse(p.id + ': there are no photos or videos ' + (p.only ? 'people added ' : 'on the box ') + 'to pick from.');
      if (p.playlist !== undefined && !media.playlists.some((name) => same(name, p.playlist))) refuse(p.id + ': there is no playlist called ' + p.playlist + ' on the box. For a new one, leave playlist out.');
    }
    for (const p of components) if (p.mover !== undefined && (byId.get(p.mover) || {}).component !== 'Slider') refuse(p.id + ': its mover must be a Slider.');
    const buttons = components.filter((p) => p.component === 'Button');
    if (!buttons.length) refuse('A form needs a Button, or it can\'t be sent.');
    const paths = inputs.map((p) => p.path);
    inputs.forEach((p, i) => {
      const other = paths.find((q, j) => j !== i && (q === p.path || q.startsWith(p.path + '/')));
      if (other) refuse(p.id + ': its path ' + p.path + ' is another part\'s too, or holds it. Give each part its own.');
    });
    for (const b of buttons) {
      if (byId.get(b.child).component !== 'Text') refuse(b.id + ': its child must be a Text.');
      const gone = (b.event.sends || []).find((path) => !paths.includes(path));
      if (gone) refuse(b.id + ': it sends ' + gone + ', which no part has.');
    }
    // Ticks left out without a word would look saved.
    for (const p of pickers) {
      const sends = (b) => !b.event.sends || b.event.sends.includes(p.path);
      if (!buttons.some(sends) || buttons.some((b) => b.variant === 'primary' && !sends(b))) refuse(p.id + ': the button that saves must send ' + p.path + '. Leave out its sends to send every field.');
    }
    const strays = leaves(data).filter((path) => !paths.includes(path));
    if (strays.length) refuse('data has ' + strays[0] + ', which no part shows. Check the paths.');

    const dataModel = {};
    const made = components.map((p) => inA2ui(p, inputs, media));
    for (const part of made) {
      const path = pathOf(part);
      if (path) put(dataModel, path, startOf(part, at(data, path), media));
    }
    return { components: made, dataModel };
  }

  function checkPart(part, own) {
    const { id, component, ...rest } = part;
    const known = own ? Object.assign({}, PARTS, OWN_PARTS) : PARTS;
    if (!has(known, component)) refuse(id + ': the box has no ' + component + '. It has ' + Object.keys(PARTS).join(', ') + '.');
    const { needs, may = {} } = known[component];
    for (const [k, v] of Object.entries(rest)) {
      const rule = has(needs, k) ? needs[k] : has(may, k) ? may[k] : null;
      if (!rule) refuse(id + ': a ' + component + ' has no ' + k + '.');
      if (!rule.is(v)) refuse(id + ': its ' + k + ' must be ' + rule.must + '.');
    }
    for (const k of Object.keys(needs)) if (!has(rest, k)) refuse(id + ': a ' + component + ' needs ' + k + '.');
    if (component === 'ChoicePicker' && part.options.some((o) => isMedia(o.value))) refuse(id + ': use a MediaPicker to pick photos and videos. The box fills it in, with pictures. For just one, give it the check { call: length, max: 1 }.');
    if (component === 'Slider' && !(part.max > (part.min || 0))) refuse(id + ': its max must be more than its min.');
  }

  // Every part is there, and in exactly one other, up to root.
  function checkTree(byId) {
    const seen = new Set();
    const waiting = ['root'];
    seen.add('root');
    while (waiting.length) {
      const part = byId.get(waiting.pop());
      for (const child of part.children || (part.child ? [part.child] : [])) {
        if (!byId.has(child)) refuse(part.id + ' has ' + child + ' in it, and there is no such part.');
        if (seen.has(child)) refuse(child + ' is in more than one part, or inside itself.');
        seen.add(child);
        waiting.push(child);
      }
    }
    for (const id of byId.keys()) if (!seen.has(id)) refuse(id + ' isn\'t in the form: name it in another part\'s children.');
  }

  const same = (a, b) => a.toLowerCase() === b.toLowerCase();
  // What a MediaPicker or a PicturePicker shows. Two files that play as one can't be one picture.
  const shownBy = (part, { items }) => items.filter((i) => (part.component === 'PicturePicker'
    ? !i.name.includes(' + ') && takesKind(part, kindOf(i.name)) : part.only !== 'uploads' || i.name.startsWith('photos/')));

  // A part in A2UI's words.
  function inA2ui({ path, checks, event, ...rest }, inputs, media) {
    const value = path && { '@path': path };
    return Object.assign(rest, rest.component === 'DateTimeInput' ? { enableTime: true } : {},
      ['MediaPicker', 'PicturePicker'].includes(rest.component) ? { options: shownBy(rest, media).map((u) => ({ label: u.called, value: u.name })) } : {}, value ? { value } : {}, checks ? {
      '@checks': checks.map(({ call, message, ...limits }) => Object.assign({ condition: { '@call': call, args: Object.assign({ value }, limits) } }, message ? { message } : {})),
    } : {}, event ? {
      action: { event: { name: event.name, context: Object.fromEntries((event.sends || inputs.map((p) => p.path)).map((p) => [keyOf(p), { '@path': p }])) } },
    } : {});
  }

  // What a part holds at first, from what the AI put in data.
  function startOf(part, given, media) {
    const none = given === undefined || given === null;
    let start;
    if (part.component === 'CheckBox') start = none ? false : given;
    else if (part.component === 'ChoicePicker') start = none || given === '' ? [] : typeof given === 'string' ? [given] : given;
    else if (part.component === 'Slider') {
      if (!isNumber(given)) refuse(part.id + ': a Slider needs a number to start on. Use a number TextField for something that may be empty.');
      start = given;
    } else if (part.component === 'PhotoPicker') {
      if (!none && given !== '') refuse(part.id + ': a PhotoPicker starts empty. Leave it out of data, and show the picture there is now with an Image.');
      start = '';
    } else if (part.component === 'SecretField') {
      if (!none) refuse(part.id + ': a SecretField starts empty.');
      start = '';
    } else if (part.component === 'PicturePicker') {
      if (!none) refuse(part.id + ': a PicturePicker starts empty. What is there goes in now.');
      start = '';
    } else if (part.component === 'MediaPicker') {
      if (!none) refuse(part.id + ': leave it out of data. The box fills it in, and ticks what its playlist plays.');
      start = part.playlist === undefined ? [] : shownBy(part, media).filter((i) => i.playlists.some((name) => same(name, part.playlist))).map((i) => i.name);
    } else if (part.component === 'FilePicker') {
      if (!none && given !== '' && !(Array.isArray(given) && !given.length)) refuse(part.id + ': a FilePicker starts empty. Leave it out of data.');
      start = [];
    } else if (part.component === 'DateTimeInput') {
      start = none ? '' : typeof given === 'string' ? given.replace(/^\d:/, '0$&') : given; // 9:00 is in playlists too
      if (kindWrong(part, start)) refuse(part.id + ': a DateTimeInput takes a time as HH:MM, 24-hour, such as 17:00, or nothing.');
    } else if (part.component === 'DayPicker') {
      start = none ? '' : given;
      if (kindWrong(part, start)) refuse(part.id + ': a DayPicker takes a day as MM-DD, such as 12-01, or nothing. Use a TextField for a day such as 11-4thu or 02-29.');
    } else if (isNumeric(part)) start = none ? '' : typeof given === 'string' ? valueOf(part, given) : given;
    else start = none ? '' : isNumber(given) ? String(given) : given;
    const wrong = kindWrong(part, start);
    if (wrong) refuse(part.id + ': what data has for it doesn\'t fit. ' + wrong);
    return start;
  }

  // ---- Values ----

  const at = (data, path) => path.slice(1).split('/').reduce((o, k) => (isPlain(o) && has(o, k) ? o[k] : undefined), data);
  function put(data, path, value) {
    const keys = path.slice(1).split('/');
    const last = keys.pop();
    let o = data;
    for (const k of keys) o = has(o, k) ? o[k] : (o[k] = {});
    o[last] = value;
  }
  // The path of everything in `data`.
  const leaves = (data, from = '') => Object.entries(data).flatMap(([k, v]) => {
    if (k.includes('/')) refuse('data has ' + JSON.stringify(k) + ': put it as objects in objects, such as { "decaf": { "name": … } }.');
    return isPlain(v) ? leaves(v, from + '/' + k) : [from + '/' + k];
  });

  // What was typed in a text field: a number, '' or undefined (not a number)
  // from a number's field, and the text itself from another.
  function valueOf(part, typed) {
    if (!isNumeric(part)) return typed;
    // 11,5 is 11.5 in much of the world, but 1,000 could be either.
    if (/,\d{3}$/.test(typed.trim())) return undefined;
    const text = typed.trim().replace(',', '.');
    if (!text) return '';
    return /^-?(\d+\.?\d*|\.\d+)$/.test(text) && isNumber(Number(text)) ? Number(text) : undefined;
  }

  // Why a value isn't of the part's kind, or null.
  function kindWrong(part, value) {
    if (part.component === 'CheckBox') return typeof value === 'boolean' ? null : 'It is true or false.';
    if (part.component === 'PhotoPicker') return typeof value === 'string' ? null : 'Pick the photo again.';
    if (part.component === 'PicturePicker') {
      return typeof value === 'string' && (value === '' || FROM_PHONE.test(value) || part.options.some((o) => o.value === value)) ? null : 'Pick one of these.';
    }
    if (part.component === 'FilePicker') {
      if (!Array.isArray(value) || !value.every((v) => typeof v === 'string') || new Set(value).size !== value.length) return 'Pick the files again.';
      return value.length <= MOST_FILES ? null : 'Pick at most ' + MOST_FILES + '.';
    }
    if (part.component === 'Slider') return isNumber(value) && value >= (part.min || 0) && value <= part.max ? null : range(part.min || 0, part.max);
    if (part.component === 'ChoicePicker' || part.component === 'MediaPicker') {
      const options = new Set(part.options.map((o) => o.value));
      const known = Array.isArray(value) && new Set(value).size === value.length && value.every((v) => options.has(v));
      return known && (part.component === 'MediaPicker' || part.variant === 'multipleSelection' || value.length < 2) ? null : 'Pick from the list.';
    }
    if (part.component === 'DateTimeInput') return value === '' || (typeof value === 'string' && TIME.test(value)) ? null : 'Pick the whole time.';
    if (part.component === 'DayPicker') {
      const month = monthOf(value);
      if (month && value.length === 3) return 'Pick the day too.';
      const day = month && Number(value.slice(3));
      return value === '' || (day >= 1 && day <= month[1]) ? null : 'Pick a month and a day.';
    }
    if (isNumeric(part)) return value === '' || isNumber(value) ? null : 'Type a number.';
    return typeof value === 'string' && value.length <= MOST_LETTERS ? null : 'Use at most ' + MOST_LETTERS + ' letters.';
  }
  const range = (min, max) => (min === undefined ? 'Give a number up to ' + max + '.' : max === undefined ? 'Give a number from ' + min + '.' : 'Give a number from ' + min + ' to ' + max + '.');
  const count = (min, max) => (min === undefined ? 'Use at most ' + max : max === undefined ? 'Use at least ' + min : 'Use ' + min + ' to ' + max) + ' letters.';
  const picks = (min, max) => (min === undefined ? 'Pick at most ' + max : max === undefined ? 'Pick at least ' + min : 'Pick ' + min + ' to ' + max) + '.';

  // What to tell the person is wrong with a part's value, or null.
  function wrongWith(part, value) {
    const kind = kindWrong(part, value);
    if (kind) return kind;
    const empty = typeof value === 'string' ? !value.trim() : Array.isArray(value) && !value.length;
    const outside = (n, { min, max }) => (min !== undefined && n < min) || (max !== undefined && n > max);
    for (const { condition: { '@call': call, args }, message } of part['@checks'] || []) {
      if (call === 'required') {
        if (empty) return message || 'This is needed.';
      } else if (!empty) {
        const numeric = call === 'numeric';
        const says = numeric ? range : Array.isArray(value) ? picks : count;
        if (outside(numeric ? Number(value) : value.length, args) || (numeric && !isNumber(Number(value)))) return message || says(args.min, args.max);
      }
    }
    return null;
  }

  // ---- The messages ----

  const message = (id, { components, dataModel }) => ({ version: VERSION, createSurface: { surfaceId: id, catalogId: CATALOG, components, dataModel } });

  const buttonOf = (components, id) => components.find((p) => p.component === 'Button' && p.id === id);
  // The parts whose values a button sends.
  function sendsOf(components, id) {
    const sent = Object.values(buttonOf(components, id).action.event.context).map((v) => v['@path']);
    return components.filter((p) => sent.includes(pathOf(p)));
  }
  // What the page sends for a tap on a button; `values` by the parts' ids.
  function tapped(surfaceId, components, id, values, when) {
    return {
      version: VERSION,
      action: {
        name: buttonOf(components, id).action.event.name, surfaceId, sourceComponentId: id, timestamp: when.toISOString(),
        context: Object.fromEntries(sendsOf(components, id).map((p) => [keyOf(pathOf(p)), values[p.id]])),
      },
    };
  }

  // The box's check of such a message: { button, label, values (as sent), secrets
  // (what SecretFields hold, which is in none of the others),
  // photos, files, shown (a line for each, for the conversation) }, or { wrong }.
  // `kindSent(part, name)`: whether what was sent for that part under that
  // name is a photo or a video, or null.
  function answerOf(surfaceId, components, given, kindSent) {
    const wrong = (why) => ({ wrong: why });
    const action = isPlain(given) && given.version === VERSION && isPlain(given.action) ? given.action : null;
    const button = action && action.surfaceId === surfaceId && buttonOf(components, action.sourceComponentId);
    if (!button || button.action.event.name !== action.name || !isPlain(action.context)) return wrong('That doesn\'t fit the form.');
    const parts = sendsOf(components, button.id);
    const { context } = action;
    if (Object.keys(context).length !== parts.length || !parts.every((p) => has(context, keyOf(pathOf(p))))) return wrong('That doesn\'t fit the form.');
    const photos = [];
    const files = []; // { name, kind }
    const shown = [];
    const values = {};
    const secrets = {};
    for (const part of parts) {
      const at = keyOf(pathOf(part));
      const value = context[at];
      const why = wrongWith(part, value);
      if (why) return wrong(part.label + ': ' + why);
      if (part.component === 'SecretField') {
        secrets[at] = value;
        continue;
      }
      values[at] = value;
      if (part.component === 'PhotoPicker' && value) {
        if (!kindSent(part, value)) return wrong(part.label + ': Pick the photo again.');
        photos.push(value);
      }
      if (part.component === 'PicturePicker' && FROM_PHONE.test(value)) {
        const kind = kindSent(part, value);
        if (!kind || !takesKind(part, kind)) return wrong(part.label + ': Pick it again.');
        files.push({ name: value, kind });
        shown.push(part.label + ': a new ' + kind);
        continue;
      }
      if (part.component === 'FilePicker') {
        const sent = value.map((name) => ({ name, kind: kindSent(part, name) }));
        if (sent.some((f) => !f.kind)) return wrong(part.label + ': Pick the files again.');
        files.push(...sent);
        shown.push(part.label + ': ' + (kindsInWords(sent.map((f) => f.kind)) || 'none'));
        continue;
      }
      shown.push(part.label + ': ' + inWords(part, value));
    }
    const label = components.find((p) => p.id === button.child).text;
    return { button: button.action.event.name, label, values, secrets, photos, files, shown };
  }
  function inWords(part, value) {
    if (part.component === 'PhotoPicker') return value ? 'a new photo' : 'no new photo';
    if (part.component === 'CheckBox') return value ? 'yes' : 'no';
    if (part.component === 'ChoicePicker') return part.options.filter((o) => value.includes(o.value)).map((o) => o.label).join(', ') || 'none';
    if (part.component === 'MediaPicker') return kindsInWords(value.map(kindOf)) || 'none';
    if (part.component === 'PicturePicker') return value ? part.options.find((o) => o.value === value).label : 'nothing new';
    if (value === '') return '(empty)';
    if (part.component === 'DateTimeInput') return (Number(value.slice(0, 2)) % 12 || 12) + value.slice(2) + (value < '12' ? ' AM' : ' PM');
    if (part.component === 'DayPicker') return monthOf(value)[0] + ' ' + Number(value.slice(3));
    return String(value);
  }

  const form = { VERSION, CATALOG, MOST_PARTS, MOST_PHOTOS, MOST_FILES, MOST_BYTES, MONTHS, isShown, kindOf, takesKind, fileWrong, kindsInWords, PARTS: Object.keys(PARTS), read, message, at, valueOf, wrongWith, sendsOf, tapped, answerOf, inWords, picturesOf, isNumeric, pathOf };
  if (typeof module === 'object' && module.exports) module.exports = form;
  else root.tvboxForm = form;
})(this);
