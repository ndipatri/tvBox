// Asking the box for things in plain words from a phone, at http://<box>/chat.
// The box sends the words to an AI, runs the tools it asks for (the same as an
// agent's, mcp.js), and says what came of it. It keeps to a daily limit, and
// deletes or replaces nothing until the person taps Yes on the page. The AI can
// also show a form there (form.js), and gets back what was filled in, or a
// list (list.js), whose buttons ask for things as typed words do, but for Play,
// which the box does at once with no AI. So is the form of a page (page_form.js),
// which the box fills in and saves, and that of the chat's own settings
// (chat-settings.js), which needs a PIN the AI never has. A photo picked for a
// page is read by the AI beside the conversation (photo_reading.js). A new conversation starts with a few
// suggestions to tap (chat-suggestions.js).
//
// This knows no AI company: it speaks the Port (chat-port.js), and an adapter
// for each company does the rest. website.js names the adapters.
'use strict';
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { pipeline } = require('stream/promises');
const { setTimeout: pause } = require('timers/promises');
const port = require('./chat-port.js');
const forms = require('./form.js');
const { SHOW_FORM, CHOOSE_VIDEO, EDIT_PAGE, CHANGE_SETTINGS, videoForm } = require('./chat-form.js');
const { createPin, settingsForm, takeOffForm, changesIn } = require('./chat-settings.js');
const { NotSaved, changedWords, readsOf } = require('./page_form.js');
const { createPhotoReading } = require('./photo_reading.js');
const { NoVideo } = require('./page_video.js');
const lists = require('./list.js');
const { createChatLog, lastAsked } = require('./chat-log.js');
const { createSuggestions, QUESTIONS, withoutGuesses } = require('./chat-suggestions.js');
const { readPrivate, writePrivate } = require('./private_file.js');

const LIMIT = { start: 2, least: 0.5, most: 50 }; // dollars a day
const PHONE = /^[0-9a-f]{64}$/; // a phone's own number, which it makes up and keeps
const MINUTE = 60 * 1000;
const ASKING = 10 * MINUTE; // how long Yes is waited for
const IDLE = 60 * MINUTE; // a conversation without a message goes
const REPLY = 2 * MINUTE; // how long an AI has to answer
const TOOL = 1.5 * MINUTE; // and a tool to be done: see_uploads may take 45 seconds
const LONGEST_WAIT = 20; // seconds before a second try: longer, and there is none
// Before each new try of a request that never left the box: the home internet
// drops for some seconds at a time. None starts after GIVE_UP.
const DROPOUT = [2, 4, 8, 15];
const GIVE_UP = MINUTE;
const MOST_PHONES = 50; // with a conversation
const MOST_LETTERS = 2000; // in a question
const MOST_ANSWERS = 15; // from the AI, for one question
const MOST_QUESTIONS = 40; // in a conversation
const LONG = 60000; // tokens: a conversation this long takes no more questions
const TOO_LONG = 90000; // and no request that could be this long is sent
const MOST_SHOWN = 8; // pictures with a question
const PICTURE_TOKENS = 5000; // the most one picture counts as
const MOST_PICTURES = 20; // kept for the page to show, in a conversation
// Photos picked in forms are kept in memory, until their conversation ends.
const MB = 1024 * 1024;
const MOST_PHOTO = 3 * MB;
const MOST_IN_A_FORM = forms.MOST_PHOTOS;
const MOST_HELD = 60 * MB; // by all the conversations together
const MOST_ON_PAGE = 8 * MB; // a picture a form shows from a page

const RULES = [
  'You are talking with the person through a small chat page on their phone. Answer in one to three short, plain sentences, with no Markdown.',
  'The page itself asks the person before anything is deleted, a playlist is replaced, or a new website is shown, and that counts as asking them: call the tool at once, and don\'t ask in words first. For a playlist with photos in it, the page also asks whether they go too, so leave uploads out of remove_playlist.',
  'If they say filter, they mean a playlist, its old name. Say playlist yourself.',
  'When the answer would name three things or more, such as playlists, photos or web pages, show them with show_list, not in words, also when they only ask which there are.',
  'If they say no, leave it. Say only what the tools\' answers show was done.',
  'To change a page that list_pages gives form_in_the_chat, use edit_page, also for one small thing if they didn\'t say what it should be. When a video is wanted and they didn\'t name one, use choose_video, and then put_video for a page.',
  'To see or change this chat\'s own settings, its AI model, key, daily limit or number of questions for suggestions, or to take the chat off the box, use change_settings. Its form asks for a PIN, which you don\'t have. Never ask for the PIN, and if someone types one, don\'t repeat it or say whether it is right.',
  'When you need several details, or photos or videos, ask with show_form, not in words one by one. For a new page or a change to one, first read list_pages and the page\'s files, and put what is there now in the form. Ask only for what may change. Ask for a time of day with a DateTimeInput and a day of the year with a DayPicker, empty for one that isn\'t set, but for a day such as 11-4thu, with a TextField.',
  'To make or edit a playlist, ask in the form for all it has, filled in: its name, a MediaPicker for that playlist with the photos and videos in it, its websites, whether new photos join it by themselves, and When it plays, a ChoicePicker with one answer: All the time, On the days and times below, or Only when picked by hand. For each website ask how many seconds it stays on the TV each time, its showSeconds, 10 when it isn\'t set: it counts only when the page takes turns with something else. Start it all on what is so now. Under When it plays, for each part of its schedule, ask the first and last day, the weekdays, and when it starts and stops.',
  'Then use change_playlist_items once with all that were newly ticked and all no longer ticked, at most 100 of each in a call, and save_playlist with only what else changed, if anything did. For a new playlist leave playlist out of the MediaPicker, and give save_playlist what was ticked as its items.',
  'All the time is saved as one entry from 01-01 to 12-31 with no weekdays and no times, and Only when picked by hand as an empty schedule, whatever the parts below hold. Only one playlist plays all the time: the box turns off any other that does. It also hides those below it in the list while it is on, so say so if there are any. A playlist that is off stays off when it is saved: ask if they want it on, then use switch_playlist.',
  'To edit a photo or video people added, ask in the form which playlists it is in, a ChoicePicker with those on the box, and its orientation, a ChoicePicker with one answer: Automatic, with the shape the box measured, Portrait or Landscape, which is the way the TV must face for it to play. Then use change_playlist_items for each playlist that changed, and set_orientation if that did.',
  'To add to the photos on the box or delete some, use a form with a FilePicker for new ones, which playlists they go in, and a MediaPicker with only uploads and no playlist for those to delete. Then use add_uploads if any were picked, and remove_uploads if any were ticked.',
  'Once a form comes back, do all of it: put_picture for each new photo, then change_page_data with was from what you read before. Leave alone what the person left as it was. Then look with see_page, and fix what is wrong. Don\'t put a page on the TV, or turn its playlist on, unless they asked for that.',
  'For new photos or videos to play on the TV, use a form with a FilePicker, and ask in it which of the playlists on the box they go in, or the name of a new one and when it plays. Use add_uploads first, with the playlists that were picked. For a new one, then use save_playlist with the names add_uploads gave as its items. Tell the person of any that won\'t show.',
].join(' ');

const BUSY = 'The box is busy with another request. Try again in a moment.';
const OVER = 'This conversation can\'t go on. Tap Start again.';
const SILENT = 'The AI didn\'t say anything back. Look at the TV, or ask again.';
const TOO_SLOW = 'The box took too long with this. It may still happen, so look before trying again.';
const DID_SOME = ' What you asked for may already be done, so look at the TV before asking again.';
const NOT_DONE = 'This wasn\'t done.';
// Put around questions that got no answer, when the next one is sent. Tried with
// Haiku: a weaker note after each let it do an old request by itself.
const BEFORE = '[Asked before, with no answer, and nothing was done. It is here only so that you know what words like "try again" mean. Don\'t do it unless the message after it asks for it.]';
const NOW = '[The message to answer now.]';
const NO_YES = 'The person didn\'t say yes, so this wasn\'t done.';
const NOT_FILLED = 'The person closed the form. Nothing was done.';
const FORM_FIRST = 'Not done: the form comes first. Ask again once it is filled in.';
const SENT = 'That form was already sent.';
const CLOSED = 'That form is closed. Ask for it again.';
const SHOWN = 'Shown. The person sees it, with the buttons the box put on it.';
const USE_VIDEO = (name) => 'put_video takes that name, to put it on a page. To play it on the TV, ' +
  (name.startsWith('chat-') ? 'add_uploads takes it: it is a video from the phone.' : 'change_playlist_items takes it: it is on the box.');
const NO_MEDIA = 'The box couldn\'t look up the photos and videos.';
const SHOWN_PAGE = 'Shown. The box saves it when the person taps Save. You are told with the next question what they changed.';
const SHOWN_SETTINGS = 'Shown. The box saves it when the person gives the PIN there. You are told with the next question what was changed.';
const PICK_AGAIN = 'A photo or video you picked is gone. Pick it again.';
const UNKNOWN = 'The box doesn\'t know that AI. Pick one from the list.';
const LIST_GONE = 'That list is gone. Ask for it again.';
const NOT_NOW = 'Finish the form first, or tap Not now.';
// Put before what a button on a list asks for. `on`: the thing it was on.
const tappedOn = (on) => '[Tapped on a list you showed before. It was on ' + on + '. The list may be old: look at what is there now before you change anything.]';
// Put before the next question, over what the box did itself.
const DID = '[Since your last answer the person did this on the phone, and the box did it without you. You need do nothing about it.]';
const MOST_DID = 5; // of those the AI is told of
const TROUBLE = {
  unreachable: (n) => 'The box can\'t reach ' + n + ' right now. The TV keeps playing.',
  // Only when it accepts the key after all, or can't be asked: see lookAtKey().
  key: (n) => n + ' refused the question. Try again in a minute, or look at the account there.',
  credit: (n) => 'The ' + n + ' account is out of credit, or at its own limit. Look there.',
  slow: (n) => n + ' is asking the box to slow down. Try again in a minute.',
  busy: (n) => n + ' is too busy right now. Try again in a minute.',
  conversation: () => OVER,
  request: (n) => 'The chat needs an update: ' + n + ' didn\'t take the request.',
  other: (n) => 'Something went wrong at ' + n + '. Try again in a minute.',
};

const keyRefused = (n) => n + ' no longer accepts the box\'s key.';
const notEnough = (limit) => 'Not enough is left of today\'s ' + dollars(limit) + '. It starts again at midnight.';
const json = (status, value) => ({ status, type: 'application/json', body: JSON.stringify(value) });
const fail = (status, error) => json(status, { error });
const dollars = (n) => '$' + n.toFixed(2);
const sha = (text) => crypto.createHash('sha256').update(text).digest('hex');
const same = (a, b) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
const noPhone = () => fail(400, 'That didn\'t say which phone it is from. Open the chat again.');
const notSetUp = () => fail(403, 'The chat isn\'t set up yet.');

// ---- What was spent ----

// The sum for each of the last 7 dates. Money is set aside before a request,
// and put right after it, so the limit holds even when no answer comes.
function createSpending({ file, now, log }) {
  let sums = readPrivate(file);
  if (sums === null) sums = {};
  if (sums === undefined || !Object.values(sums).every((v) => Number.isFinite(v) && v >= 0)) {
    log('ERROR: Chat: what was spent can\'t be read, so nothing more is: ' + file);
    sums = null;
  }
  const date = () => {
    const d = now();
    return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
  };
  const today = () => (sums ? sums[date()] || 0 : Infinity);
  const tidy = (sum) => Math.round(sum * 1e9) / 1e9; // so what is set aside and put back leaves nothing
  function change(day, by) {
    const next = Object.assign({}, sums, { [day]: Math.max(0, tidy((sums[day] || 0) + by)) });
    for (const old of Object.keys(next).sort().slice(0, -7)) delete next[old];
    writePrivate(file, next);
    sums = next;
  }
  return {
    today,
    // Gives settle(cost), or null when it might pass the limit. Throws when
    // it can't be written down.
    setAside(most, limit) {
      if (!(today() + most <= limit)) return null;
      const day = date();
      change(day, most);
      return (cost) => {
        // What can't be put right stays as set aside, which is never too little.
        try { change(day, cost - most); } catch (e) { log('ERROR: Chat: what was spent couldn\'t be saved: ' + e.message); }
      };
    },
  };
}

// ---- Asking first ----

const sameName = (a, b) => typeof a === 'string' && typeof b === 'string' && a.toLowerCase() === b.toLowerCase();
const inWords = (names) => names.join(', ').replace(/, (?=[^,]*$)/, ' and ');
const uploadPath = (name) => (name.startsWith('photos/') ? name : 'photos/' + name);

// Which parts of the playlist `old` would change if `next` were saved over it.
function changedParts(old, next) {
  const sorted = (v) => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort()) : x));
  const set = (l) => [...new Set(l)].sort();
  // The number it would be saved with: true keeps the one it has.
  const joins = (f) => (Number.isInteger(f.uploads_after) ? f.uploads_after : f.uploads_after !== true ? null : Number.isInteger(old.uploads_after) ? old.uploads_after : true);
  const holds = (f) => sorted([set(f.items), set(f.folders), set(f.leave_out), joins(f)]);
  const sites = (f) => sorted(sitesIn(f).map((w) => [w.url, w.refreshMinutes || 1, w.showSeconds || 0, w.hideAddressCode === true, w.wholeVideo === true]));
  return { holds: holds(old) !== holds(next), sites: sites(old) !== sites(next), when: sorted(old.schedule || []) !== sorted(next.schedule || []) };
}
// Those changes as a question, or null when there are none.
function changeInWords(old, next) {
  const { holds, sites, when } = changedParts(old, next);
  const parts = [(holds || sites) && 'what', when && 'when'].filter(Boolean);
  // One from GitHub keeps GitHub's capitals.
  if (old.name !== next.name && !(old.github !== undefined && sameName(old.name, next.name))) {
    const more = { what: ', and change what it plays', when: ', and change when it plays', 'what,when': ', and change what it plays and when' }[parts] || '';
    return 'Rename the playlist ' + old.name + ' to ' + next.name + more + '?';
  }
  if (!parts.length) return null;
  return 'Change ' + parts[0] + ' the playlist ' + old.name + ' plays' + (parts.length > 1 ? ', and when?' : '?');
}
// What was `said` of the playlist `old`, without the parts that are as they are
// now: the question doesn't name those, and they can change until it is answered.
function onlyChanges(old, said) {
  const { holds, sites, when } = changedParts(old, withSaid(old, said));
  const same = [...(holds ? [] : ['items', 'folders', 'leave_out', 'uploads_after']), ...(sites ? [] : ['website', 'websites']), ...(when ? [] : ['schedule'])];
  return Object.fromEntries(Object.entries(said).filter(([k]) => !same.includes(k)));
}
// Which playlists the box turns off once `next` plays all the time, as it
// lets only one: those that do and are on. None when `old`, the playlist it
// takes the place of, did already, or is off, as it stays so.
function turnsOff(next, old, { playlists, off }, always) {
  const isOn = (f) => (f.github === undefined ? f.off !== true : !off.includes(f.name));
  if (!always(next) || (old ? !isOn(old) || always(old) : next.off === true)) return [];
  return playlists.filter((f) => f !== old && isOn(f) && always(f)).map((f) => f.name);
}
const ONLY_ONE = 'Only one playlist can play all the time';
// The playlist `old` with what is `said` of it: the rest stays, as when the box saves it.
const withSaid = (old, said) => Object.assign({}, old, said, said.websites || said.website ? { websites: sitesIn(said), website: undefined } : {});
// '2 photos and 1 video', of names.
const kindsOf = (names) => forms.kindsInWords(names.map(forms.kindOf));
const sitesIn = (f) => [...(f.websites || []), ...(f.website ? [f.website] : [])];

// For each tool that needs a Yes: what the box has of what it names, and the
// words. A question can have pictures to `show`, and `uploads`, those that can be deleted too.
// `look(name, args)` runs a tool that only looks, and `always(playlist)`
// says whether one plays all the time. Each gives { ask } to
// ask, { no } to tell the AI why not, or null to go ahead. A tool that deletes
// and isn't here is refused, and one that is here is never run without a Yes.
const FIRST = {
  async remove_uploads({ names }, look) {
    if (!names.length) return { no: 'Name at least one upload to remove.' };
    const paths = [...new Set(names.map(uploadPath))];
    const { uploads } = await look('list_uploads');
    const missing = paths.filter((p) => !uploads.some((u) => u.name === p));
    if (missing.length) return { no: 'Not an upload on the box: ' + missing.join(', ') + '. Nothing was removed.' };
    const { items } = await look('what_can_play'); // a list names it among all of these
    return { ask: 'Delete ' + paths.map((name) => lists.calledOf({ name }, items)).join(', ') + '? This can\'t be undone.', show: paths };
  },
  async remove_playlist({ name }, look) {
    const { playlists: filters } = await look('get_playlists');
    const found = filters.find((f) => sameName(f.name, name) && f.github === undefined) || filters.find((f) => sameName(f.name, name));
    if (!found) return { no: 'No playlist called ' + name + ' on the box.' };
    if (found.github !== undefined) return { no: found.name + ' comes from GitHub. Turn it off on this box with switch_playlist.' };
    const ask = 'Delete the playlist ' + found.name + '? This can\'t be undone.';
    const { items } = await look('what_can_play');
    const uploads = items.filter((i) => i.from === 'upload' && found.items.includes(i.name));
    if (!uploads.length) return { ask };
    const n = uploads.length;
    const shared = uploads.map((u) => u.playlists.filter((p) => p !== found.name)).filter((others) => others.length);
    const them = n === 1 ? 'it' : 'them';
    const names = uploads.map((u) => u.name);
    return {
      ask: ask + ' ' + kindsOf(names) + (n === 1 ? ' is' : ' are') + ' in it. Delete ' + them + ' too, or keep ' + them + ' on the box?' +
        (shared.length ? (n === 1 ? ' It is' : ' ' + shared.length + ' of them ' + (shared.length === 1 ? 'is' : 'are')) + ' also in ' + inWords([...new Set(shared.flat())]) + '.' : ''),
      show: names,
      uploads: names,
    };
  },
  async remove_page({ name }, look) {
    const { pages } = await look('list_pages');
    if (!pages.some((p) => p.name === name)) return { no: 'No page called ' + name + ' on the box.' };
    return { ask: 'Take the page ' + name + ' off the box? It can be put back for 30 days.' };
  },
  async switch_playlist({ name, on }, look, always) {
    if (!on) return null;
    const box = await look('get_playlists');
    const found = box.playlists.find((f) => f.name === name);
    const others = found ? turnsOff(Object.assign({}, found, { off: false }), undefined, box, always).filter((n) => n !== name) : [];
    return others.length ? { ask: 'Turn off ' + others.join(' and ') + '? ' + ONLY_ONE + ', and ' + name + ' will.' } : null;
  },
  async save_playlist(args, look, always) {
    const { playlist: said, replaces, use_github: useGithub } = args;
    const box = await look('get_playlists');
    const filters = box.playlists;
    // The one this takes the place of. With none, the box adds it, or says why not.
    const old = filters.find((f) => sameName(f.name, replaces === undefined ? said.name : replaces));
    const filter = old ? withSaid(old, said) : said;
    if (useGithub) return old && old.edited ? { ask: 'Put the playlist ' + old.name + ' back as GitHub has it? This box\'s own changes to it would go.' } : null;
    const sites = (f) => sitesIn(f).map((w) => w.url);
    const known = old ? sites(old) : [];
    let strange = sites(filter).filter((url) => !known.includes(url));
    if (strange.length) {
      const hosts = (await look('list_pages')).pages.flatMap((p) => [p.address, p.address_for_a_playlist]).map((a) => new URL(a).host);
      const hostOf = (url) => { try { return new URL(url).host; } catch (e) { return null; } };
      strange = strange.filter((url) => !hosts.includes(hostOf(url)));
    }
    const change = old && changeInWords(old, filter);
    const asks = change ? [change] : [];
    if (strange.length) asks.push('Show ' + (strange.length > 1 ? 'these websites' : 'this website') + ' on the TV? ' + strange.join(' '));
    const others = turnsOff(filter, old, box, always).join(' and ');
    if (others) asks.push('Turn off ' + others + (asks.length ? ' too? ' + ONLY_ONE + '.' : '? ' + ONLY_ONE + ', and ' + filter.name + ' will.'));
    return asks.length ? { ask: asks.join(' '), args: old ? Object.assign({}, args, { playlist: onlyChanges(old, said) }) : args } : null;
  },
};

// `options`: { agents (mcp.js's), adapters, log, now() -> Date, tick() -> ms on
//   a clock that only goes forward, clockIsSet(), file and spentFile (where
//   the setup and the sums are kept), pinFile (the PIN for the settings), logDir (where what is said is kept,
//   chat-log.js), pagePicture(page, file) -> { file, type,
//   bytes } of a picture on a page the box hosts, or null, playNow({ playlist }
//   or { item }, each with called) -> { until } or { no }, playsAllTheTime(playlist) ->
//   whether it is scheduled so, still(file) -> promise of a JPEG's bytes, one
//   frame of a video on a page, pageForms (page_form.js's), suggestionsFile,
//   wait(ms, signal) -> promise, every(ms, work) which does it every so often }
// route({ method, path, headers, body }) -> promise of an answer. website.js
// has checked where the request came from.
function createChat({
  agents, adapters, log, now = () => new Date(), tick = () => performance.now(), clockIsSet = () => true, file, pinFile, spentFile, pagePicture = () => null, filesDir, logDir, hasRoom = () => null, playNow, playsAllTheTime = () => false, still, pageForms, suggestionsFile, app = null,
  wait = (ms, signal) => pause(ms, undefined, { signal, ref: false }),
  every = (ms, work) => setInterval(work, ms).unref(),
}) {
  // { provider, model, key, limit, since (when the key was put in), questions
  // (how many the suggestions are made from) }, or null
  let saved = readPrivate(file);
  if (saved === undefined) {
    log('ERROR: Chat: its setup can\'t be read, so it has to be set up again: ' + file);
    saved = null;
  }
  if (saved && (saved.pin || saved.passes)) { // from before the chat had no PIN
    const { pin, passes, ...rest } = saved;
    saved = rest;
    try { writePrivate(file, saved); } catch (e) { log('ERROR: Chat: couldn\'t take the old PIN out of its setup: ' + e.message); }
  }
  const questionsOf = (setup) => (setup.questions === undefined ? QUESTIONS.start : setup.questions);
  const spending = createSpending({ file: spentFile, now, log });
  const tools = [...agents.tools, SHOW_FORM, CHOOSE_VIDEO, EDIT_PAGE, CHANGE_SETTINGS, lists.SHOW_LIST];
  const pin = createPin({ file: pinFile, log, tick });
  const note = createChatLog({ dir: logDir, now, log, pin: pin.now });
  const adapterOf = (id) => adapters.find((a) => a.id === id);
  const modelOf = (adapter, id) => adapter && adapter.models.find((m) => m.id === id && priced(m));
  const priced = (m) => m.prices && ['in', 'keep', 'reuse', 'out'].every((k) => Number.isFinite(m.prices[k]) && m.prices[k] >= 0);
  for (const a of adapters) for (const m of a.models) if (!priced(m)) log('ERROR: Chat: ' + m.name + ' has no price, so it isn\'t offered.');
  // What the key screen starts with, which doesn't ask for them.
  let kept = { limit: LIMIT.start, questions: QUESTIONS.start };
  if (saved && !modelOf(adapterOf(saved.provider), saved.model)) {
    log('WARNING: Chat: the box no longer has ' + saved.model + ', so the chat has to be set up again.');
    kept = { limit: saved.limit, questions: questionsOf(saved) };
    saved = null;
  }

  // Whether its company refuses the key that is saved. Then no AI can be asked
  // for the settings, so every phone gets the key screen. Not kept: after a
  // restart the next question finds out again.
  let refused = false;
  function save(next) {
    if (next) writePrivate(file, next); else fs.rmSync(file, { force: true });
    saved = next;
    refused = false;
  }
  // Phones are only told apart, each by a number of its own: who may use the
  // chat is whoever is on the home Wi-Fi. Null without a good one.
  function phoneOf(headers) {
    const given = headers['x-chat-pass'];
    return typeof given === 'string' && PHONE.test(given) ? sha(given) : null;
  }

  // ---- Conversations ----

  const talks = new Map(); // by the hash of the phone's number
  let working = null; // the conversation being worked on
  // The one whose page's form is being saved. Ending it doesn't end the save.
  let saving = null;
  const isBusy = () => Boolean(working || saving);
  // What was picked in forms, by name: { talk, form (its id), part (the
  // field's id), size, kind, coming (while it is on its way) }, and bytes for
  // a photo for a page, or file and called (its name on the phone) for one for
  // the TV, which waits on the disk: a video doesn't fit in memory. `reading` is
  // the promise of what the AI read on it, so that is paid for once. The name
  // can't be guessed, so the tools take one from nobody else.
  const photos = new Map();
  // A card that can't delete is logged, no more: the TV must go on.
  function remove(file) {
    try { fs.rmSync(file, { recursive: true, force: true }); } catch (e) { log('ERROR: Chat: couldn\'t delete ' + file + ': ' + e.message); }
  }
  function letGo(name) {
    const p = photos.get(name);
    photos.delete(name);
    if (p && p.file) remove(p.file);
  }
  const forget = (which) => { for (const [name, p] of photos) if (which(p)) letGo(name); };
  // No form is open yet, so whatever is there was left when the box stopped.
  if (filesDir) remove(filesDir);

  function newTalk() {
    return {
      id: crypto.randomBytes(8).toString('hex'), // so the page knows a new one
      suggestions: suggestions.now(), // they stay as they are under a finger
      host: '', instructions: null, turns: [], owed: [], unanswered: [], did: [], messages: [], lists: new Map(), pictures: new Map(), asking: null, sent: new Set(), doing: null,
      asked: 0, changed: false, tokens: 0, full: false, over: false, last: tick(), provider: saved.provider, model: saved.model, key: saved.key,
    };
  }
  // Ends a conversation: whatever is running for it sends and does nothing more.
  function drop(hash) {
    const talk = talks.get(hash);
    if (!talk) return;
    talk.over = true;
    forget((p) => p.talk === talk);
    if (working === talk) working = null;
    talks.delete(hash);
  }
  const dropAll = (but) => { for (const hash of [...talks.keys()]) if (hash !== but) drop(hash); };
  // Those that nothing is being done for, as [hash, talk].
  function resting() {
    const sending = new Set([...photos.values()].filter((p) => p.coming).map((p) => p.talk));
    return [...talks].filter(([, t]) => t !== working && t !== saving && !sending.has(t));
  }
  function dropIdle() {
    for (const [h, t] of resting()) if (tick() - t.last > IDLE) drop(h);
  }
  // Ends the one that is missed least: an empty one first, and one with a form
  // open last, as a lot may be typed in it. Of those, the longest quiet.
  function makeRoom() {
    const missed = (t) => (t.asking && t.asking.form ? 2 : t.messages.length ? 1 : 0);
    const [least] = resting().sort(([, a], [, b]) => missed(a) - missed(b) || a.last - b.last);
    if (least) drop(least[0]);
  }
  // Photos are big, so they don't wait for the next phone to look.
  setInterval(dropIdle, 10 * MINUTE).unref();
  function talkOf(hash) {
    dropIdle();
    if (!talks.has(hash)) {
      if (talks.size >= MOST_PHONES) makeRoom();
      talks.set(hash, Object.assign(newTalk(), { phone: hash }));
    }
    const talk = talks.get(hash);
    if (talk.asking && !talk.asking.form && tick() - talk.asking.since > ASKING) leave(talk, 'Nobody tapped Yes, so nothing was done.');
    return talk;
  }

  // Puts a message on the page, and in the log of what was said.
  function tell(talk, message) {
    talk.messages.push(message);
    note(talk, Object.assign({}, message, message.pictures && { pictures: message.pictures.length || undefined }));
  }
  const say = (talk, text, more) => tell(talk, Object.assign({ who: 'box', text }, more));
  // What the tools answered, as the AI is told it. Some are sent twice.
  const noted = new WeakSet();
  function noteResults(talk, results) {
    for (const r of results) {
      if (noted.has(r)) continue;
      noted.add(r);
      note(talk, { answered: r.parts.map((p) => (p.type === 'image' ? '[picture]' : p.text)).join('\n'), wrong: r.error || undefined });
    }
  }
  // What the AI is owed when what it asked about, or for, is left: that, and
  // everything after it, isn't done.
  const leftOver = ({ form, results, calls }) => [...results, ...calls.map((c, i) => port.wordsResult(c.id, !form ? NO_YES : i ? FORM_FIRST : NOT_FILLED))];
  // What the AI is told of a page's form that is closed: it isn't owed that.
  const closedOf = ({ edit, settings }) => (edit ? ['The form of the page ' + edit.page + ' was closed, and nothing was changed.'] :
    settings ? ['The form ' + (settings === 'take_off' ? 'to take the chat off the box' : 'of the chat\'s settings') + ' was closed, and nothing was changed.'] : []);
  const didWith = (talk, more) => [...talk.did, ...more].slice(-MOST_DID);
  function leave(talk, why) {
    const { asking } = talk;
    talk.asking = null;
    talk.owed = leftOver(asking);
    talk.did = didWith(talk, closedOf(asking));
    if (asking.form) {
      forget((p) => p.talk === talk && p.form === asking.id);
      log('Chat: the form was closed.');
    }
    if (why) say(talk, why);
  }

  function keepPictures(talk, { content, turned }) {
    const made = [];
    for (const p of content) {
      if (p.type !== 'image') continue;
      const id = crypto.randomBytes(8).toString('hex');
      talk.pictures.set(id, { type: p.mimeType, data: Buffer.from(p.data, 'base64') });
      made.push({ id, turned: turned || 0 });
    }
    for (const id of [...talk.pictures.keys()].slice(0, -MOST_PICTURES)) talk.pictures.delete(id);
    return made;
  }

  // ---- One request to the AI ----

  // The most tokens a request could have. What the last answer counted is
  // known; the rest is one token for every 2 characters.
  function mostTokens(talk, turn) {
    // A picture's bytes aren't words: it counts as PICTURE_TOKENS.
    const letters = (v) => JSON.stringify(v, function bytesOut(k, x) { return k === 'data' && this.type === 'image' ? '' : x; }).length;
    const pictures = (turns) => turns.flatMap((t) => t.results || []).flatMap((r) => r.parts).filter((p) => p.type === 'image').length;
    if (talk.tokens) return talk.tokens + Math.ceil(letters(turn) / 2) + PICTURE_TOKENS * pictures([turn]);
    const turns = [...talk.turns, turn];
    return Math.ceil((letters(turns) + talk.instructions.length + letters(tools)) / 2) + PICTURE_TOKENS * pictures(turns);
  }
  // { settle }, or why it can't be sent.
  function setAside(talk, turn) {
    const model = modelOf(adapterOf(talk.provider), talk.model);
    const tokens = mostTokens(talk, turn);
    if (tokens > TOO_LONG) return { why: 'long' };
    const most = (tokens * Math.max(model.prices.in, model.prices.keep) + model.maxTokens * model.prices.out) / 1e6;
    const settle = spending.setAside(most, saved.limit);
    return settle ? { settle, most } : { why: 'limit' };
  }

  // Seconds until a request that never left the box is tried again, or
  // undefined: no more of them. `tried`: how often it was, since `first`.
  const dropout = (tried, first) => (tick() - first < GIVE_UP ? DROPOUT[tried - 1] : undefined);

  // One try at an answer, as the Port reads it back. Trouble when it takes too long.
  async function once(adapter, request, longest = REPLY) {
    const stop = new AbortController();
    const done = new AbortController();
    let given;
    try {
      given = await Promise.race([
        adapter.ask(port.buildAsk(Object.assign({ signal: stop.signal }, request))),
        wait(longest, done.signal).then(() => ({ trouble: 'unreachable' })),
      ]);
    } catch (e) {
      // Only its kind: its words could have the key in them.
      log('ERROR: Chat: the ' + adapter.name + ' adapter failed: ' + (e && e.name));
      given = null;
    }
    stop.abort();
    done.abort();
    return port.readBack(given);
  }

  // Sends one turn, and again when that is right: twice at most, but for one
  // that never left the box (dropout). Gives what came back.
  async function send(talk, turn, aside, spent) {
    const adapter = adapterOf(talk.provider);
    const model = modelOf(adapter, talk.model);
    const first = tick();
    let dropped = 0; // tries that never left the box
    for (let tries = 1; ; tries += 1) {
      const got = await once(adapter, { key: talk.key, model, instructions: talk.instructions, tools, turns: [...talk.turns, turn] });
      const cost = got.used ? port.costOf(model.prices, got.used) : aside.most;
      aside.settle(cost);
      spent.cost += cost;
      if (!got.trouble) {
        spent.answers += 1;
        talk.tokens = got.used ? got.used.in + got.used.kept + got.used.reused + got.used.out : 0;
        return got;
      }
      const kind = adapter.name + ': ' + got.trouble + (got.status ? ' (' + Number(got.status) + ')' : '');
      log('Chat: ' + kind);
      note(talk, { trouble: kind });
      if (!got.again || talk.over) return got;
      const unsent = got.trouble === 'unreachable';
      if (unsent) dropped += 1;
      const after = unsent ? dropout(dropped, first) : got.after === undefined ? 2 : got.after;
      if (after === undefined || after > LONGEST_WAIT || (!unsent && tries - dropped > 1)) return got;
      if (unsent) talk.doing = 'Can\'t reach ' + adapter.name + '. Trying again…';
      await wait(after * 1000);
      if (talk.over) return got;
      const next = setAside(talk, turn);
      if (next.why) return got;
      Object.assign(aside, next);
    }
  }

  // ---- The loop ----

  const DOING = { see_tv: 'Looking at the TV…', see_uploads: 'Looking at the photos…', see_page: 'Looking at the page…', play: 'Putting it on the TV…' };
  const looksOnly = (name) => agents.tools.some((t) => t.name === name && t.annotations.readOnlyHint);
  const destroys = (name) => agents.tools.some((t) => t.name === name && t.annotations.destructiveHint);

  // Runs a tool, but waits only so long: one that hangs mustn't keep the chat
  // busy for everyone.
  async function use(talk, name, args) {
    const done = new AbortController();
    try {
      return await Promise.race([
        // The box's log is for everyone on the Wi-Fi, and the AI may repeat a PIN someone typed.
        agents.call(name, args, talk.host, withoutGuesses),
        wait(TOOL, done.signal).then(() => {
          log('WARNING: Chat: ' + name + ' took too long.');
          return { content: [{ type: 'text', text: TOO_SLOW }], isError: true };
        }),
      ]);
    } finally { done.abort(); }
  }
  async function look(talk, name, args = {}) {
    const r = await use(talk, name, args);
    if (r.isError) throw new Error(name + ' failed');
    return JSON.parse(r.content[0].text);
  }

  async function runTool(talk, call) {
    talk.doing = DOING[call.name] || (looksOnly(call.name) ? 'Looking…' : 'Making the change…');
    const r = await use(talk, call.name, call.args);
    if (!r.isError) {
      if (!looksOnly(call.name)) talk.changed = true;
      const pictures = keepPictures(talk, { content: r.content, turned: r.content.turned });
      if (pictures.length) tell(talk, { who: 'box', text: '', pictures });
    }
    return port.resultOf(call.id, r);
  }

  // Shows a list, below the words that came with it. Gives the AI's result.
  async function showList(talk, call, words) {
    const no = (why) => port.wordsResult(call.id, why + ' Nothing was shown.');
    if (call.bad) return no('Those arguments can\'t be read. Send them again, as an object.');
    const given = lists.read(call.args);
    if (given.wrong) return no(given.wrong);
    let has = null;
    if (lists.LOOKS[given.of]) {
      try { has = await look(talk, lists.LOOKS[given.of]); } catch (e) { return no('The box couldn\'t look these up. Say it in words.'); }
    }
    const list = lists.fill(given, has);
    if (list.wrong) return no(list.wrong);
    const when = 'As of ' + now().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
    const id = crypto.randomBytes(16).toString('hex');
    const { message, taps } = lists.message(id, list, when);
    talk.lists.set(id, taps);
    talk.messages.push({ who: 'ai', text: words, list: message });
    note(talk, { list: list.title, items: list.items.map((i) => i.name) });
    log('Chat: a list was shown.');
    return port.resultOf(call.id, { content: [{ type: 'text', text: SHOWN }] });
  }

  // The photos and videos for a form to show, uploads first and the newest of
  // those first, and the playlists: form.js's `media`.
  async function mediaToPick(talk) {
    const { items, playlists } = await look(talk, 'what_can_play');
    const called = lists.calledIn(items);
    const uploads = items.filter((i) => i.from === 'upload').reverse();
    return {
      items: uploads.concat(items.filter((i) => i.from !== 'upload')).map((i) => ({ name: i.name, called: called.get(i.name), playlists: i.playlists })),
      playlists,
    };
  }

  // The form one of the AI's calls asks for, { form, edit, settings }, where
  // `edit` or `settings` is for one the box saves, or { wrong }.
  async function formFor(talk, { name, args }) {
    if (name === CHANGE_SETTINGS.name) {
      const { show: settings = 'settings' } = args;
      if (!['settings', 'take_off'].includes(settings)) return { wrong: 'show is settings or take_off.' };
      const form = forms.read(settings === 'take_off' ? takeOffForm() : settingsForm({
        providers: providers(), setup: Object.assign({}, saved, { questions: questionsOf(saved) }), limit: LIMIT, questions: QUESTIONS,
      }), undefined, true);
      if (form.wrong) log('ERROR: Chat: the form of the settings can\'t be shown: ' + form.wrong);
      return form.wrong ? { wrong: 'The box couldn\'t show its settings.' } : { form, settings };
    }
    if (name === EDIT_PAGE.name) {
      const got = await pageForm(talk, args.page);
      return got.wrong ? { wrong: got.wrong + (got.status === 404 ? ' list_pages says which there are.' : ' Use read_page, and then change_page_data, put_picture and put_video.') } : got;
    }
    const own = name === CHOOSE_VIDEO.name;
    if (own && !(typeof args.for === 'string' && args.for.trim() && args.for.length <= 200)) return { wrong: 'choose_video needs for: a few words.' };
    const given = own ? videoForm(args.for.trim()) : args;
    let media;
    if (own || (Array.isArray(given.components) && given.components.some((c) => c && c.component === 'MediaPicker'))) {
      try { media = await mediaToPick(talk); } catch (e) { return { wrong: NO_MEDIA }; }
    }
    const form = forms.read(given, media, own);
    return form.wrong ? form : { form };
  }
  async function pageForm(talk, page) {
    try {
      const { given, edit } = pageForms.open(page);
      const form = forms.read(given, await mediaToPick(talk).catch(() => { throw new NotSaved(500, NO_MEDIA); }), true);
      if (form.wrong) {
        log('ERROR: Chat: the form of ' + page + ' can\'t be shown: ' + form.wrong);
        return { wrong: 'The box couldn\'t show the form of ' + page + '.', status: 500 };
      }
      return { form, edit };
    } catch (e) {
      if (!(e instanceof NotSaved)) throw e;
      return { wrong: e.message, status: e.status };
    }
  }
  function showForm(talk, asking) {
    talk.asking = Object.assign({ id: crypto.randomBytes(16).toString('hex') }, asking);
    log('Chat: a form was shown.');
  }

  // Does an answer's calls in order. Gives their results, or null when one
  // waits for a Yes or a form, a list was the end of it, or the conversation
  // is over. `words`: what the AI said with them.
  async function runCalls(talk, calls, results, words = '') {
    let unsaid = words; // until a list is shown with them
    for (const [i, call] of calls.entries()) {
      if (talk.over) return null;
      if ([SHOW_FORM, CHOOSE_VIDEO, EDIT_PAGE, CHANGE_SETTINGS].some((t) => t.name === call.name) && !call.bad) {
        const { form, edit, settings, wrong } = await formFor(talk, call);
        if (talk.over) return null;
        // What comes after was asked for before anything was filled in.
        const after = calls.slice(i + 1).map((c) => port.wordsResult(c.id, FORM_FIRST));
        if (wrong) return [...results, port.wordsResult(call.id, wrong + ' Nothing was shown.'), ...after];
        if (edit || settings) {
          // The box saves it, so the AI is owed nothing more for it.
          const all = [...results, port.resultOf(call.id, { content: [{ type: 'text', text: edit ? SHOWN_PAGE : SHOWN_SETTINGS }] }), ...after];
          noteResults(talk, all);
          showForm(talk, { form, edit, settings, results: all, calls: [] });
        } else showForm(talk, { form, results, calls: calls.slice(i) });
        return null;
      }
      if (call.name === lists.SHOW_LIST.name) {
        const result = await showList(talk, call, unsaid);
        if (!result.error) unsaid = '';
        results.push(result);
        // The list is the answer, unless something went wrong that the AI should say.
        if (i < calls.length - 1 || results.some((r) => r.error) || talk.over) continue;
        talk.owed = results;
        noteResults(talk, results);
        return null;
      }
      const why = call.bad ? 'Those arguments can\'t be read. Send them again, as an object.' : agents.wrong(call.name, call.args);
      if (why) { results.push(port.wordsResult(call.id, why)); continue; }
      const first = Object.prototype.hasOwnProperty.call(FIRST, call.name) ? FIRST[call.name] : null;
      if (!first && destroys(call.name)) {
        results.push(port.wordsResult(call.id, 'The chat can\'t do that.'));
        continue;
      }
      let found = null;
      try {
        if (first) found = await first(call.args, (name, args) => look(talk, name, args), playsAllTheTime);
      } catch (e) {
        log('ERROR: Chat: couldn\'t check ' + call.name + ': ' + e.message);
        found = { no: 'The box couldn\'t check this, so it wasn\'t done.' };
      }
      if (talk.over) return null;
      if (found && found.no) { results.push(port.wordsResult(call.id, found.no)); continue; }
      if (found) {
        let pictures = [];
        if (found.show) {
          const seen = await use(talk, 'see_uploads', { names: found.show.slice(0, MOST_SHOWN) });
          if (talk.over) return null;
          if (!seen.isError) pictures = keepPictures(talk, seen);
        }
        const shown = pictures.length;
        if (found.uploads && shown && shown < found.uploads.length) found.ask += ' Here ' + (shown === 1 ? 'is 1' : 'are ' + shown) + ' of them.';
        note(talk, { who: 'box', text: found.ask });
        talk.asking = { id: crypto.randomBytes(16).toString('hex'), words: found.ask, pictures, uploads: found.uploads || [], since: tick(), results, calls: [Object.assign({}, call, { args: found.args || call.args }), ...calls.slice(i + 1)], unsaid };
        return null;
      }
      results.push(await runTool(talk, call));
    }
    return talk.over ? null : results;
  }

  // Sends a turn and does what the answers ask, until one asks for nothing.
  // `spent` counts this request's answers and cost, for the log.
  async function loop(talk, turn, aside, spent) {
    const { name } = adapterOf(talk.provider);
    let next = turn;
    let money = aside;
    for (;;) {
      talk.doing = 'Thinking…';
      noteResults(talk, next.results);
      const got = await send(talk, next, money, spent);
      if (talk.over) return;
      // An answer that isn't whole is never kept: the results it was given
      // go with the next question.
      // So do the words of a question that got no answer, but not of one that
      // may itself be why.
      const stop = (words, keep) => { talk.owed = next.results; if (!keep) talk.unanswered = []; say(talk, words + (talk.changed && words !== SILENT ? DID_SOME : '')); };
      if (got.trouble) {
        // A first question that isn't taken says nothing about the conversation.
        const kind = got.trouble === 'conversation' && !talk.turns.length ? 'request' : got.trouble;
        if (kind === 'conversation') talk.full = true;
        if (kind === 'key' && await lookAtKey(talk)) return void stop(keyRefused(name), true);
        if (talk.over) return;
        return void stop(TROUBLE[kind](name), kind !== 'conversation' && kind !== 'request');
      }
      if (got.end === 'declined') return void stop('The AI wouldn\'t answer that one.');
      if (got.end === 'cut') return void stop('That answer was cut short. Try asking for less at once.');
      if (got.end === 'done' && !got.words) return void stop(SILENT);
      talk.turns.push(next, { answered: got.raw });
      if (got.calls.length && got.words) note(talk, { who: 'ai', text: got.words });
      for (const c of got.calls) note(talk, { tool: c.name, args: c.args });
      talk.owed = [];
      talk.unanswered = [];
      talk.did = [];
      if (talk.tokens > LONG) talk.full = true;
      if (got.end === 'done') return void tell(talk, { who: 'ai', text: got.words });
      const tooMany = (owed) => { talk.owed = owed; say(talk, 'That took too many steps, so I stopped. Try asking for less at once.'); };
      const most = spent.answers >= MOST_ANSWERS;
      // A list or a form the box saves ends an answer as words do, so there is room for one.
      if (most && !(got.calls.length === 1 && [lists.SHOW_LIST, EDIT_PAGE, CHANGE_SETTINGS].some((t) => t.name === got.calls[0].name))) return void tooMany(got.calls.map((c) => port.wordsResult(c.id, NOT_DONE)));
      const results = await runCalls(talk, got.calls, [], got.words);
      if (!results) return;
      if (most) return void tooMany(results);
      next = { said: null, results };
      money = setAside(talk, next);
      if (money.why) return void stopShort(talk, results, money.why);
    }
  }
  function stopShort(talk, results, why) {
    talk.owed = results;
    noteResults(talk, results);
    if (why === 'long') talk.full = true;
    say(talk, why === 'long' ? OVER : 'I stopped there: not enough is left of today\'s ' + dollars(saved.limit) + '.');
  }

  // Runs `work(spent)` as the one request being worked on.
  function begin(talk, spent, work) {
    talk.last = tick();
    const began = tick();
    work().catch((e) => {
      log('ERROR: Chat: ' + (e && e.message));
      if (talk.over) return;
      // Whatever was asked for and has no result yet gets one.
      const last = talk.turns[talk.turns.length - 1];
      if (last && last.answered) talk.full = true;
      say(talk, 'Something went wrong on the box.' + (talk.full ? ' ' + OVER : ''));
    }).then(() => {
      talk.doing = null;
      talk.last = tick();
      if (working === talk) working = null;
      if (spent.answers || spent.cost) {
        note(talk, { model: talk.model, answers: spent.answers, cost: spent.cost, seconds: Math.round((tick() - began) / 1000) });
        log('Chat: ' + spent.answers + (spent.answers === 1 ? ' answer' : ' answers') + ', about ' + dollars(spent.cost) +
          ' (' + dollars(spending.today()) + ' today)');
      }
    });
    return json(202, { message: 'Working on it.' });
  }

  // What the person typed, or what a button on a list asks for: then `on` is
  // the thing it was on. `suggested`: it was a suggestion, as the phone says.
  async function ask(talk, { text, suggested }, host, on = null) {
    const said = typeof text === 'string' ? text.trim() : '';
    if (!said) return fail(400, 'Type what you\'d like first.');
    if (said.length > MOST_LETTERS) return fail(400, 'That\'s too long. Ask in fewer words.');
    if (!clockIsSet()) return fail(409, 'The box doesn\'t know the date yet. Try again in a minute.');
    if (isBusy()) return fail(409, BUSY);
    // A form goes only once the question is taken: a lot may be typed in it.
    if (talk.asking && !talk.asking.form) leave(talk);
    if (talk.asked >= MOST_QUESTIONS) talk.full = true;
    if (talk.full) return fail(409, OVER);
    working = talk; // before anything is waited for
    let aside;
    const when = now();
    const day = when.toLocaleString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' });
    const asked = '[' + day + ', ' + Intl.DateTimeFormat().resolvedOptions().timeZone + ']\n' + (on ? tappedOn(on) + '\n' : '') + said;
    const before = talk.unanswered.length ? BEFORE + '\n' + talk.unanswered.join('\n\n') + '\n\n' + NOW + '\n' : '';
    const done = didWith(talk, talk.asking ? closedOf(talk.asking) : []);
    const did = done.length ? DID + '\n' + done.join('\n') + '\n\n' : '';
    const turn = { said: did + before + asked, results: talk.asking ? leftOver(talk.asking) : talk.owed };
    try {
      if (talk.instructions === null) talk.instructions = await agents.introduce() + ' ' + RULES;
      aside = talk.over ? { why: 'over' } : setAside(talk, turn);
    } catch (e) {
      if (working === talk) working = null;
      throw e;
    }
    if (aside.why) {
      if (working === talk) working = null;
      if (aside.why === 'long') talk.full = true;
      return aside.why === 'limit'
        ? fail(429, notEnough(saved.limit))
        : fail(409, OVER);
    }
    if (talk.asking) leave(talk);
    talk.host = host;
    talk.unanswered.push(asked); // until it is answered
    talk.asked += 1;
    talk.changed = false; // by this question
    talk.messages.push({ who: 'you', text: said });
    // Only what is marked as asked counts for the suggestions.
    note(talk, { who: 'you', text: said, tapped: on ? true : undefined, asked: on ? undefined : suggested === true ? 'suggestion' : 'typed' });
    if (!on) suggestions.asked();
    const spent = { answers: 0, cost: 0 };
    return begin(talk, spent, () => loop(talk, turn, aside, spent));
  }

  // A button on a list. What it asks for is read from the list the box showed.
  function tap(talk, { id, button }, host) {
    const tapped = talk.lists.has(id) && talk.lists.get(id).get(button);
    if (!tapped) return fail(409, LIST_GONE);
    // One stray tap mustn't lose what was typed in a form.
    if (talk.asking && talk.asking.form) return fail(409, NOT_NOW);
    return tapped.play ? play(talk, tapped) : ask(talk, { text: tapped.asks }, host, tapped.on);
  }
  // Play on a list, done by the box itself: nothing is sent or spent, so it
  // works at the daily limit, with no internet and in a conversation that is full.
  function play(talk, { asks, play: what }) {
    if (isBusy()) return fail(409, BUSY);
    if (talk.asking) leave(talk, 'You didn\'t tap Yes, so that wasn\'t done.');
    talk.last = tick();
    talk.messages.push({ who: 'you', text: asks });
    note(talk, { who: 'you', text: asks, tapped: true });
    let done;
    try { done = playNow(what); } catch (e) {
      log('ERROR: Chat: couldn\'t play: ' + e.message);
      done = { no: 'The box couldn\'t do that.' };
    }
    const said = done.no || 'Playing ' + what.called + ' until ' + done.until + '.';
    say(talk, said);
    talk.did = didWith(talk, [asks + (what.item && what.item !== what.called ? ' (' + what.item + ')' : '') + '. The box: ' + said]);
    return json(200, { message: said });
  }

  // The button that deletes a playlist's uploads with it. An open page from
  // before there was one has only Yes, for the playlist alone.
  const alsoOf = (asking) => (asking.uploads.length ? { only: 'Only the playlist', both: 'The playlist and ' + kindsOf(asking.uploads) } : null);
  // Yes or No to what the page asked about, and with `uploads` true, those too.
  function answer(talk, { id, yes, uploads = false }) {
    const { asking } = talk;
    if (!asking || asking.form || typeof id !== 'string' || !same(sha(id), sha(asking.id))) return fail(409, 'That was already answered.');
    const also = alsoOf(asking);
    if (typeof yes !== 'boolean' || typeof uploads !== 'boolean' || (uploads && !(yes && also))) return fail(400, 'Bad request.');
    if (isBusy()) return fail(409, BUSY);
    talk.asking = null; // so a second tap finds nothing
    working = talk;
    talk.messages.push({ who: 'box', text: asking.words, pictures: asking.pictures }); // noted when it was asked
    tell(talk, { who: 'you', text: !yes ? 'No' : !also ? 'Yes' : uploads ? also.both : also.only });
    const spent = { answers: 0, cost: 0 };
    return begin(talk, spent, async () => {
      const [asked, ...rest] = asking.calls;
      // Which uploads go is the person's to say, not the AI's.
      const deletes = asked.name === 'remove_playlist';
      const call = deletes ? Object.assign({}, asked, { args: Object.assign({}, asked.args, { uploads: uploads ? asking.uploads : [] }) }) : asked;
      const result = yes ? await runTool(talk, call) : port.wordsResult(call.id, 'The person said no, so this wasn\'t done.');
      const results = await runCalls(talk, rest, [...asking.results, result], asking.unsaid);
      if (!results) return;
      const next = { said: null, results };
      const money = setAside(talk, next);
      if (money.why === 'limit') {
        talk.owed = results;
        noteResults(talk, results);
        const went = result.error && yes ? result.parts[0].text : yes ? (deletes ? JSON.parse(result.parts[0].text).message : 'Done.') : 'Nothing was changed.';
        say(talk, went + ' Not enough is left of today\'s ' + dollars(saved.limit) + ' to say more.');
        return;
      }
      if (money.why) return void stopShort(talk, results, money.why);
      await loop(talk, next, money, spent);
    });
  }

  // ---- Forms ----

  // Null when `id` is the form that is open in this conversation, or a refusal.
  function notOpen(talk, id) {
    if (typeof id !== 'string') return fail(400, 'Bad request.');
    if (talk.sent.has(id)) return fail(409, SENT);
    return talk.asking && talk.asking.form && same(sha(id), sha(talk.asking.id)) ? null : fail(409, CLOSED);
  }

  // What was filled in: an A2UI message, as the page's form.tapped() makes it.
  // Until it is taken the form stays as it is, with nothing lost.
  function sendForm(talk, { id, message }) {
    const no = notOpen(talk, id);
    if (no) return no;
    const { asking } = talk;
    // The settings can be saved while another phone's question runs: a new key or model ends it.
    if (isBusy() && !asking.settings) return fail(409, BUSY);
    const kindSent = (part, name) => { const p = photos.get(name); return p && !p.coming && p.talk === talk && p.form === id && p.part === part.id ? p.kind : null; };
    const filled = forms.answerOf(id, asking.form.components, message, kindSent);
    if (filled.wrong) return fail(400, filled.wrong);
    if (asking.edit) return savePage(talk, asking, filled);
    if (asking.settings) return oneAtATime(() => saveSettings(talk, asking, filled));
    const [call, ...rest] = asking.calls;
    // Of what a playlist plays, only what changed: all of them could be hundreds.
    const values = Object.assign({}, filled.values);
    for (const part of asking.form.components.filter((c) => c.component === 'MediaPicker' && c.playlist !== undefined)) {
      const at = forms.pathOf(part).slice(1).split('/').join('.');
      if (!Object.hasOwn(values, at)) continue; // the button doesn't send it
      const [had, has] = [forms.at(asking.form.dataModel, forms.pathOf(part)), values[at]];
      const less = (a, b) => { const those = new Set(b); return a.filter((x) => !those.has(x)); };
      values[at] = { ticked: has.length, newly_ticked: less(has, had), no_longer_ticked: less(had, has) };
    }
    const told = 'The person tapped ' + filled.label + '. What they filled in: ' + JSON.stringify({ button: filled.button, values }) +
      (filled.photos.length ? ' A photo is given by its name: put_picture takes it.' : '') +
      (call.name === CHOOSE_VIDEO.name ? ' ' + USE_VIDEO(values.video) :
        filled.files.length ? ' What was picked for the TV, for add_uploads: ' + filled.files.map((f) => f.name + ' is a ' + f.kind).join(', ') + '.' : '');
    const turn = {
      said: null,
      results: [...asking.results, port.resultOf(call.id, { content: [{ type: 'text', text: told }] }), ...rest.map((c) => port.wordsResult(c.id, FORM_FIRST))],
    };
    const money = setAside(talk, turn);
    if (money.why === 'limit') return fail(429, notEnough(saved.limit));
    if (money.why) return fail(409, OVER);
    talk.asking = null;
    talk.sent.add(id);
    working = talk;
    const kept = new Set([...filled.photos, ...filled.files.map((f) => f.name)]);
    for (const [name, p] of photos) if (p.talk === talk && p.form === id && !kept.has(name)) letGo(name);
    tell(talk, { who: 'you', text: [filled.label, ...filled.shown].join('\n') });
    log('Chat: the form was sent.');
    const spent = { answers: 0, cost: 0 };
    return begin(talk, spent, () => loop(talk, turn, money, spent));
  }

  // Saves a page's form. It is checked first, with the form still open, as that
  // can take a second or two. Once it is taken nothing stops it: not the
  // conversation's end, nor the phone going away.
  async function savePage(talk, asking, { values, files, label }) {
    const { id, edit, results } = asking;
    const { page } = edit;
    working = talk;
    talk.doing = 'Looking…';
    talk.last = tick();
    let ready = { letGo: () => {} };
    let save;
    try {
      ready = await pageForms.prepare(edit, values, Object.fromEntries(files.map(({ name }) => [name, pickedFile(name)])));
      const no = talk.over ? fail(409, CLOSED) : notOpen(talk, id) || (files.every(({ name }) => pickedFile(name)) ? null : fail(409, PICK_AGAIN));
      if (no) {
        ready.letGo();
        return no;
      }
      if (ready.changes.length) save = ready.take().save;
    } catch (e) {
      ready.letGo();
      if (!(e instanceof NotSaved || e instanceof NoVideo)) throw e;
      return fail(e.status, e.message);
    } finally { if (!save && working === talk) working = null; }
    talk.asking = null;
    talk.owed = results;
    talk.sent.add(id);
    forget((p) => p.talk === talk && p.form === id);
    const { changes } = ready;
    const shown = changes.map(({ field, now }) => field.title + ', ' + field.label.toLowerCase() + ': ' + wordsOf(asking.form, field.id, now));
    tell(talk, { who: 'you', text: [label, ...shown].join('\n') });
    if (!save) {
      say(talk, 'Nothing was changed.');
      talk.did = didWith(talk, ['The form of the page ' + page + ' was saved with nothing changed.']);
      return json(200, { message: 'Nothing was changed.' });
    }
    saving = talk;
    return begin(talk, { answers: 0, cost: 0 }, async () => {
      let said;
      try {
        const now = await save((doing) => { talk.doing = doing; });
        said = 'Saved: ' + changedWords(changes) + '.';
        talk.did = didWith(talk, ['The form of the page ' + page + ' was saved. Now: ' + JSON.stringify(now)]);
        log('Chat: the form of the page ' + page + ' was saved.');
      } catch (e) {
        const known = e instanceof NotSaved || e instanceof NoVideo;
        said = (known ? e.message : 'Something went wrong on the box.') + ' Nothing was changed.';
        talk.did = didWith(talk, ['The form of the page ' + page + ' couldn\'t be saved, and nothing was changed: ' + said]);
        log((known ? 'Chat: ' : 'ERROR: Chat: ') + 'the form of the page ' + page + ' wasn\'t saved: ' + e.message);
        return void (talk.over || say(talk, said));
      } finally { saving = null; }
      if (talk.over) return undefined;
      say(talk, said);
      talk.doing = DOING.see_page;
      const seen = await use(talk, 'see_page', { name: page });
      const pictures = seen.isError || talk.over ? [] : keepPictures(talk, seen);
      if (pictures.length) tell(talk, { who: 'box', text: '', pictures });
      return undefined;
    });
  }
  // What was filled in for a part, for the conversation.
  const wordsOf = ({ components }, id, value) => {
    const part = components.find((c) => c.id === id);
    return String(value).startsWith('chat-') && part.component === 'PicturePicker' ? 'a new one from the phone' : forms.inWords(part, value);
  };

  function closeForm(talk, { id }) {
    const no = notOpen(talk, id);
    if (no) return no;
    leave(talk, 'The form is closed. Nothing was done.');
    talk.last = tick();
    return json(200, { message: 'Closed.' });
  }

  // A picture a form shows, or a still of a video, by its place among those.
  async function formPicture(talk, at) {
    const shown = talk.asking && talk.asking.form ? forms.picturesOf(talk.asking.form.components)[at] : null;
    const cut = shown ? shown.indexOf('/') : 0;
    const found = shown && pagePicture(shown.slice(0, cut), shown.slice(cut + 1));
    if (found && found.type.startsWith('video/')) {
      try { return { status: 200, type: 'image/jpeg', body: await still(found.file) }; } catch (e) {
        return e.busy ? fail(503, BUSY) : fail(404, 'Not found.');
      }
    }
    if (!found || found.bytes > MOST_ON_PAGE) return fail(404, 'Not found.');
    try { return { status: 200, type: found.type, body: fs.readFileSync(found.file) }; } catch (e) { return fail(404, 'Not found.'); }
  }

  // A photo picked in a form, as the request's body: POST <the chat>/photo
  // ?form=<its id>&part=<the field's id>. Its place is counted from the start,
  // so many at once can't fill the box, and given back if it doesn't come.
  async function takePhoto({ headers, path: asks, stream }) {
    const refuse = (status, error) => { stream.resume(); return fail(status, error); };
    const { hash, no: why } = whoAsks(headers);
    if (why) { stream.resume(); return why; }
    const talk = talkOf(hash);
    const asked = new URL(asks, 'http://box').searchParams;
    const [id, part] = [asked.get('form'), asked.get('part')];
    const no = notOpen(talk, id);
    if (no) { stream.resume(); return no; }
    if (!talk.asking.form.components.some((c) => c.id === part && c.component === 'PhotoPicker')) return refuse(400, 'Bad request.');
    const size = Number(headers['content-length']);
    if (!Number.isInteger(size) || size < 1) return refuse(400, 'Bad request.');
    if (size > MOST_PHOTO) return refuse(413, 'That photo is too big. Pick another.');
    const mine = [...photos.values()].filter((p) => !p.file && p.talk === talk && p.form === id && p.part !== part);
    if (new Set(mine.map((p) => p.part)).size >= MOST_IN_A_FORM) return refuse(409, 'A form takes at most ' + MOST_IN_A_FORM + ' photos.');
    if ([...photos.values()].filter((p) => !p.file).reduce((n, p) => n + p.size, size) > MOST_HELD) return refuse(507, 'The box is holding too many photos. Try again in a while.');
    const name = 'chat-' + crypto.randomBytes(16).toString('hex');
    const photo = { talk, form: id, part, size, kind: 'photo', coming: true, bytes: null };
    photos.set(name, photo);
    talk.last = tick();
    const got = [];
    try { for await (const chunk of stream) got.push(chunk); } catch (e) { got.length = 0; /* the phone went away */ }
    const bytes = Buffer.concat(got);
    const jpeg = bytes.length === size && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    const closed = talk.over || notOpen(talk, id);
    if (closed || !jpeg) {
      photos.delete(name);
      return closed ? fail(409, CLOSED) : fail(400, 'The box can\'t read that photo. Pick another.');
    }
    // The one before in its place goes only now, so a bad try loses nothing.
    forget((p) => p !== photo && p.talk === talk && p.form === id && p.part === part && p.bytes);
    Object.assign(photo, { bytes, coming: false });
    talk.last = tick();
    return json(200, { name });
  }
  // The bytes of a photo picked in a form, for put_picture, or null.
  const photo = (name) => { dropIdle(); return photos.has(name) ? photos.get(name).bytes || null : null; };

  // A photo or video for the TV, as the request's body: POST <the chat>/file
  // ?form=<its id>&part=<the field's id>&name=<its name on the phone>&ref=<the
  // phone's own word for it, to let go of one it was never told the name of>. It is
  // checked before a byte is read, and goes to the disk as it comes.
  async function takeFile({ headers, path: asks, stream }) {
    const refuse = (r) => { stream.resume(); return r; };
    const { hash, no: unknown } = whoAsks(headers);
    if (unknown) return refuse(unknown);
    const talk = talkOf(hash);
    const asked = new URL(asks, 'http://box').searchParams;
    const [id, part, called, ref] = ['form', 'part', 'name', 'ref'].map((k) => asked.get(k));
    const no = notOpen(talk, id);
    if (no) return refuse(no);
    const size = Number(headers['content-length']);
    const into = talk.asking.form.components.find((c) => c.id === part && ['FilePicker', 'PicturePicker'].includes(c.component));
    const one = into && into.component === 'PicturePicker';
    if (!called || !Number.isInteger(size) || size < 1 || !into) return refuse(fail(400, 'Bad request.'));
    const why = forms.fileWrong(called, size);
    const kind = forms.kindOf(called);
    if (why) return refuse(fail(kind ? 413 : 400, why));
    if (one && !forms.takesKind(into, kind)) return refuse(fail(400, 'Pick a ' + into.takes.slice(0, -1) + ' here.'));
    const theirs = [...photos.values()].filter((p) => p.file);
    if (theirs.filter((p) => p.talk === talk && p.form === id).length >= forms.MOST_FILES) return refuse(fail(409, 'A form takes at most ' + forms.MOST_FILES + ' files.'));
    // What else is still coming will need its room too.
    const full = hasRoom(called, size, theirs.filter((p) => p.coming).reduce((n, p) => n + p.size, 0));
    if (full) return refuse(full);
    const name = 'chat-' + crypto.randomBytes(16).toString('hex');
    const picked = { talk, form: id, part, size, kind, called, ref, coming: true, file: path.join(filesDir, name) };
    photos.set(name, picked);
    talk.last = tick();
    let start = Buffer.alloc(0);
    let got = 0;
    let broken = null; // the box couldn't write it
    try {
      fs.mkdirSync(filesDir, { recursive: true, mode: 0o700 });
      const out = fs.createWriteStream(picked.file, { flags: 'wx', mode: 0o600 });
      out.on('error', (e) => { if (e.syscall === 'write' || e.syscall === 'open') broken = e; });
      await pipeline(stream, async function* count(chunks) {
        for await (const chunk of chunks) {
          if (start.length < 4) start = Buffer.concat([start, chunk.subarray(0, 4)]);
          got += chunk.length;
          yield chunk;
        }
      }, out);
    } catch (e) {
      if (e.syscall === 'mkdir') broken = e;
      got = -1;
    }
    const closed = talk.over || notOpen(talk, id) || !photos.has(name);
    const seen = kind === 'video' || (start[0] === 0xff && start[1] === 0xd8 && start[2] === 0xff) || start.subarray(0, 4).toString('latin1') === '\x89PNG';
    if (closed || got !== size || !seen) {
      letGo(name);
      remove(picked.file); // also when it was let go of on its way
      if (broken) { log('ERROR: Chat: couldn\'t keep a file: ' + broken.message); return refuse(fail(500, 'The box couldn\'t keep that file.')); }
      return closed ? fail(409, CLOSED) : fail(400, got !== size ? 'The file stopped partway. Pick it again.' : 'The box can\'t read that photo. Pick another.');
    }
    picked.coming = false;
    // The one before goes only now, so a bad try loses nothing.
    if (one) forget((p) => p !== picked && p.talk === talk && p.form === id && p.part === part);
    talk.last = tick();
    return json(200, { name });
  }
  // What a photo picked in a page's form tells about its other fields: { values,
  // missing }, by their ids. However often it is asked, the photo is read once.
  async function readPhoto(talk, { id, part, name }) {
    const no = notOpen(talk, id);
    if (no) return no;
    const { edit } = talk.asking;
    const fields = edit ? readsOf(edit.form, part) : [];
    if (!fields.length || typeof name !== 'string') return fail(400, 'Bad request.');
    const p = photos.get(name);
    if (!p || !p.file || p.coming || p.talk !== talk || p.form !== id || p.part !== part) return fail(409, PICK_AGAIN);
    talk.last = tick();
    if (!p.reading) {
      const adapter = adapterOf(talk.provider);
      let bytes; // now: a save moves the file
      try { bytes = fs.readFileSync(p.file); } catch (e) { return fail(409, PICK_AGAIN); }
      p.reading = photoReading.read({ page: edit.page, fields, bytes, adapter, model: modelOf(adapter, talk.model), key: talk.key, limit: saved.limit, isWanted: () => photos.get(name) === p });
    }
    const { status, error, ...read } = await p.reading;
    return error ? fail(status, error) : json(200, read);
  }
  // Lets go of one before the form is sent, even while it is on its way.
  function dropFile(talk, { form: id, name, ref }) {
    const no = notOpen(talk, id);
    if (no) return no;
    for (const [n, p] of photos) if (p.file && p.talk === talk && p.form === id && (n === name || (ref && p.ref === ref))) letGo(n);
    talk.last = tick();
    return json(200, { message: 'Taken out.' });
  }
  // One that is all there, for add_uploads: { file, kind, called }, or null.
  // letGo(name) once it is added.
  const pickedFile = (name) => {
    dropIdle();
    const p = photos.get(name);
    return p && p.file && !p.coming ? { file: p.file, kind: p.kind, called: p.called } : null;
  };

  // ---- The setup ----

  const providers = () => adapters.map((a) => ({
    id: a.id, name: a.name, keysPage: a.keysPage, limitHint: a.limitHint, dataPage: a.dataPage,
    models: a.models.filter(priced).map(({ id, name, about }) => ({ id, name, about })),
  }));

  let settingUp = false;
  // Wrong PINs are counted one by one before this waits for anything.
  async function oneAtATime(work) {
    if (settingUp) return fail(409, BUSY);
    settingUp = true;
    try { return await work(); } finally { settingUp = false; }
  }
  const wrongPin = (given) => { const no = pin.check(given); return no && fail(no.status, no.words); };

  // The key screen, for a box with no key its company accepts: the PIN and a
  // key, and the company when there are more than one. The rest is changed in the chat.
  async function setUp({ pin: typed, key, provider, ...strange }) {
    if (saved && !refused) return fail(409, 'The chat was set up meanwhile, so nothing was changed.');
    const no = wrongPin(typed);
    if (no) return no;
    const old = saved;
    const adapter = provider === undefined ? adapterOf(old ? old.provider : adapters[0].id) : adapterOf(provider);
    if (!adapter || Object.keys(strange).length) return fail(400, UNKNOWN);
    const mine = old && old.provider === adapter.id ? old.model : null;
    const models = adapter.models.filter(priced).sort((a, b) => (b.id === mine) - (a.id === mine));
    const given = { provider: adapter.id, key: typeof key === 'string' ? key : '', limit: old ? old.limit : kept.limit, questions: old ? questionsOf(old) : kept.questions };
    // There is no model to pick on that screen, so one the key can't use mustn't be the end.
    for (const model of models) {
      const done = await changeSetup(Object.assign({ model: model.id }, given), { always: true });
      if (done.cant) continue;
      if (done.no) return done.no;
      const instead = model === models[0] ? '.' : ', with ' + model.name + ': that key can\'t use ' + models[0].name + '.';
      return json(200, { message: 'The chat is set up' + instead + done.left });
    }
    return fail(400, 'That key can\'t use any model the box has. Look at the key at ' + adapter.name + '.');
  }

  // Changes only what is given. Gives { no }, a refusal, with `cant` when the key
  // can't use the model, or { changes (in words), again (whether all conversations
  // ended), left (what to do about the old key) }. `always`: the key is checked
  // also when it is the one there is. `wanted()` is asked just before it is saved.
  async function changeSetup(given, { always = false, wanted = () => true } = {}) {
    const old = saved;
    const {
      provider = old && old.provider, model: modelId = old && old.model, key: pasted = '', limit = old && old.limit, questions = old && questionsOf(old),
    } = given;
    const adapter = adapterOf(provider);
    const model = modelOf(adapter, modelId);
    const refuse = (words) => ({ no: fail(400, words) });
    if (!model) return refuse(UNKNOWN);
    if (typeof limit !== 'number' || !(limit >= LIMIT.least && limit <= LIMIT.most)) {
      return refuse('Choose a daily limit from ' + dollars(LIMIT.least) + ' to $' + LIMIT.most + '.');
    }
    if (questions !== 0 && !(Number.isInteger(questions) && questions >= QUESTIONS.least && questions <= QUESTIONS.most)) {
      return refuse('Choose ' + QUESTIONS.least + ' to ' + QUESTIONS.most + ' questions, or 0 for no suggestions.');
    }
    const key = pasted.trim();
    const stays = old && old.provider === provider;
    if (!key && (always || !stays)) return refuse('Put in a key from ' + adapter.name + '.');
    const badKey = adapter.name + ' didn\'t accept that key. Copy it again, all of it.';
    if (key && !/^[\x21-\x7e]{1,500}$/.test(key)) return refuse(badKey);
    const next = { provider, model: modelId, key: key || old.key, limit, questions };
    const newKey = !stays || next.key !== old.key;
    const newAi = newKey || next.model !== old.model;
    if (newAi || always) {
      const trouble = await checkKey(adapter, model, next.key);
      if (trouble === 'key') return refuse(badKey);
      if (trouble === 'request') return { cant: true, no: fail(400, 'That key can\'t use ' + model.name + '. Pick another, or look at the key at ' + adapter.name + '.') };
      if (trouble === 'unreachable') return { no: fail(502, 'The box can\'t reach ' + adapter.name + ' right now. Check its internet and try again.') };
      if (trouble) return { no: fail(502, TROUBLE[trouble === 'conversation' ? 'request' : trouble](adapter.name)) };
    }
    next.since = newKey ? await fromNow() : old.since;
    if (!wanted()) return { no: fail(409, CLOSED) };
    const changes = old ? [
      next.model !== old.model || !stays ? 'the model is now ' + model.name : '',
      newKey ? 'the key was changed' : '',
      limit !== old.limit ? 'the daily limit is now ' + dollars(limit) : '',
      questions !== questionsOf(old) ? (questions ? 'suggestions are now made from the last ' + questions + ' questions' : 'there are no suggestions now') : '',
    ].filter(Boolean) : [];
    if (!old || changes.length) save(next);
    refused = refused && !always; // accepted again, with nothing changed
    // With the same key as before it was refused, the conversations go on.
    if (newAi) dropAll();
    if (newAi || questions !== questionsOf(old)) suggestions.changed();
    log(!old ? 'The chat was set up.' : changes.length ? 'The chat\'s setup was changed.' : 'The chat\'s setup was saved with nothing changed.');
    if (old && old.limit !== limit) log('The chat\'s daily limit was changed from ' + dollars(old.limit) + ' to ' + dollars(limit) + '.');
    if (old && newKey) log('The chat\'s key was changed.');
    return { changes, again: newAi, left: old && newKey ? ' Delete the old key at ' + adapterOf(old.provider).name + ' too: it works until you do.' : '' };
  }

  // Saves the form of the chat's settings, with its PIN. Until it is taken it
  // stays open as it is. The AI is told what is so now, but for what is secret.
  async function saveSettings(talk, { id, settings, form, results }, filled) {
    const no = wrongPin(filled.secrets.pin);
    if (no) return no;
    if (settings === 'take_off') return off();
    talk.last = tick();
    const done = await changeSetup(changesIn(filled, form.dataModel), { wanted: () => !talk.over && !notOpen(talk, id) });
    if (done.no) return done.no;
    const { changes, again, left } = done;
    const said = (changes.length ? 'Saved: ' + inWords(changes) + '.' : 'Nothing was changed.') + (again ? ' This is a new conversation.' : '') + left;
    // All conversations ended with a new key or model, so this phone is told in its next one.
    const into = again ? newTalk() : talk;
    if (again) talks.set(talk.phone, Object.assign(into, { phone: talk.phone }));
    else {
      talk.asking = null;
      talk.owed = results;
      tell(talk, { who: 'you', text: filled.label });
    }
    into.sent.add(id);
    say(into, said);
    into.did = didWith(into, ['The form of the chat\'s settings was saved' + (changes.length ? ': ' + inWords(changes) + '.' : ', and nothing was changed.')]);
    into.last = tick();
    return json(200, { message: said });
  }
  // What was asked before isn't sent with another key: its account may be someone else's.
  // The box's clock may be behind until it has the internet, so not before the last question either.
  async function fromNow() {
    let last = 0;
    try { last = Date.parse((await lastAsked(logDir, { most: 1 })).asked[0].at) + 1 || 0; } catch (e) { /* nothing was asked */ }
    return new Date(Math.max(now().getTime(), last)).toISOString();
  }
  // Asks the company once whether the key can use the model, which costs
  // nothing: { ok: true }, or its trouble.
  async function tryKey(adapter, model, key) {
    const stop = new AbortController();
    const done = new AbortController();
    let got;
    try {
      got = await Promise.race([
        adapter.check({ key, model: model.id, signal: stop.signal }),
        wait(REPLY / 4, done.signal).then(() => ({ trouble: 'unreachable' })),
      ]);
    } catch (e) { got = { trouble: 'other' }; }
    stop.abort();
    done.abort();
    return got && got.ok === true ? { ok: true } : port.readBack(got);
  }
  // The same, and again when the request never left the box: null or the trouble.
  async function checkKey(adapter, model, key, tries = 1, first = tick()) {
    const { ok, trouble, again: unsent } = await tryKey(adapter, model, key);
    if (ok) return null;
    const after = trouble === 'unreachable' && unsent ? dropout(tries, first) : undefined;
    if (after === undefined) return trouble;
    await wait(after * 1000);
    return checkKey(adapter, model, key, tries + 1, first);
  }
  // After a company called the key bad: whether it does so again when only the
  // key is looked at. It says the same when something else is blocked, and the
  // key screen wouldn't help then. An answer can come after the key was changed.
  async function lookAtKey({ provider, model, key }) {
    const isSaved = () => Boolean(saved) && saved.provider === provider && saved.key === key;
    if (!isSaved()) return false;
    const adapter = adapterOf(provider);
    const { trouble } = await tryKey(adapter, modelOf(adapter, model), key);
    if (trouble !== 'key' || !isSaved()) return false;
    if (!refused) log('WARNING: Chat: ' + keyRefused(adapter.name) + ' The chat asks for a new one.');
    refused = true;
    return true;
  }
  // A company may refuse a good key for a while. Nothing in the player's
  // process catches what a timer throws.
  every(10 * MINUTE, async () => {
    try {
      const had = saved;
      if (!refused || !had) return;
      const adapter = adapterOf(had.provider);
      const { ok } = await tryKey(adapter, modelOf(adapter, had.model), had.key);
      if (!ok || !refused || saved !== had) return;
      refused = false;
      log('Chat: ' + adapter.name + ' accepts the key again.');
    } catch (e) { /* the next time */ }
  });

  function off() {
    const { name } = adapterOf(saved.provider);
    save(null);
    dropAll();
    suggestions.changed();
    log('The chat was taken off.');
    // `off` has the page say this also once it has nothing but the key screen to show.
    return json(200, { off: true, message: 'The chat is off. Delete the key at ' + name + ' too: it works until you do.' });
  }

  // ---- The addresses ----

  function talkNow(talk) {
    const { asking } = talk;
    return json(200, {
      id: talk.id,
      messages: talk.messages,
      suggestions: questionsOf(saved) ? talk.suggestions : [],
      doing: working === talk || saving === talk ? talk.doing || 'Thinking…' : null,
      asking: asking && !asking.form ? Object.assign({ id: asking.id, words: asking.words, pictures: asking.pictures }, alsoOf(asking)) : null,
      form: asking && asking.form ? forms.message(asking.id, asking.form) : null,
      picked: asking && asking.form ? [...photos].filter(([, p]) => p.file && !p.coming && p.talk === talk && p.form === asking.id).map(([name, p]) => ({ name, part: p.part, called: p.called })) : [],
      full: talk.full,
      today: Number.isFinite(spending.today()) ? Math.round(spending.today() * 100) / 100 : null,
      limit: saved.limit,
      questions: questionsOf(saved),
      provider: saved.provider,
      model: saved.model,
    });
  }

  // { hash } of the phone that asks, or { no }: why it can't.
  function whoAsks(headers) {
    const hash = phoneOf(headers);
    if (!hash) return { no: noPhone() };
    if (!saved) return { no: notSetUp() };
    return refused ? { no: fail(403, keyRefused(adapterOf(saved.provider).name)) } : { hash };
  }

  async function route({ method, path: asks, headers, body }) {
    const at = asks.split('?')[0].slice('/api/chat'.length);
    // `allowed` is for an app from when there was a PIN, so it doesn't ask for one.
    if (method === 'GET' && at === '') {
      const ready = Boolean(saved) && !refused;
      return json(200, Object.assign({ ready, allowed: ready, providers: providers(), app }, saved && refused ? { refused: keyRefused(adapterOf(saved.provider).name), provider: saved.provider } : {}));
    }
    const { hash, no } = whoAsks(headers);
    if (method === 'GET') {
      if (at === '/talk') return no || talkNow(talkOf(hash));
      const shown = /^\/form\/picture\/(\d{1,2})$/.exec(at);
      if (shown) return no || formPicture(talkOf(hash), Number(shown[1]));
      const m = /^\/picture\/([0-9a-f]{16})$/.exec(at);
      if (!m) return fail(404, 'Not found.');
      if (no) return no;
      const picture = talkOf(hash).pictures.get(m[1]);
      return picture ? { status: 200, type: picture.type, body: picture.data } : fail(404, 'Not found.');
    }
    const steps = {
      'POST /api/chat/setup': (given) => (phoneOf(headers) ? oneAtATime(() => setUp(given)) : noPhone()),
      'POST /api/chat/ask': (given) => no || ask(talkOf(hash), given, headers.host),
      'POST /api/chat/tap': (given) => no || tap(talkOf(hash), given, headers.host),
      'POST /api/chat/answer': (given) => no || answer(talkOf(hash), given),
      'POST /api/chat/form': (given) => no || sendForm(talkOf(hash), given),
      'POST /api/chat/form/read': (given) => no || readPhoto(talkOf(hash), given),
      'POST /api/chat/form/close': (given) => no || closeForm(talkOf(hash), given),
      'POST /api/chat/file/drop': (given) => no || dropFile(talkOf(hash), given),
      'POST /api/chat/again': () => {
        if (no) return no;
        if (talks.has(hash) && talks.get(hash).messages.length) note(talks.get(hash), { who: 'you', text: 'Start again' });
        drop(hash);
        return json(200, { message: 'Started again.' });
      },
    };
    const name = method + ' /api/chat' + at;
    if (!Object.prototype.hasOwnProperty.call(steps, name)) return fail(404, 'Not found.');
    let given;
    try { given = JSON.parse(body); } catch (e) { given = null; }
    if (!port.isPlain(given)) return fail(400, 'Bad request.');
    return steps[name](given);
  }

  // For what is asked beside the conversations, which is never the one being worked on.
  async function onceBeside(adapter, request, longest) {
    const got = await once(adapter, request, longest);
    if (got.trouble === 'key') await lookAtKey({ provider: adapter.id, model: request.model.id, key: request.key });
    return got;
  }
  const photoReading = createPhotoReading({ log, tick, wait, clockIsSet, spending, pictureTokens: PICTURE_TOKENS, dropout, once: onceBeside });
  // Made in between.
  const suggestions = createSuggestions({
    file: suggestionsFile, logDir, log, note, now, tick, clockIsSet, every, isBusy, spending, once: onceBeside,
    setup: () => saved && !refused && Object.assign({}, saved, { adapter: adapterOf(saved.provider), model: modelOf(adapterOf(saved.provider), saved.model), questions: questionsOf(saved) }),
  });

  return { route, takePhoto, photo, takeFile, pickedFile, letGo };
}

module.exports = { createChat, FIRST };
