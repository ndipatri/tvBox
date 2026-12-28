// The box's website: shows what's on the TV and changes it for a while, as
// `show` did on the Mac. Served by the player at http://<box name>.local/.
// It only writes ~/video-scheduler/override.json; the player reads that file
// every second, so a change shows within a second or two.
'use strict';
const crypto = require('crypto');
const fs = require('fs');
const http = require('http');
const os = require('os');
const nodePath = require('path'); // `path` is a request's, here
const { Transform, pipeline: pipeStreams } = require('stream');
const { pipeline } = require('stream/promises');
const { createScheduler } = require('./logic.js');
const { addressUrl } = require('./address_code.js');
const overlay = require('./overlay.js');
const { createPages, fromOwnAddress, OWN_ADDRESS } = require('./pages.js');
const { SMALL_PREFIX, PICTURE_SIZE } = require('./webshot.js');
const mcp = require('./mcp.js');
const { createChat } = require('./chat.js');
const { chatFile } = require('./chat-page.js');
const { createAnthropic } = require('./chat-anthropic.js');
const { createOpenAI } = require('./chat-openai.js');

// The AI companies the chat has an adapter for, first to last. One more is an
// adapter (see chat-port.js), a line here and one in setup.sh.
const chatAdapters = (fetch) => [createAnthropic({ fetch }), createOpenAI({ fetch })];
// Those the owner can pick: only once its models have been tried with a real
// key, on real requests.
const TRIED = ['anthropic'];

// How much of the log to show, and how much of its end to read for that.
const LOG_LINES = 20;
const MOST_LOG_LINES = 200;
const LOG_TAIL_BYTES = 16 * 1024;
const LONG_LOG_TAIL_BYTES = 512 * 1024; // when more lines are asked for, or some words

// Uploads: what each kind of file is sent as.
const CONTENT_TYPES = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png',
  mp4: 'video/mp4', mov: 'video/quicktime', m4v: 'video/x-m4v',
};
const MOST_MINUTES = 366 * 24 * 60; // the longest something can be picked for
const PLAY_MOST = 12 * 60 * 60 * 1000; // how long a tap on Play in the chat lasts
const MB = 1024 * 1024;
const GB = 1024 * MB;

// `options`: { config, videoRoot, now() -> Date, log, readText, writeText,
//              removeFile, listFolder, fileSize(path) -> bytes or null,
//              readTail(path, bytes) -> text or null,
//              startSync() -> false if a sync it started is still running,
//              freeBytes() -> bytes free on the SD card,
//              chatFile(name) -> { file, kind, called } of a photo or video picked in
//              the chat for the TV, or null, and chatFileAdded(name) once it is an upload,
//              chatPhoto(name) -> the bytes of a photo picked in the chat, or null,
//              pagePicture(file) -> promise of a JPEG's bytes, made afresh for a page,
//              pageShot(url, width, height) -> promise of { file, refused, incomplete },
//              beforeRemove(path) -> promise, run before an upload is deleted,
//              readAddress() -> the box's IPv4 address or null,
//              powerReading() -> roboPower's { power, secondsAgo }, or null,
//              pages (pages.js's, or none) }
// Uploads are written with Node's fs directly, as they are streamed to disk.
function createWebsite(options) {
  const { config, videoRoot, now, readText, writeText, removeFile, listFolder, readTail, startSync } = options;
  const log = options.log || (() => {});
  // The scheduler's functions, read quietly: the player logs what is wrong
  // with the filters and tags files.
  const logic = createScheduler(Object.assign({}, options, { log() {} }));
  const PHOTOS_DIR = videoRoot + '/' + logic.PHOTOS;
  const COUNTER_PATH = PHOTOS_DIR + '/.last-number';
  const limits = config.uploads;
  // The pages the box hosts (pages.js), or none.
  const pages = options.pages || null;

  // Part files left by an upload cut off when the box stopped: no upload can
  // be under way yet, so every one is left over.
  try {
    for (const n of fs.readdirSync(PHOTOS_DIR)) {
      if (n.startsWith('.upload-')) fs.rmSync(PHOTOS_DIR + '/' + n, { force: true });
    }
  } catch (e) { /* no photos folder yet */ }

  // What can be picked by hand: every filter, and the tags in use that no GitHub filter
  // names (the GitHub videos play through their filters).
  function choices() {
    const filters = logic.readFilters();
    const github = new Set();
    for (const f of filters) {
      if (f.source === 'github') f.anyOf.concat(f.except || []).forEach((t) => github.add(t));
    }
    return {
      tags: logic.tagsInUse(logic.items()).filter((t) => !github.has(t)),
      filters: filters.map((f) => f.name),
    };
  }

  // Lets the player rebuild its queue for what is on screen. The change is
  // saved by then, so a problem here is logged, not the request's.
  async function filtersChanged() {
    if (!options.filtersChanged) return;
    try {
      await options.filtersChanged();
    } catch (e) {
      log("ERROR: Couldn't change what is queued: " + e.message);
    }
  }

  // ---------- Tags ----------

  // Saves the box's tags: only uploads' (box tags on videos from GitHub are dropped).
  const writeBoxTags = (tags) => writeText(logic.TAGS_PATH, tagsText(tags));
  function tagsText(tags) {
    const kept = {};
    for (const p of Object.keys(tags).sort(logic.compareNames)) {
      if (p.startsWith(logic.PHOTOS + '/') && tags[p].length) kept[p] = tags[p];
    }
    return JSON.stringify({ tags: kept }, null, 2) + '\n';
  }

  // The uploads, for tagging, with the shape the box measures for each
  // (null when it can't), and every tag in use (folder tags
  // too).
  function listItems() {
    const list = logic.items();
    return {
      items: list.filter(isUpload).map((i) => ({
        path: i.path, group: i.group, folderTags: i.folderTags, boxTags: i.boxTags, kind: i.kind, shape: logic.shapeOf(i.file),
      })),
      tags: logic.tagsInUse(list),
    };
  }

  // GET /api/everything: every photo and video on the box, GitHub's first, by
  // the names a pick takes: { items: [{ name, from, kind, tags, shape,
  // suits_the_tv, and from GitHub's playlists/videos.json title, shows, length }] }.
  function listEverything() {
    const said = readObject(videoRoot + '/github-videos.json');
    const facing = logic.readScreen();
    const all = logic.items().map((i) => {
      const tags = i.folderTags.concat(i.boxTags);
      const { title, shows, length } = (!isUpload(i) && said[i.path]) || {};
      return { name: i.path, from: isUpload(i) ? 'upload' : 'GitHub', kind: i.kind, tags, shape: logic.itemShape(i.file, tags),
        suits_the_tv: logic.suitsScreen(i.file, facing, tags), title, shows, length };
    });
    return { items: all.filter((i) => i.from === 'GitHub').concat(all.filter((i) => i.from !== 'GitHub')) };
  }

  // A JSON object from a file, or {} when it isn't there or isn't one.
  function readObject(file) {
    try {
      const o = JSON.parse(readText(file));
      return o && typeof o === 'object' && !Array.isArray(o) ? o : {};
    } catch (e) {
      return {};
    }
  }

  // GET /api/box: the box itself. What isn't known is null. Nothing of the
  // chat's key, PIN or spending: anyone on the Wi-Fi can ask for this.
  function aboutBox() {
    const at = now();
    const host = options.hostname || require('os').hostname();
    const address = options.readAddress ? options.readAddress() : null;
    const url = (name) => addressUrl(name, config.box.webPort);
    const main = address ? url(address) : url(host + '.local');
    const note = readObject(videoRoot + '/github.json');
    const known = (v) => (v === undefined ? null : v);
    const installed = ((options.softwareVersion && options.softwareVersion()) || '').trim();
    const free = options.freeBytes ? options.freeBytes() : null;
    const aside = (dir) => (listFolder(videoRoot + '/.removed/' + dir) || []).sort(logic.compareNames).flatMap((n) => {
      const rel = dir ? dir + '/' + n : n;
      return listFolder(videoRoot + '/.removed/' + rel) ? aside(rel) : logic.isVideoFile(n) ? [rel] : [];
    });
    return {
      name: host,
      addresses: { visitors: main, chat: main + 'chat', tools: main + 'mcp', by_name: url(host + '.local') },
      now: at.toLocaleString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' }),
      time_zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      seconds_a_photo_stays: config.photoSeconds,
      free_space: free === null ? null : (free / 1024 ** 3).toFixed(1) + ' GB',
      github: {
        last_checked: known(note.checked), worked: known(note.worked), why_not: known(note.why), commit: known(note.commit), committed: known(note.committed),
        needs_setup: note.software && installed ? note.software !== installed : null,
      },
      set_aside: aside(''),
    };
  }

  // An upload is in photos/ (a GitHub folder can't be: sync skips that name).
  function isUpload(item) {
    return item.path.startsWith(logic.PHOTOS + '/');
  }

  // A visitor's name as their tag, for the visitor page: { tag } or { error }.
  // 'Aunt Sue' -> 'aunt-sue', 'José María' -> 'jose-maria'. Tags the box
  // uses for something else are refused; another visitor's are not, so the
  // same name adds to the same tag.
  const TAKEN = 'That name is taken by the box. Try adding your last name.';
  function visitorTag(name) {
    const text = typeof name === 'string' ? name.trim() : '';
    if (!text) return { error: 'Type your name first.' };
    const tag = text.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
      .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30).replace(/-+$/, '');
    if (!tag) return { error: 'Use some letters or numbers in your name.' };
    return takenTag(tag) ? { error: TAKEN } : { tag };
  }
  // A tag the box uses for something else: the uploads', the shapes', or a
  // GitHub folder's.
  function takenTag(tag) {
    if ([logic.UPLOAD_TAG, 'portrait', 'landscape', 'square'].includes(tag)) return true;
    return logic.items().some((i) => !isUpload(i) && i.folderTags.includes(tag));
  }
  // null if an upload can carry `tag` (a tag a visitor's name gives), else the refusal.
  function checkVisitorTag(tag) {
    if (tag === undefined || tag === null) return null;
    if (!logic.isTagName(tag)) return fail('Not a tag name: ' + JSON.stringify(tag) + '. Use lowercase letters, digits and dashes.');
    return takenTag(tag) ? fail(TAKEN) : null;
  }

  // POST /api/tags { path or paths, add | remove }: a box tag on uploads, no
  // PIN. All of them, in one save, or none.
  async function changeTag(body) {
    const paths = Array.isArray(body.paths) ? Array.from(new Set(body.paths)) : [body.path];
    const adding = typeof body.add === 'string';
    const tag = adding ? body.add : body.remove;
    if (typeof tag !== 'string' || !paths.length) return fail('Bad request.');
    const all = new Map(logic.items().map((i) => [i.path, i]));
    for (const rel of paths) {
      const item = all.get(rel);
      if (!item) return json(404, { error: 'No item ' + (typeof rel === 'string' && rel ? rel : '(none)') + ' on the box.' });
      if (!isUpload(item)) return fail(rel + ' comes from GitHub: its tag comes from its folder there.');
    }
    if (tag === logic.UPLOAD_TAG) return fail('upload is given to every upload by the box.');
    if (!logic.isTagName(tag)) return fail('Not a tag name: ' + JSON.stringify(tag) + '. Use lowercase letters, digits and dashes.');
    const tags = logic.readBoxTags();
    for (const rel of paths) {
      const own = (Array.isArray(tags[rel]) ? tags[rel] : []).filter((t) => logic.isTagName(t));
      tags[rel] = own.filter((t) => t !== tag || adding);
      if (adding && !own.includes(tag)) tags[rel].push(tag);
    }
    writeBoxTags(tags);
    for (const rel of paths) log('Tags: ' + rel + (adding ? ' + ' : ' - ') + tag + '.');
    await filtersChanged();
    const them = paths.length === 1 ? all.get(paths[0]).name : paths.length + ' uploads';
    return adding ? ok('Tagged ' + them + ' ' + tag + '.') : ok('Took ' + tag + ' off ' + them + '.');
  }

  // GET /api/tags/all: every tag that something has or a filter names, in name
  // order, with what has it and which filters use it. `can_change`: whether
  // people may rename or delete it (whyKept).
  function allTags() {
    const all = logic.items();
    const facing = logic.readScreen();
    const filters = logic.readFilters();
    const tagsOf = (i) => i.folderTags.concat(i.boxTags);
    const named = filters.flatMap((f) => f.anyOf.concat(f.except));
    const kept = keptTags(all);
    return Array.from(new Set(logic.tagsInUse(all).concat(named))).sort(logic.compareNames).map((name) => {
      const having = all.filter((i) => tagsOf(i).includes(name));
      return {
        name, items: having.map((i) => i.path),
        playlists: filters.filter((f) => f.anyOf.includes(name)).map((f) => f.name),
        left_out_by: filters.filter((f) => f.except.includes(name)).map((f) => f.name),
        suits_the_tv: having.some((i) => logic.suitsScreen(i.file, facing, tagsOf(i))),
        can_change: whyKept(name, kept) === null,
      };
    });
  }
  // The tags that come from GitHub: its videos' folders, and what its own
  // filters name, as GitHub has them.
  function keptTags(all) {
    const { filters } = logic.checkFilters(logic.readRawFilters().github);
    return new Set(all.filter((i) => !isUpload(i)).flatMap((i) => i.folderTags).concat(filters.flatMap((f) => f.anyOf.concat(f.except))));
  }
  // Why a tag can't be renamed or deleted, in words, or null.
  function whyKept(tag, kept) {
    if (tag === logic.UPLOAD_TAG) return "The box gives every upload the tag upload, so it can't be changed.";
    if (logic.ORIENTATIONS.includes(tag)) return 'The box uses the tag ' + tag + " to tell what shape a picture is, so it can't be changed. Take it off a picture instead.";
    return kept.has(tag) ? 'The tag ' + tag + " comes from GitHub, so it can't be changed on this box." : null;
  }

  // POST /api/tags/rename { tag, to } and /api/tags/remove { tag }: the tag gets
  // another name on every upload, in every filter and in what is picked now, or
  // goes from them all. The uploads stay. Everything is checked and worked out
  // before anything is saved, and a save that fails is put back.
  async function changeEverywhere({ tag, to }, renaming) {
    if (typeof tag !== 'string' || (renaming && typeof to !== 'string')) return fail('Bad request.');
    const all = logic.items();
    const tags = allTags();
    const found = tags.find((t) => t.name === tag);
    if (!found) return json(404, { error: 'No tag called ' + tag + ' on the box.' });
    const kept = keptTags(all);
    const why = whyKept(tag, kept);
    if (why) return fail(why);
    if (renaming) {
      if (!logic.isTagName(to)) return fail('Not a tag name: ' + JSON.stringify(to) + '. Use lowercase letters, digits and dashes.');
      if ([logic.UPLOAD_TAG, 'portrait', 'landscape', 'square'].includes(to)) return fail('The box keeps the tag ' + to + ' for itself. Pick another name.');
      if (tags.some((t) => t.name === to)) return fail('There is a tag called ' + to + ' already.');
      // One only GitHub's version of a playlist names: it could never be changed back.
      if (kept.has(to)) return fail('The tag ' + to + ' comes from GitHub. Pick another name.');
    }
    // A file edited by hand into something unreadable would be read as empty,
    // and saved so.
    for (const [at, holds, what] of [[logic.FILTERS_PATH, (o) => Array.isArray(o.filters), 'playlists'], [logic.TAGS_PATH, (o) => o.tags && typeof o.tags === 'object' && !Array.isArray(o.tags), 'tags']]) {
      const text = readText(at);
      let good = text === null;
      try { good = good || Boolean(holds(JSON.parse(text))); } catch (e) { /* not good */ }
      if (!good) return json(500, { error: "The box can't read its file of " + what + ', so nothing was changed.' });
    }
    const swap = (list) => Array.from(new Set(list.flatMap((t) => (t !== tag ? [t] : renaming ? [to] : []))));
    const { custom, github } = logic.readRawFilters();
    const changed = [];
    const emptied = [];
    const filters = custom.map((f) => {
      const lists = ['anyOf', 'except'].filter((k) => f && Array.isArray(f[k]) && f[k].includes(tag));
      if (!lists.length) return f;
      const called = typeof f.name === 'string' ? [f.name] : []; // written by hand
      changed.push(...called);
      const next = Object.assign({}, f, ...lists.map((k) => ({ [k]: swap(f[k]) })));
      if (!lists.includes('anyOf') || next.anyOf.length) {
        // The same as GitHub's again: it follows GitHub's again.
        const theirs = typeof f.github === 'string' && github.find((g) => g && g.name === f.github);
        const same = theirs && [next, theirs].every((x) => !logic.checkFilters([x]).errors.length) && JSON.stringify(tidyFilter(theirs)) === JSON.stringify(tidyFilter(next));
        return same ? { github: f.github } : next;
      }
      // Nothing left to pick by tag: only a web page keeps it a filter.
      if (!f.website && !(Array.isArray(f.websites) && f.websites.length)) emptied.push(...called);
      delete next.anyOf;
      delete next.except;
      return next;
    });
    if (emptied.length) {
      const one = emptied.length === 1;
      return fail('The playlist' + (one ? ' ' : 's ') + inWords(emptied) + (one ? ' plays' : ' play') + ' only the tag ' + tag + '. Delete ' + (one ? 'it or give it' : 'them or give them') + ' another tag first.');
    }
    const boxTags = logic.readBoxTags();
    const saved = saveAll([
      filters.some((f, i) => f !== custom[i]) && [logic.FILTERS_PATH, JSON.stringify({ filters }, null, 2) + '\n'],
      Object.values(boxTags).some((list) => list.includes(tag)) && [logic.TAGS_PATH, tagsText(Object.fromEntries(Object.entries(boxTags).map(([at, list]) => [at, swap(list)])))],
      changedPick(swap),
    ].filter(Boolean));
    if (!saved) return json(500, { error: "The box couldn't save that, so nothing was changed." });
    log('Tags: ' + tag + (renaming ? ' is now ' + to : ' is deleted') + '.');
    await filtersChanged();
    const n = found.items.length;
    const things = n === 1 ? '1 photo or video' : n + ' photos and videos';
    const lists = changed.length ? 'the playlist' + (changed.length === 1 ? ' ' : 's ') + inWords(changed) : '';
    if (renaming) return ok('Renamed the tag ' + tag + ' to ' + to + ([n && ' on ' + things, lists && ' in ' + lists].filter(Boolean).join(' and').replace(/^ /, ', ')) + '.');
    const off = [n && 'off ' + things + ', which ' + (n === 1 ? 'is' : 'are') + ' still on the box', lists && 'out of ' + lists].filter(Boolean);
    return ok('Deleted the tag ' + tag + '.' + (off.length ? ' It came ' + off.join(', and ') + '.' : ''));
  }
  // What is picked now with its tags changed, as [file, text] to save, null
  // for the text when it is of nothing any more and ends. null for no change.
  function changedPick(swap) {
    const text = readText(logic.OVERRIDE_PATH);
    if (text === null || !logic.parseOverride(text).ok) return null;
    const pick = JSON.parse(text);
    if (!pick.tags) return null; // black
    const tags = swap(pick.tags);
    if (JSON.stringify(tags) === JSON.stringify(pick.tags)) return null;
    const left = tags.length + (pick.filters || []).length + (pick.items || []).length;
    return [logic.OVERRIDE_PATH, left ? JSON.stringify(Object.assign(pick, { tags })) + '\n' : null];
  }
  // Saves each [file, text], or, when one can't be, puts back those before it
  // and gives false.
  function saveAll(files) {
    const put = (at, text) => (text === null ? removeFile(at) : writeText(at, text));
    const were = [];
    try {
      for (const [at, text] of files) {
        were.unshift([at, readText(at)]);
        put(at, text);
      }
      return true;
    } catch (e) {
      log("ERROR: Couldn't save a change of tags: " + e.message);
      for (const [at, text] of were) {
        try { if (readText(at) !== text) put(at, text); } catch (e2) { log("ERROR: Couldn't put back " + at + ': ' + e2.message); }
      }
      return false;
    }
  }

  // A removed upload's box tags go with it.
  function dropTags(rel) {
    const tags = logic.readBoxTags();
    if (!(rel in tags)) return;
    delete tags[rel];
    writeBoxTags(tags);
  }

  // The old My picks become favorites, once. picks.json is only removed
  // once the tags are saved; a problem is logged and tried again next start.
  const PICKS_PATH = videoRoot + '/picks.json';
  (function movePicks() {
    const text = readText(PICKS_PATH);
    if (text === null) return;
    try {
      const picks = JSON.parse(text).picks;
      if (!Array.isArray(picks)) throw new Error('no list of picks');
      const here = new Set(logic.items().filter(isUpload).map((i) => i.path));
      const tags = logic.readBoxTags();
      let moved = 0;
      for (const rel of picks) {
        if (typeof rel !== 'string' || !here.has(rel)) continue;
        const own = tags[rel] || [];
        if (!own.includes('favorites')) own.push('favorites');
        tags[rel] = own;
        moved++;
      }
      if (moved) writeBoxTags(tags);
      removeFile(PICKS_PATH);
      log('My picks are now tagged favorites (' + moved + ').');
    } catch (e) {
      log("ERROR: Couldn't turn the old My picks (" + PICKS_PATH + ') into favorites: ' + e.message);
    }
  })();

  // ---------- Filters ----------

  // The usable GitHub filters' names, lowercase -> as written (the same ones
  // the player plays, so a broken GitHub filter blocks no custom name).
  function githubNames() {
    return new Map(logic.readFilters().filter((f) => f.source === 'github').map((f) => [f.name.toLowerCase(), f.name]));
  }

  // Custom filters that are copies of GitHub ones (the starting filters setup
  // used to copy onto each box) are dropped, the first time GitHub filters are
  // here. Only once: a custom filter GitHub clashes with later is skipped, not
  // deleted, so nothing the person made is lost.
  const COPIES_DROPPED = videoRoot + '/.custom-copies-dropped';
  (function dropCustomCopies() {
    const github = githubNames();
    if (!github.size || readText(COPIES_DROPPED) !== null) return;
    writeText(COPIES_DROPPED, 'done\n');
    try {
      const { custom } = logic.readRawFilters();
      const kept = custom.filter((f) => !(f && typeof f.name === 'string' && f.github === undefined && github.has(f.name.toLowerCase())));
      if (kept.length === custom.length) return;
      for (const f of custom) {
        if (!kept.includes(f)) log('Dropping the custom playlist ' + f.name + ': GitHub has a playlist of that name.');
      }
      writeText(logic.FILTERS_PATH, JSON.stringify({ filters: kept }, null, 2) + '\n');
    } catch (e) {
      log("ERROR: Couldn't drop the custom copies of the GitHub playlists: " + e.message);
    }
  })();

  // A filter as saved: only the fields a filter has, its entries tidied.
  function tidyFilter(f) {
    // Tags and websites (the old single website saved as a list of one).
    const sites = f.websites !== undefined ? f.websites : f.website !== undefined ? [f.website] : [];
    const out = { name: f.name };
    if ((f.anyOf && f.anyOf.length) || !sites.length) Object.assign(out, { anyOf: f.anyOf, except: f.except || [] });
    if (sites.length) {
      out.websites = sites.map((site) => Object.assign({ url: site.url, refreshMinutes: site.refreshMinutes || 1 },
        site.hideAddressCode ? { hideAddressCode: true } : {}));
    }
    out.schedule = [];
    for (const e of f.schedule || []) {
      const entry = {};
      if (e.from) { entry.from = e.from; entry.to = e.to; }
      if (e.weekdays && e.weekdays.length) entry.weekdays = e.weekdays;
      if (e.also && e.also.length) entry.also = e.also;
      if (e.times && e.times.length) entry.times = e.times.map((w) => ({ start: w.start, stop: w.stop }));
      out.schedule.push(entry);
    }
    return out;
  }

  // The items each filter plays now, by name: those that suit the way the TV faces.
  function playsNow() {
    const all = logic.items();
    const facing = logic.readScreen();
    return Object.fromEntries(logic.readFilters().map((f) => [f.name, logic.filterItems(f, all)
      .filter((i) => logic.suitsScreen(i.file, facing, i.folderTags.concat(i.boxTags))).map((i) => i.path)]));
  }

  // GET /api/filters: the box's filters, GitHub's as GitHub has them, the
  // names of those off here, and a version that changes with the first two,
  // but not when a filter is turned off or on. Each of the box's own has
  // `was`, its saved name: a save sends it back, so a renamed filter is known.
  function filtersGiven() {
    const filters = logic.listFilters();
    const { github } = logic.readRawFilters();
    const unswitched = filters.map(({ off, ...f }) => f);
    const version = crypto.createHash('sha256').update(JSON.stringify([unswitched, github])).digest('hex').slice(0, 16);
    const named = filters.map((f) => (f.github === undefined ? Object.assign({}, f, { was: f.name }) : f));
    return { filters: named, github, off: logic.readGithubOff(), version, plays_now: playsNow() };
  }

  // POST /api/filters { filters, version }: replaces the box's filters, in
  // order, after checking every one: its own, and GitHub ones (with `github`,
  // their GitHub name), saved as a marker when the same as GitHub's and in
  // full (the box's) when not. No PIN, like the rest of the website.
  // `version` came with the list the change was made to. If the filters have
  // changed since, on the box or in GitHub, saving would undo that, so
  // it is refused; without one too.
  // Not when it is what is saved already: the answer to a first try was lost.
  // The box's own filters stay off or on as the box has them, whatever is
  // sent: a list can be older than a switch, which takes effect at once.
  // Answers as GET does, with what it saved.
  async function saveFilters(body) {
    if (!body || !Array.isArray(body.filters)) return fail('Bad request.');
    const githubRaw = new Map(logic.readRawFilters().github
      .filter((f) => f && typeof f.name === 'string').map((f) => [f.name.toLowerCase(), f]));
    // A GitHub filter GitHub no longer has, sent unchanged (no tags of its own), is left out.
    const isMarker = (f) => f && typeof f.github === 'string' && f.anyOf === undefined && f.website === undefined && f.websites === undefined;
    const given = body.filters.filter((f) => !(isMarker(f) && !githubRaw.has(f.github.toLowerCase())));
    // A marker sent as is stands for GitHub's filter.
    const full = given.map((f) => (isMarker(f)
      ? Object.assign({}, githubRaw.get(f.github.toLowerCase()), { github: githubRaw.get(f.github.toLowerCase()).name }) : f));
    const checked = logic.checkFilters(full);
    if (checked.errors.length) {
      const e = checked.errors[0];
      return fail((e.name || 'Playlist ' + (e.index + 1)) + ': ' + e.error + '.');
    }
    const github = githubNames();
    for (const f of full) {
      if (typeof f.github === 'string') {
        if (f.name !== f.github) return fail(f.name + ': a GitHub playlist keeps its name, ' + f.github + '.');
      } else {
        // The box's own filters can't take a GitHub filter's name.
        const clash = github.get(f.name.toLowerCase());
        if (clash) return fail(f.name + ': GitHub has a playlist called ' + clash + '; pick another name.');
        if (f.off !== undefined && typeof f.off !== 'boolean') return fail(f.name + ': "off" is true or false.');
      }
    }
    const own = logic.readRawFilters().custom.filter((f) => f && typeof f.name === 'string' && f.github === undefined);
    // The box's filter that `f` is: the one it was, or, when nothing in the
    // list was that one, the one of its name.
    const claimed = full.map((f) => f.was);
    const boxHas = (f) => own.find((x) => x.name === f.was) ||
      own.find((x) => x.name.toLowerCase() === f.name.toLowerCase() && !claimed.includes(x.name));
    const isOff = (f) => (boxHas(f) || f).off === true;
    const had = alwaysOn();
    const wasCalled = new Map(full.map((f) => [f.name, f.github === undefined && boxHas(f) ? boxHas(f).name : f.name]));
    const saved = full.map((f) => {
      const tidy = tidyFilter(f);
      if (typeof f.github !== 'string') return Object.assign(tidy, isOff(f) ? { off: true } : {});
      const theirs = githubRaw.get(f.github.toLowerCase());
      if (theirs && JSON.stringify(tidyFilter(theirs)) === JSON.stringify(tidy)) return { github: f.github };
      return Object.assign(tidy, { github: f.github });
    });
    const text = JSON.stringify({ filters: saved }, null, 2) + '\n';
    if (body.version !== filtersGiven().version && text !== readText(logic.FILTERS_PATH)) {
      log('Playlists not saved: they had changed since they were read.');
      return json(409, { error: 'The playlists have changed since you read them, so nothing was saved. Read them again, and make your change to what they are now.' });
    }
    writeText(logic.FILTERS_PATH, text);
    // The highest of those that didn't play all the time before.
    const starts = alwaysOn().find((name) => !had.includes(wasCalled.get(name)));
    const turnedOff = starts === undefined ? '' : onlyAlways(starts);
    const answer = filtersGiven(); // now: another page may save during the wait below
    const names = full.map((f) => f.name).join(', ');
    log('Playlists changed: ' + (names || 'none') + '.');
    await filtersChanged();
    return json(200, Object.assign({ message: 'Saved ' + saved.length + (saved.length === 1 ? ' playlist.' : ' playlists.') + turnedOff }, turnedOff ? { turned_off: turnedOff.trim() } : {}, answer));
  }

  // Only one filter plays all the time. The names, in order, of those that do
  // and are on: more than one only on a box from before this rule, or when
  // GitHub brings one.
  const alwaysOn = () => logic.readFilters().filter((f) => !f.off && logic.playsAllTheTime(f)).map((f) => f.name);
  // Turns off every other one that plays all the time, now that `name` does.
  // Each keeps its schedule. Gives the words for it, or ''.
  function onlyAlways(name) {
    const others = alwaysOn().filter((n) => n !== name);
    for (const other of others) setSwitch(other, false);
    if (!others.length) return '';
    return ' Only one playlist plays all the time, so ' + others.join(' and ') + (others.length > 1 ? ' are' : ' is') + ' off now.';
  }

  // Adds a filter that shows the page `made` (its name and addresses): all
  // day, every day, first in the list, and off. Answers its name, or the name
  // of the filter that shows the page already, or null when it can't.
  function filterForPage(made, hideAddressCode) {
    const { name, address, ipAddress } = made;
    const hosts = [address, ipAddress].filter(Boolean).map((a) => new URL(a).hostname);
    const showing = logic.readFilters().find((f) => (f.websites || []).some((site) => logic.hostedPage(site.url, hosts) === name));
    if (showing) return showing.name;
    try {
      const text = readText(logic.FILTERS_PATH);
      const saved = text === null ? { filters: [] } : JSON.parse(text);
      if (!saved || !Array.isArray(saved.filters)) throw new Error(logic.FILTERS_PATH + " isn't a list of playlists");
      const taken = logic.listFilters().map((f) => String(f.name).toLowerCase());
      const title = name.split('-').filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');
      let called;
      for (let n = 0; !called; n++) {
        const end = n === 0 ? '' : n === 1 ? ' page' : ' page ' + n;
        const tried = title.slice(0, 30 - end.length).trim() + end;
        if (logic.isFilterName(tried) && !taken.includes(tried.toLowerCase())) called = tried;
      }
      const site = Object.assign({ url: address, refreshMinutes: 60 }, hideAddressCode ? { hideAddressCode: true } : {});
      const filter = { name: called, websites: [site], schedule: [{ from: '01-01', to: '12-31' }], off: true };
      writeText(logic.FILTERS_PATH, JSON.stringify({ filters: [filter].concat(saved.filters) }, null, 2) + '\n');
      log('Pages: made the playlist ' + called + ' for ' + name + ', off.');
      return called;
    } catch (e) {
      log("WARNING: Pages: couldn't make a playlist for " + name + ': ' + e.message);
      return null;
    }
  }

  // POST /api/pages { name, design, hideAddressCode }: a new page, empty or
  // from one of the box's designs, and a filter that shows it once it's
  // turned on.
  function makePage({ name, design, hideAddressCode }) {
    if (hideAddressCode !== undefined && typeof hideAddressCode !== 'boolean') return fail('"hideAddressCode" is true or false.');
    const from = design === undefined ? { files: [] } : pages.design(design);
    if (!from) return fail('The box has no design called ' + design + '.');
    const made = pages.make(name, from.files);
    if (made.status !== 201) return made;
    const page = JSON.parse(made.body);
    const filter = filterForPage(page, hideAddressCode === undefined ? from.hideAddressCode : hideAddressCode);
    return json(201, Object.assign(page, filter ? { filter } : {}));
  }

  // POST /api/pages/picture { name, file, picture }: a photo, onto a page as a
  // new .jpg: an upload's, or one sent in the chat. It is made afresh, so what
  // the camera wrote in it, such as where it was taken, doesn't go along.
  async function putPicture({ name, file, picture }) {
    if (typeof name !== 'string' || typeof file !== 'string' || typeof picture !== 'string') return fail('Bad request.');
    if (!/[^/]\.jpg$/.test(file)) return fail('Give the picture a name that ends in .jpg, such as photos/decaf-1.jpg.');
    const cant = pages.add(name, file);
    if (cant) return cant;
    const upload = picture.startsWith(logic.PHOTOS + '/') ? picture.slice(logic.PHOTOS.length + 1) : null;
    let from;
    let own = null; // a folder for a photo from the chat, which isn't a file yet
    try {
      if (upload !== null) {
        if (!uploadNames().includes(upload)) return json(404, { error: 'No upload named ' + upload + '.' });
        if (!config.photoExtensions.includes(extensionOf(upload))) return fail(upload + ' is a video. Only a photo can go on a page.');
        from = PHOTOS_DIR + '/' + upload;
      } else {
        const bytes = options.chatPhoto ? options.chatPhoto(picture) : null;
        if (!bytes) return json(404, { error: 'No photo called ' + picture + '. A photo from the chat goes when its conversation does.' });
        own = fs.mkdtempSync(nodePath.join(os.tmpdir(), SMALL_PREFIX));
        from = nodePath.join(own, 'photo.jpg');
        fs.writeFileSync(from, bytes);
      }
      const made = await options.pagePicture(from);
      return pages.add(name, file, made);
    } catch (e) {
      if (e.busy) return json(503, { error: 'The box is busy with other pictures. Try again in a minute.' });
      log("WARNING: Couldn't put a picture on " + name + ': ' + e.message);
      return json(500, { error: "The box couldn't read that photo." });
    } finally {
      if (own) fs.rmSync(own, { recursive: true, force: true });
    }
  }

  // GET /api/pages/look?name=…: a picture of a page the box hosts, as the TV
  // would show it, whatever is on the TV. One at a time: each is a Chromium.
  let looking = false;
  async function lookAtPage(name) {
    const url = name && pages.ownAddress(name);
    if (!url) return json(404, { error: "There's no page called " + name + '.' });
    if (looking) return json(503, { error: 'The box is busy with another picture of a page. Try again in a minute.' });
    looking = true;
    let shot = null;
    try {
      shot = await options.pageShot(url, ...(PICTURE_SIZE[logic.readScreen()] || PICTURE_SIZE.portrait));
      if (shot.refused) return json(502, { error: 'The page ' + name + " didn't load: " + shot.refused + '.' });
      if (shot.incomplete) return json(502, { error: 'The page ' + name + " didn't load whole: " + shot.incomplete + '.' });
      return { status: 200, type: 'image/jpeg', body: await options.pagePicture(shot.file) };
    } catch (e) {
      log("WARNING: Couldn't take a picture of the page " + name + ': ' + e.message);
      return json(502, { error: "The box couldn't take a picture of " + name + ': ' + e.message + '.' });
    } finally {
      looking = false;
      if (shot && shot.file) fs.rmSync(shot.file, { force: true });
    }
  }

  // ---------- Uploads ----------

  function extensionOf(name) {
    return name.includes('.') ? name.split('.').pop().toLowerCase() : '';
  }

  // null if the box can take every one of `files` ({ name, bytes }),
  // otherwise the refusal. Room can come from pages' earlier versions, which
  // go only when a file is really on its way (`arriving`).
  function checkFiles(files, arriving = false) {
    for (const f of files) {
      if (!logic.isVideoFile(f.name, true)) {
        return json(400, { error: 'Only JPEG or PNG photos and MP4, MOV or M4V videos can be added.' });
      }
      if (f.bytes > limits.maxBytes) {
        return json(413, { error: 'Too big: one file can be at most ' + gbText(limits.maxBytes) + '.' });
      }
    }
    const total = files.reduce((sum, f) => sum + f.bytes, 0);
    if (options.freeBytes() - total < limits.keepFreeBytes && !(pages && pages[arriving ? 'makeRoom' : 'hasRoom'](total, limits.keepFreeBytes))) {
      const what = files.length === 1 ? files[0].name : 'these ' + files.length + ' files';
      return json(507, { error: 'Not enough room on the box for ' + what + ': ' + gbText(limits.keepFreeBytes) + ' must stay free.' });
    }
    return null;
  }

  // The uploads, in the order they play.
  function uploadNames() {
    return (listFolder(PHOTOS_DIR) || []).filter((n) => logic.isVideoFile(n, true)).sort(logic.compareNames);
  }

  function listUploads() {
    return {
      uploads: uploadNames().map((name) => ({
        name,
        kind: config.photoExtensions.includes(extensionOf(name)) ? 'photo' : 'video',
        bytes: options.fileSize(PHOTOS_DIR + '/' + name),
      })),
    };
  }

  // Asked before a batch is sent, so a refusal shows before any file goes.
  function checkBatch(body) {
    const files = body && Array.isArray(body.files) ? body.files : null;
    const valid = files && files.length > 0 && files.every((f) =>
      f && typeof f.name === 'string' && Number.isInteger(f.bytes) && f.bytes >= 0);
    if (!valid) return fail('Bad request.');
    // From the visitor page: the visitor's name.
    let tag;
    if (body.name !== undefined) {
      const v = visitorTag(body.name);
      if (v.error) return fail(v.error);
      tag = v.tag;
    }
    const refused = checkFiles(files);
    if (refused) return refused;
    const answer = { message: 'Ready to add ' + files.length + (files.length === 1 ? ' file.' : ' files.') };
    if (tag) answer.tag = tag;
    return json(200, answer);
  }

  // One file, streamed to a hidden part file and then numbered into place.
  // `stream` is not read at all when the upload is refused.
  // With `tag` (from the visitor page) the saved file gets that box tag.
  async function receiveUpload({ name, length, stream, tag }) {
    if (typeof name !== 'string' || !Number.isInteger(length) || length < 0) return fail('Bad request.');
    const refused = checkVisitorTag(tag) || checkFiles([{ name, bytes: length }], true);
    if (refused) return refused;

    fs.mkdirSync(PHOTOS_DIR, { recursive: true });
    const part = PHOTOS_DIR + '/.upload-' + crypto.randomBytes(6).toString('hex');
    let received = 0;
    const counter = new Transform({
      transform(chunk, encoding, done) {
        received += chunk.length;
        done(received > length ? new Error('more than was said') : null, chunk);
      },
    });
    // The phone going away is expected; the box failing to write is not.
    // Newer Node passes the phone's own error on to the file too, so that
    // one isn't the box failing to write.
    let failure = null;
    let dropped = null;
    stream.on('error', (e) => { dropped = e; });
    const out = fs.createWriteStream(part, { flags: 'wx' });
    out.on('error', (e) => { if (e !== dropped) failure = e; });
    try {
      await pipeline(stream, counter, out);
    } catch (e) {
      received = -1;
    }
    if (received !== length) {
      fs.rmSync(part, { force: true });
      if (failure) log('ERROR: Upload of ' + name + ' failed on the box: ' + failure.message);
      log('Upload of ' + name + ' stopped partway; nothing kept.');
      return fail('The upload of ' + name + ' stopped partway; nothing was kept.');
    }
    const saved = numberIntoPlace(part, name);
    log('Uploaded photos/' + saved + ' (' + (length / MB).toFixed(1) + ' MB)' + (tag ? ' for ' + tag : ''));
    if (tag) {
      const rel = logic.PHOTOS + '/' + saved;
      const tags = logic.readBoxTags();
      const own = (Array.isArray(tags[rel]) ? tags[rel] : []).filter((t) => logic.isTagName(t));
      if (!own.includes(tag)) own.push(tag);
      tags[rel] = own;
      writeBoxTags(tags);
      await filtersChanged();
    }
    return json(200, { message: 'Added ' + name + '.', saved });
  }

  // POST /api/uploads/add { files, tag }: photos and videos picked in a form of
  // the chat, among the uploads in that order, each with the tag. All or none.
  async function addPicked({ files, tag: given }) {
    const tag = given === undefined ? '' : given; // none
    if (!Array.isArray(files) || !files.length || !files.every((f) => typeof f === 'string') || typeof tag !== 'string') return fail('Bad request.');
    if (tag === logic.UPLOAD_TAG) return fail('upload is given to every upload by the box.');
    if (tag && !logic.isTagName(tag)) return fail('Not a tag name: ' + JSON.stringify(tag) + '. Use lowercase letters, digits and dashes.');
    if (new Set(files).size !== files.length) return fail('Give each file once.');
    const picked = files.map((name) => (options.chatFile ? options.chatFile(name) : null));
    const gone = files.find((name, i) => !picked[i]);
    if (gone !== undefined) return json(404, { error: 'No file called ' + gone + '. One picked in the chat can be added once, and goes when its form or conversation does. Nothing was added.' });
    fs.mkdirSync(PHOTOS_DIR, { recursive: true });
    const added = [];
    try {
      for (const [i, { file, called }] of picked.entries()) {
        const { size } = fs.statSync(file);
        const saved = numberIntoPlace(file, called, true);
        options.chatFileAdded(files[i]);
        added.push(logic.PHOTOS + '/' + saved);
        log('Uploaded photos/' + saved + ' (' + (size / MB).toFixed(1) + ' MB) from the chat' + (tag ? ' for ' + tag : ''));
      }
    } catch (e) {
      log("ERROR: Couldn't add a file from the chat: " + e.message);
      if (!added.length) return json(500, { error: "The box couldn't add those files." });
    }
    const tags = logic.readBoxTags();
    for (const rel of added) tags[rel] = tag ? [tag] : [];
    const tagged = tag ? ', tagged ' + tag : '';
    writeBoxTags(tags);
    await filtersChanged();
    if (added.length < files.length) return json(500, { error: "The box couldn't add them all. These were added" + tagged + ': ' + added.join(', ') + '. These can be tried again: ' + files.slice(added.length).join(', ') + '.' });
    return json(200, { message: 'Added ' + added.length + (added.length === 1 ? ' upload' : ' uploads') + tagged + '.', added });
  }

  // Gives the part file the next number. A link never overwrites, so two
  // uploads finishing at once can't take the same number. The last number
  // given is kept in a hidden file, so removing the newest upload never
  // frees its number: phones keep each upload's picture cached by its name.
  function numberIntoPlace(part, original, keep = false) {
    const base = cleanName(original);
    for (;;) {
      let last = 0;
      try { last = Number(fs.readFileSync(COUNTER_PATH, 'utf8').trim()) || 0; } catch (e) { /* none yet */ }
      const highest = (listFolder(PHOTOS_DIR) || [])
        .map((n) => /^(\d+)-/.exec(n))
        .filter(Boolean)
        .reduce((max, m) => Math.max(max, Number(m[1])), last);
      const number = highest + 1;
      const final = String(number).padStart(5, '0') + '-' + base;
      try {
        fs.linkSync(part, PHOTOS_DIR + '/' + final);
        fs.rmSync(part, { force: true });
        // The upload is saved even if this fails: only log it.
        try {
          fs.writeFileSync(COUNTER_PATH + '.new', number + '\n');
          fs.renameSync(COUNTER_PATH + '.new', COUNTER_PATH);
        } catch (e) {
          log("ERROR: Couldn't save the upload counter: " + e.message);
        }
        return final;
      } catch (e) {
        if (e.code !== 'EEXIST') {
          if (!keep) fs.rmSync(part, { force: true });
          throw e;
        }
      }
    }
  }

  // 'Beach Day!!.MOV' -> 'beach-day.mov'; '写真.jpg' -> 'upload.jpg'.
  function cleanName(original) {
    const extension = extensionOf(original);
    const stem = original.slice(0, original.length - extension.length - 1)
      .toLowerCase()
      .replace(/[^a-z0-9._-]+/g, '-')
      .slice(0, 60)
      .replace(/^-+|-+$/g, '');
    return (stem || 'upload') + '.' + extension;
  }

  async function removeUpload(body) {
    const name = body && typeof body.name === 'string' ? body.name : '';
    if (!uploadNames().includes(name)) return json(404, { error: 'No upload named ' + name + '.' });
    const file = PHOTOS_DIR + '/' + name;
    if (options.beforeRemove) await options.beforeRemove(file);
    removeFile(file);
    log('Removed photos/' + name);
    dropTags(logic.PHOTOS + '/' + name);
    await filtersChanged();
    return ok('Removed ' + name + '.');
  }

  // GET /api/uploads/picture?name=…: a small picture of an upload, made now.
  // With a video from GitHub's path as the name, of that.
  async function uploadPicture(name) {
    const video = logic.items().find((i) => !isUpload(i) && i.path === name);
    if (video) {
      try {
        return { status: 200, type: 'image/jpeg', body: await options.smallPicture(video.file) };
      } catch (e) {
        if (e.busy) return json(503, { error: 'The box is busy with other small pictures. Try again in a minute.' });
        log("WARNING: Couldn't make a small picture of " + name + ': ' + e.message);
        return json(500, { error: "The box couldn't make a small picture of " + name + '.' });
      }
    }
    if (!uploadNames().includes(name)) return json(404, { error: 'No upload named ' + (name || '') + '.' });
    try {
      return { status: 200, type: 'image/jpeg', body: await options.smallPicture(PHOTOS_DIR + '/' + name) };
    } catch (e) {
      if (e.busy) return json(503, { error: 'The box is busy with other small pictures. Try again in a minute.' });
      if (!uploadNames().includes(name)) return json(404, { error: 'No upload named ' + name + '.' }); // removed meanwhile
      log("WARNING: Couldn't make a small picture of photos/" + name + ': ' + e.message);
      return json(500, { error: "The box couldn't make a small picture of " + name + '.' });
    }
  }

  // POST /api/visitor/play { tag, keep: [name…] }: the visitor page's last step.
  // Every other upload with the visitor's tag (from an earlier visit under
  // the same name) is deleted, so only `keep` is left under it, then the tag
  // plays until cleared. Refused, doing nothing, unless the tag is one a
  // visitor's name gives and every kept name is an upload with that tag.
  async function visitorPlay(body) {
    const tag = body ? body.tag : undefined;
    const keep = body && Array.isArray(body.keep) ? body.keep : null;
    if (typeof tag !== 'string' || checkVisitorTag(tag)) return fail('Bad request.');
    const tags = logic.readBoxTags();
    const has = (name) => Array.isArray(tags[logic.PHOTOS + '/' + name]) && tags[logic.PHOTOS + '/' + name].includes(tag);
    const names = uploadNames();
    if (!keep || !keep.length || !keep.every((n) => typeof n === 'string' && names.includes(n) && has(n))) return fail('Bad request.');
    for (const name of names.filter((n) => has(n) && !keep.includes(n))) {
      const file = PHOTOS_DIR + '/' + name;
      if (options.beforeRemove) await options.beforeRemove(file);
      removeFile(file);
      log('Removed photos/' + name + ' (' + tag + ' added new pictures)');
      dropTags(logic.PHOTOS + '/' + name);
    }
    await filtersChanged();
    return show({ tags: [tag], until: 'cleared' });
  }

  // What to send for GET /photos/<name>: { status, headers, path, start, end }
  // for the server to stream, or an answer with nothing to stream.
  function fileResponse(urlPath, range) {
    let name;
    try {
      name = decodeURIComponent(urlPath.split('?')[0].slice('/photos/'.length));
    } catch (e) {
      name = null;
    }
    if (!name || !uploadNames().includes(name)) return json(404, { error: 'Not found.' });
    const file = PHOTOS_DIR + '/' + name;
    const size = options.fileSize(file);
    if (size === null) return json(404, { error: 'Not found.' });
    const headers = {
      'Content-Type': CONTENT_TYPES[extensionOf(name)] || 'application/octet-stream',
      'Accept-Ranges': 'bytes',
      // An upload's name never changes and is never reused.
      'Cache-Control': 'max-age=31536000, immutable',
    };
    const m = typeof range === 'string' ? /^bytes=(\d*)-(\d*)$/.exec(range.trim()) : null;
    if (!m || (m[1] === '' && m[2] === '')) {
      return { status: 200, headers: Object.assign(headers, { 'Content-Length': size }), path: file, start: 0, end: size - 1 };
    }
    let start;
    let end;
    if (m[1] === '') {
      start = Math.max(0, size - Number(m[2]));
      end = size - 1;
    } else {
      start = Number(m[1]);
      end = m[2] === '' ? size - 1 : Math.min(Number(m[2]), size - 1);
    }
    if (start >= size || start > end) {
      return { status: 416, headers: { 'Content-Range': 'bytes */' + size }, body: '' };
    }
    return {
      status: 206,
      headers: Object.assign(headers, { 'Content-Range': 'bytes ' + start + '-' + end + '/' + size, 'Content-Length': end - start + 1 }),
      path: file,
      start,
      end,
    };
  }

  // POST /api/show: { tags: [...], filters: [...], items: [...], until } plays
  // everything with any of the tags, everything the filters pick, and the items; { target: 'black' }.
  function show(body) {
    const black = body.target === 'black';
    let tags = [];
    let picked = [];
    let single = [];
    if (!black) {
      tags = body.tags === undefined ? [] : body.tags;
      picked = body.filters === undefined ? [] : body.filters;
      single = body.items === undefined ? [] : body.items;
      if (![tags, picked, single].every(Array.isArray)) return fail('Bad request.');
      tags = Array.from(new Set(tags));
      picked = Array.from(new Set(picked));
      single = Array.from(new Set(single));
      if (!tags.length && !picked.length && !single.length) return fail('Pick one or more tags or playlists to play.');
      const all = logic.items();
      const inUse = logic.tagsInUse(all);
      const unknownTag = tags.find((t) => !inUse.includes(t));
      if (unknownTag !== undefined) return fail('No tag called ' + String(unknownTag) + ' on the box.');
      const filters = logic.readFilters();
      const unknownFilter = picked.find((n) => !logic.findFilter(filters, n));
      if (unknownFilter !== undefined) return fail('No playlist called ' + String(unknownFilter) + ' on the box.');
      const wrong = single.map((p) => whyNotPlay(p, all)).find(Boolean);
      if (wrong) return fail(wrong);
    }

    const until = body.until === undefined ? 'schedule' : body.until;
    const minutes = Number(until);
    if (until !== 'schedule' && until !== 'cleared' && !(Number.isInteger(minutes) && minutes > 0)) {
      return fail('Not a number of minutes: ' + until);
    }
    if (minutes > MOST_MINUTES) return fail('At most a year, which is ' + MOST_MINUTES + ' minutes.');

    const at = now();
    const override = {
      tags: black ? null : tags,
      filters: black ? [] : picked,
      items: single.length ? single : undefined,
      setAt: at.getTime(),
      expires: until === 'schedule' || until === 'cleared' ? null : at.getTime() + minutes * 60 * 1000,
      untilCleared: until === 'cleared',
    };
    const text = JSON.stringify(override) + '\n';
    if (!logic.parseOverride(text).ok) return fail('Bad request.');
    writeText(logic.OVERRIDE_PATH, text);

    const label = black ? 'black' : logic.pickName(tags, picked, single);
    if (until === 'schedule') return ok('Showing ' + label + ' until the schedule next changes.');
    if (until === 'cleared') return ok('Showing ' + label + ' until someone goes back to the schedule.');
    return ok('Showing ' + label + ' until ' + logic.formatTime(new Date(override.expires), at) +
      ', then back to the schedule.');
  }

  // A tap on Play in the chat's lists: plays one { playlist }, { item } or { tag } until
  // the schedule next changes, and PLAY_MOST at most, also when the schedule is
  // edited meanwhile. `called`: what the person knows an item as. Gives
  // { until }, or { no }: why not.
  function playNow({ playlist, item, tag, called }) {
    const f = item === undefined && tag === undefined ? logic.findFilter(logic.readFilters(), playlist) : null;
    if (item !== undefined) {
      const no = whyNotPlay(item, logic.items(), called);
      if (no) return { no };
    } else if (tag !== undefined) {
      if (!(allTags().find((t) => t.name === tag) || {}).suits_the_tv) return { no: 'Nothing tagged ' + tag + ' would show right now.' };
    } else if (!f) {
      return { no: 'No playlist called ' + playlist + ' on the box.' };
    } else if (!f.websites.length && !playsNow()[f.name].length) {
      return { no: f.name + ' has nothing to show right now.' };
    }
    const at = now();
    const text = JSON.stringify({
      tags: tag === undefined ? [] : [tag], filters: f ? [f.name] : [], items: item === undefined ? undefined : [item],
      setAt: at.getTime(), expires: at.getTime() + PLAY_MOST, orSchedule: true, untilCleared: false,
    }) + '\n';
    writeText(logic.OVERRIDE_PATH, text);
    const { endsAt } = logic.decideOverride(logic.parseOverride(text).value, logic.readFilters(), at);
    return { until: logic.formatTime(endsAt, at) };
  }

  // Why an item can't be played by itself, in words, or null.
  function whyNotPlay(name, all, called = String(name)) {
    const item = all.find((i) => i.path === name);
    if (!item) return 'Nothing called ' + called + ' on the box.';
    if (!logic.isItemPath(name)) return called + " can't be played by itself, because of the + in its name. Play one of its tags.";
    const tags = item.folderTags.concat(item.boxTags);
    const facing = logic.readScreen();
    if (logic.suitsScreen(item.file, facing, tags)) return null;
    const shape = logic.itemShape(item.file, tags);
    if (shape) return called + ' is ' + shape + ' and the TV is ' + facing + ", so it wouldn't show.";
    return "The box can't tell the shape of " + called + ", so it wouldn't show." + (isUpload(item) ? ' Tag it portrait or landscape first.' : '');
  }

  // POST /api/screen { orientation }: the TV was turned on its mount. No PIN,
  // like Play. The player turns the picture within a second.
  function turnScreen(body) {
    const orientation = body && body.orientation;
    if (!logic.ORIENTATIONS.includes(orientation)) return fail('The TV is portrait or landscape.');
    writeText(logic.SCREEN_PATH, JSON.stringify({ orientation }) + '\n');
    log('Screen: ' + orientation + '.');
    return ok('The picture is turned for a ' + orientation + ' TV.');
  }

  // POST /api/flip { orientation, flipped }: the picture comes out upside
  // down for the way the TV faces (or is back the usual way). No PIN, like
  // the TV buttons. Saved on the box, so it lasts through restarts and
  // updates; the player turns the picture within a second.
  function flipPicture(body) {
    const orientation = body && body.orientation;
    const flipped = body && body.flipped;
    if (!logic.ORIENTATIONS.includes(orientation)) return fail('The TV is portrait or landscape.');
    if (flipped !== true && flipped !== false) return fail('Say true or false.');
    const saved = Object.assign(logic.readFlip(), { [orientation]: flipped });
    writeText(logic.FLIP_PATH, JSON.stringify(saved) + '\n');
    log('Picture: ' + (flipped ? 'turned over' : 'the usual way up') + ' for a ' + orientation + ' TV.');
    return ok(flipped ? 'The picture is turned over for a ' + orientation + ' TV.'
      : 'The picture is the usual way up for a ' + orientation + ' TV.');
  }

  // GET /api/tilt: whether the box follows a tilt switch on the TV, and the
  // way the TV faces while it's closed. POST { on, closed }: switches it on
  // or off, and (optionally) says which way round it reads. No PIN, like the
  // TV buttons; the player starts or stops following it within a second.
  function setTilt(body) {
    const on = body && body.on;
    const closed = body && body.closed;
    if (on !== true && on !== false) return fail('Say true or false.');
    if (closed !== undefined && !logic.ORIENTATIONS.includes(closed)) return fail('The TV is portrait or landscape.');
    const saved = { on, closed: closed || logic.readTilt().closed };
    writeText(logic.TILT_PATH, JSON.stringify(saved) + '\n');
    log('Tilt switch: ' + (on ? 'on, closed while ' + saved.closed : 'off') + '.');
    return ok(on ? 'The box follows the tilt switch on the TV.'
      : "The box doesn't read a tilt switch. Say which way the TV faces when you turn it.");
  }

  // GET /api/power: whether the TV follows the device plugged into
  // roboPower, the threshold, and the latest reading. POST { on } and/or
  // { threshold }: the other is kept. No PIN, like the TV buttons; the
  // player follows it, or stops, within a second.
  function powerSetting() {
    const { on, threshold } = logic.readPower();
    const reading = options.powerReading ? options.powerReading() : null;
    return { on, threshold, reading, above: Boolean(reading) && reading.power > threshold };
  }
  function setPower(body) {
    const given = (k) => body && Object.prototype.hasOwnProperty.call(body, k);
    if (!given('on') && !given('threshold')) return fail('Say true or false, or a threshold.');
    if (given('on') && body.on !== true && body.on !== false) return fail('Say true or false.');
    if (given('threshold') && !logic.isThreshold(body.threshold)) {
      return fail('The threshold is a whole number from 1 to ' + logic.MOST_POWER + '.');
    }
    const saved = logic.readPower();
    if (given('on')) saved.on = body.on;
    if (given('threshold')) saved.threshold = body.threshold;
    writeText(logic.POWER_PATH, JSON.stringify(saved) + '\n');
    const said = saved.on || given('threshold') ? ', threshold ' + saved.threshold : '';
    log('roboPower: ' + (saved.on ? 'on' : 'off') + said + '.');
    if (saved.on) {
      return ok('The TV turns on while the device reads more than ' + saved.threshold + ', and off 5 seconds after it stops.');
    }
    return ok(given('on') ? 'The TV turns on and off with the shows again.' : "Saved. It's used once you switch this on.");
  }

  // POST /api/github-filters { name, on }: turns any filter off on this box
  // (it doesn't play on its schedule here) or back on. No PIN. A GitHub
  // filter's name is kept in a file of its own; one of the box's own has
  // "off" in filters.json.
  function switchFilter(body) {
    const name = body && body.name;
    const on = body && body.on;
    if (on !== true && on !== false) return fail('Say true or false.');
    const filter = typeof name === 'string' ? setSwitch(name, on) : null;
    if (!filter) return fail('There is no playlist called ' + String(name) + ' on this box.');
    if (!on) return ok(name + " won't play on its schedule on this box. It can still be picked by hand.");
    if (filter.source === undefined && !(filter.schedule || []).length) return ok(name + ' is on, but it has no days and times, so it only plays when picked by hand.');
    return ok(name + ' plays on its schedule again.' + (alwaysOn().includes(name) ? onlyAlways(name) : ''));
  }
  // Turns the filter called `name` off or on. Gives the filter, or null when
  // there is none.
  function setSwitch(name, on) {
    const fromGithub = logic.readFilters().filter((f) => f.source === 'github');
    const github = fromGithub.map((f) => f.name);
    if (!github.includes(name)) {
      const { custom } = logic.readRawFilters();
      const at = custom.findIndex((f) => f && f.github === undefined && f.name === name);
      if (at < 0) return null;
      const { off: was, ...filter } = custom[at];
      custom[at] = Object.assign(filter, on ? {} : { off: true });
      writeText(logic.FILTERS_PATH, JSON.stringify({ filters: custom }, null, 2) + '\n');
      log('Playlist ' + name + ': ' + (on ? 'on' : 'off on this box') + '.');
      return filter;
    }
    const off = logic.readGithubOff().filter((n) => n !== name && github.includes(n));
    if (!on) off.push(name);
    writeText(logic.GITHUB_OFF_PATH, JSON.stringify({ off }) + '\n');
    log('GitHub playlist ' + name + ': ' + (on ? 'on' : 'off on this box') + '.');
    return fromGithub.find((f) => f.name === name);
  }

  // GET /api/address-code: whether the TV shows the address code, and the
  // address. POST { show }: switches it, with no PIN, like the TV buttons.
  function addressCode() {
    const address = options.readAddress ? options.readAddress() : null;
    return { show: logic.addressCodeOn(), onDark: logic.addressCodeOnDark(), url: addressUrl(address, config.box.webPort) };
  }
  // POST { show } and/or { onDark }: each true or false; the other is kept.
  function switchAddressCode(body) {
    const given = (k) => body && Object.prototype.hasOwnProperty.call(body, k);
    if (!given('show') && !given('onDark')) return fail('Say true or false.');
    for (const k of ['show', 'onDark']) {
      if (given(k) && body[k] !== true && body[k] !== false) return fail('Say true or false.');
    }
    const saved = { show: given('show') ? body.show : logic.addressCodeOn(), onDark: given('onDark') ? body.onDark : logic.addressCodeOnDark() };
    writeText(logic.ADDRESS_CODE_PATH, JSON.stringify(saved) + '\n');
    if (given('show')) log('Address code on the TV: ' + (saved.show ? 'on' : 'off') + '.');
    if (given('onDark')) log('Address code on a dark screen: ' + (saved.onDark ? 'on' : 'off') + '.');
    if (given('onDark') && !given('show')) {
      return ok(saved.onDark ? 'The address stays up when the screen is dark.' : 'The address goes when the screen is dark.');
    }
    return ok(saved.show ? 'The TV shows the address.' : "The TV doesn't show the address.");
  }

  // GET /api/overlay: whether the TV shows the time and weather, and the
  // place it's for. POST { show } and/or { place }, with no PIN like the
  // other TV settings: a place is looked up (options.geocode(name) ->
  // promise of Open-Meteo's matches) and saved only on the box; "" clears it.
  function overlaySetting() {
    const o = logic.readOverlay();
    return { show: o.show, place: overlay.placeLabel(o.place) };
  }
  async function setOverlay(body) {
    const given = (k) => body && Object.prototype.hasOwnProperty.call(body, k);
    if (!given('show') && !given('place')) return fail('Say true or false, or a place.');
    if (given('show') && body.show !== true && body.show !== false) return fail('Say true or false.');
    if (given('place') && typeof body.place !== 'string') return fail('Say a place.');
    const saved = logic.readOverlay();
    let found;
    if (given('place') && body.place.trim()) {
      const { name, within } = overlay.splitPlace(body.place);
      try {
        found = overlay.pickPlace(await (options.geocode || overlay.geocode)(name), within);
      } catch (e) {
        found = null;
      }
      if (!found) return fail("Couldn't find that place.");
    }
    if (given('show')) saved.show = body.show;
    if (given('place')) saved.place = found || null;
    writeText(logic.OVERLAY_PATH, JSON.stringify(saved) + '\n');
    if (given('show')) log('Time and weather: ' + (saved.show ? 'on' : 'off') + '.');
    if (given('place')) log('Time and weather place: ' + (overlay.placeLabel(saved.place) || 'none') + '.');
    if (given('place')) return ok(saved.place ? 'Weather for ' + overlay.placeLabel(saved.place) + '.' : 'No place set.');
    return ok(saved.show ? 'The TV shows the time and weather.' : "The TV doesn't show the time and weather.");
  }

  async function handle({ method, path, headers, body }) {
    const route = method + ' ' + path.split('?')[0];
    if (refusedOrigin(method, headers, config.box.webPort)) return json(403, { error: PAGES_REFUSED });
    if (route === 'GET /api/pages') return json(200, pages ? pages.list() : []);
    if (route === 'GET /api/pages/removed') return json(200, pages ? pages.removed() : []);
    if (route === 'GET /api/pages/versions') {
      return pages ? pages.versions(new URL(path, 'http://box').searchParams.get('name')) : json(200, []);
    }
    if (route === 'GET /api/pages/read') {
      const asked = new URL(path, 'http://box').searchParams;
      return pages ? pages.read(asked.get('name'), asked.get('file')) : json(404, { error: 'Not found.' });
    }
    if (route === 'GET /api/pages/designs') return json(200, pages ? pages.designs() : []);
    if (route === 'GET /api/pages/look') {
      return pages ? lookAtPage(new URL(path, 'http://box').searchParams.get('name')) : json(404, { error: 'Not found.' });
    }
    if (['POST /api/pages', 'POST /api/pages/remove', 'POST /api/pages/restore', 'POST /api/pages/change', 'POST /api/pages/picture'].includes(route)) {
      let parsed;
      try { parsed = JSON.parse(body || '{}'); } catch (e) { return fail('Bad request.'); }
      if (!pages) return json(404, { error: 'Not found.' });
      const { name, version, file, changes } = parsed || {};
      if (route === 'POST /api/pages') return makePage(parsed || {});
      if (route === 'POST /api/pages/change') return pages.change(name, file, changes);
      if (route === 'POST /api/pages/picture') return putPicture(parsed || {});
      return route === 'POST /api/pages/remove' ? pages.remove(name) : pages.restore(name, version);
    }
    if (route === 'GET /') return { status: 200, type: 'text/html', body: PAGE, headers: NO_FRAMES };
    if (route === 'GET /api/status') {
      const text = readText(logic.STATUS_PATH);
      return json(200, { status: text === null ? null : text.trim() });
    }
    if (route === 'GET /api/choices') return json(200, choices());
    if (route === 'GET /api/uploads') return json(200, listUploads());
    if (route === 'GET /api/uploads/picture') return uploadPicture(new URL(path, 'http://box').searchParams.get('name'));
    if (route === 'GET /api/items') return json(200, listItems());
    if (route === 'GET /api/everything') return json(200, listEverything());
    if (route === 'GET /api/box') return json(200, aboutBox());
    if (route === 'GET /api/guide') return json(200, { text: readText(videoRoot + '/github-guide.md') });
    if (route === 'GET /api/filters') return json(200, filtersGiven());
    if (route === 'GET /api/screen') return json(200, { orientation: logic.readScreen() });
    if (route === 'GET /api/tv') {
      // A picture of the TV from the player, and how far it's turned.
      const shot = options.snapshot ? await options.snapshot() : null;
      if (shot && shot.black) return json(503, { error: shot.black, black: true });
      if (!shot || !shot.jpeg) return json(503, { error: "Can't see the TV right now." });
      return { status: 200, type: 'image/jpeg', body: shot.jpeg, headers: { 'X-Turned': String(shot.turned) } };
    }
    if (route === 'GET /api/flip') return json(200, logic.readFlip());
    if (route === 'GET /api/tilt') return json(200, logic.readTilt());
    if (route === 'GET /api/power') return json(200, powerSetting());
    if (route === 'GET /api/address-code') return json(200, addressCode());
    if (route === 'GET /api/overlay') return json(200, overlaySetting());
    if (route === 'POST /api/overlay') {
      let parsed;
      try { parsed = JSON.parse(body || '{}'); } catch (e) { return fail('Bad request.'); }
      return setOverlay(parsed);
    }
    if (route === 'POST /api/address-code') {
      let parsed;
      try { parsed = JSON.parse(body || '{}'); } catch (e) { return fail('Bad request.'); }
      return switchAddressCode(parsed);
    }
    if (route === 'POST /api/screen') {
      let parsed;
      try { parsed = JSON.parse(body || '{}'); } catch (e) { return fail('Bad request.'); }
      return turnScreen(parsed);
    }
    if (route === 'POST /api/flip') {
      let parsed;
      try { parsed = JSON.parse(body || '{}'); } catch (e) { return fail('Bad request.'); }
      return flipPicture(parsed);
    }
    if (route === 'POST /api/github-filters') {
      let parsed;
      try { parsed = JSON.parse(body || '{}'); } catch (e) { return fail('Bad request.'); }
      return switchFilter(parsed);
    }
    if (route === 'POST /api/tilt') {
      let parsed;
      try { parsed = JSON.parse(body || '{}'); } catch (e) { return fail('Bad request.'); }
      return setTilt(parsed);
    }
    if (route === 'POST /api/power') {
      let parsed;
      try { parsed = JSON.parse(body || '{}'); } catch (e) { return fail('Bad request.'); }
      return setPower(parsed);
    }
    if (route === 'GET /api/tags/all') return json(200, { tags: allTags() });
    if (route === 'POST /api/tags/rename' || route === 'POST /api/tags/remove') {
      let parsed;
      try { parsed = JSON.parse(body || '{}'); } catch (e) { return fail('Bad request.'); }
      return changeEverywhere(parsed && typeof parsed === 'object' ? parsed : {}, route === 'POST /api/tags/rename');
    }
    if (route === 'POST /api/tags' || route === 'POST /api/filters') {
      let parsed;
      try { parsed = JSON.parse(body || '{}'); } catch (e) { return fail('Bad request.'); }
      if (!parsed || typeof parsed !== 'object') return fail('Bad request.');
      return route === 'POST /api/tags' ? changeTag(parsed) : saveFilters(parsed);
    }
    if (route === 'POST /api/uploads/check' || route === 'POST /api/uploads/remove' || route === 'POST /api/uploads/add') {
      let parsed;
      try { parsed = JSON.parse(body || '{}'); } catch (e) { return fail('Bad request.'); }
      if (route === 'POST /api/uploads/add') return addPicked(parsed && typeof parsed === 'object' ? parsed : {});
      return route === 'POST /api/uploads/check' ? checkBatch(parsed) : removeUpload(parsed);
    }
    if (route === 'GET /api/log') {
      // ?lines=<how many>&containing=<words, in any case>: both can be left out.
      const asked = new URL(path, 'http://box').searchParams;
      const count = asked.has('lines') ? Number(asked.get('lines')) : LOG_LINES;
      if (!Number.isInteger(count) || count < 1 || count > MOST_LOG_LINES) return fail('Ask for 1 to ' + MOST_LOG_LINES + ' lines.');
      const words = (asked.get('containing') || '').toLowerCase();
      const most = count > LOG_LINES || words ? LONG_LOG_TAIL_BYTES : LOG_TAIL_BYTES;
      const text = readTail(videoRoot + '/scheduler.log', most);
      const lines = text === null ? [] : text.split('\n').filter((l) => l.trim() !== '');
      // The first line may be cut off where the read started, unless the
      // whole log fit.
      if (text !== null && text.length >= most) lines.shift();
      return json(200, { lines: lines.filter((l) => l.toLowerCase().includes(words)).slice(-count) });
    }
    if (route === 'POST /api/sync') {
      return startSync()
        ? ok('Checking GitHub for new videos. New ones play within a minute or two.')
        : ok('Already checking for new videos.');
    }
    if (route === 'POST /api/schedule') {
      removeFile(logic.OVERRIDE_PATH);
      return ok('Override cancelled. Following the schedule.');
    }
    if (route === 'POST /api/show' || route === 'POST /api/visitor/play') {
      let parsed;
      try { parsed = JSON.parse(body || '{}'); } catch (e) { return fail('Bad request.'); }
      if (!parsed || typeof parsed !== 'object') return fail('Bad request.');
      return route === 'POST /api/show' ? show(parsed) : visitorPlay(parsed);
    }
    return json(404, { error: 'Not found.' });
  }

  // Null when a file from the chat fits, with `coming` more bytes on their way,
  // or the refusal.
  function roomFor(name, bytes, coming) {
    const after = options.freeBytes() - bytes - coming;
    return after >= limits.keepFreeBytes || (pages && pages.makeRoom(bytes + coming, limits.keepFreeBytes)) ? null
      : json(507, { error: 'Not enough room on the box for ' + name + ': ' + gbText(limits.keepFreeBytes) + ' must stay free.' });
  }

  return { handle, choices, receiveUpload, fileResponse, roomFor, playNow, playsAllTheTime: logic.playsAllTheTime };
}

function gbText(bytes) {
  return Math.round((bytes / GB) * 10) / 10 + ' GB';
}

// A request that changes something, sent by a page that isn't the website's
// own port (a hosted page's, or a sandboxed frame's "null"): refused, so a
// page's script can't change the box. A request with no Origin (curl, a
// skill) is taken as before. (Which other sites are refused: fromOwnAddress
// in pages.js, where the requests come in, in startWebsite.)
// Nor can a page show the website in a frame and have someone tap in it.
const NO_FRAMES = { 'X-Frame-Options': 'DENY' };
const PAGES_REFUSED = "Pages on the box can't change the box.";
function refusedOrigin(method, headers, webPort) {
  if (method === 'GET' || method === 'HEAD') return false;
  const origin = headers && headers.origin;
  if (origin === undefined) return false;
  let url;
  try { url = new URL(origin); } catch (e) { return true; }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return true;
  const port = Number(url.port || (url.protocol === 'https:' ? 443 : 80));
  return port !== webPort;
}

function json(status, value) {
  return { status, type: 'application/json', body: JSON.stringify(value) };
}
// Names as a person would say them: a, b and c.
function inWords(names) { return names.join(', ').replace(/, (?=[^,]*$)/, ' and '); }
function ok(message) { return json(200, { message }); }
function fail(error) { return json(400, { error }); }

function contentType(type) {
  return /^(text\/|application\/json)/.test(type) ? type + '; charset=utf-8' : type;
}
function sendAnswer(res, r) {
  if (res.headersSent || res.destroyed) return;
  res.writeHead(r.status, Object.assign({ 'Content-Type': contentType(r.type), 'Cache-Control': 'no-store' }, r.headers));
  res.end(r.body);
}

// Serves the website, and the pages the box hosts (`options.pages`, or made
// here from pagesRoot, hostname, readAddress and pageChanged(name), told when
// a page's files change). A failure to listen is logged, not fatal: the TV
// keeps playing without it.
function startWebsite(options, port) {
  const freeBytes = () => {
    const s = fs.statfsSync(options.videoRoot);
    return s.bavail * s.bsize;
  };
  const pages = options.pages || createPages({
    root: options.pagesRoot || options.videoRoot + '/pages',
    config: options.config,
    hostname: options.hostname,
    readAddress: options.readAddress,
    freeBytes: options.freeBytes || freeBytes,
    log: options.log,
    changed: options.pageChanged,
    now: options.now,
  });
  pages.clearLeftovers();
  pages.forget();
  const daily = setInterval(pages.forget, 24 * 3600 * 1000);
  daily.unref();
  const site = createWebsite(Object.assign({
    startSync: syncStarter(options),
    freeBytes,
    chatPhoto: (name) => chat.photo(name),
    chatFile: (name) => chat.pickedFile(name),
    chatFileAdded: (name) => chat.letGo(name),
  }, options, { pages }));
  const agents = mcp.createMcp({ handle: site.handle, log: options.log, hostname: options.hostname, pagesPort: options.config.box.pagesPort, tick: options.tick });
  // What `options.chat` has goes first (the tests' adapters, fetch, wait and tick).
  const { fetch: chatFetch = fetch, ...forChat } = options.chat || {};
  const chat = createChat(Object.assign({
    agents,
    adapters: chatAdapters(chatFetch).filter((a) => TRIED.includes(a.id)),
    log: options.log,
    now: options.now,
    clockIsSet: options.clockIsSet,
    file: options.videoRoot + '/chat.json',
    spentFile: options.videoRoot + '/chat-spent.json',
    pagePicture: pages.picture,
    filesDir: options.videoRoot + '/chat-files',
    logDir: options.videoRoot + '/chat-log',
    hasRoom: site.roomFor,
    playNow: site.playNow,
    playsAllTheTime: site.playsAllTheTime,
  }, forChat));
  // No overall time limit, so a big upload on slow Wi-Fi isn't cut off.
  const server = http.createServer({ requestTimeout: 0 }, (req, res) => {
    const send = (r) => sendAnswer(res, r);
    const failed = (e) => {
      options.log('ERROR: Website: ' + e.message);
      send(json(500, { error: 'Something went wrong on the box.' }));
    };
    const urlPath = req.url.split('?')[0];
    // Before anything else, the streamed upload included.
    if (refusedOrigin(req.method, req.headers, options.config.box.webPort)) {
      req.resume();
      return send(json(403, { error: PAGES_REFUSED }));
    }
    if (req.method !== 'GET' && req.method !== 'HEAD' && !fromOwnAddress(req.headers)) {
      req.resume();
      return send(json(403, { error: OWN_ADDRESS }));
    }

    if ((req.method === 'GET' || req.method === 'HEAD') && urlPath.startsWith('/photos/')) {
      const r = site.fileResponse(urlPath, req.headers.range);
      if (r.type) return send(r);
      res.writeHead(r.status, r.headers);
      if (!r.path || r.end < r.start || req.method === 'HEAD') return res.end();
      // pipeline closes the file if the phone stops reading partway.
      pipeStreams(fs.createReadStream(r.path, { start: r.start, end: r.end }), res, () => {});
      return undefined;
    }

    // An upload: the file is the body, streamed to disk, never held in memory.
    if (req.method === 'POST' && urlPath === '/api/uploads') {
      const m = /[?&]name=([^&]*)/.exec(req.url);
      let name = null;
      try { name = m ? decodeURIComponent(m[1].replace(/\+/g, ' ')) : null; } catch (e) { name = null; }
      const t = /[?&]tag=([^&]*)/.exec(req.url);
      let tag;
      try { tag = t ? decodeURIComponent(t[1]) : undefined; } catch (e) { tag = ''; }
      const length = Number(req.headers['content-length']);
      if (!name || !Number.isInteger(length)) return send(json(400, { error: 'Bad request.' }));
      site.receiveUpload({ name, length, stream: req, tag }).then(send, failed);
      return undefined;
    }

    // A photo picked in the chat: small, but not text.
    if (req.method === 'POST' && urlPath === '/api/chat/photo') {
      chat.takePhoto({ headers: req.headers, path: req.url, stream: req }).then(send, failed);
      return undefined;
    }

    // A photo or video picked there for the TV, streamed to the disk.
    if (req.method === 'POST' && urlPath === '/api/chat/file') {
      chat.takeFile({ headers: req.headers, path: req.url, stream: req }).then(send, failed);
      return undefined;
    }

    // A list of filters can be long, and so can an agent's or a form; anything else is small.
    const forAgents = urlPath === '/mcp';
    const cap = forAgents ? mcp.MAX_LENGTH : ['/api/filters', '/api/chat/form'].includes(urlPath) ? 200000 : 10000;
    let body = '';
    let tooLong = false;
    req.setEncoding('utf8');
    req.on('data', (chunk) => {
      if (tooLong) return;
      body += chunk;
      if (body.length > cap) tooLong = true;
    });
    req.on('end', () => {
      if (forAgents) return agents.answer({ method: req.method, headers: req.headers, body, tooLong }).then(send, failed);
      if (tooLong) {
        return send(json(413, { error: urlPath === '/api/filters' ? 'That list of playlists is too long.' : 'That request is too long.' }));
      }
      // The owner's chat: not among the website's own, so an agent can't use it.
      const file = req.method === 'GET' && chatFile(urlPath, options.hostname || require('os').hostname());
      if (file) return send(file);
      if (urlPath === '/api/chat' || urlPath.startsWith('/api/chat/')) {
        return chat.route({ method: req.method, path: urlPath, headers: req.headers, body }).then(send, failed);
      }
      site.handle({ method: req.method, path: req.url, headers: req.headers, body }).then(send, failed);
    });
    return undefined;
  });
  // A connection that sends nothing for two minutes is closed.
  server.timeout = 120000;
  server.on('error', (e) => options.log('ERROR: Website on port ' + port + ': ' + e.message));
  server.listen(port, () => options.log('Website: http://' + require('os').hostname() + '.local' +
    (port === 80 ? '' : ':' + port) + '/'));
  server.on('close', () => clearInterval(daily));
  server.pagesServer = startPagesServer(pages, options.config.box.pagesPort, options.log);
  return server;
}

// Serves the pages the box hosts on their own port. Saves are streamed to
// disk once route() has checked them; a failure to listen is logged, not fatal.
function startPagesServer(pages, port, log) {
  const server = http.createServer({ requestTimeout: 0, headersTimeout: 60000 }, (req, res) => {
    const send = (r) => sendAnswer(res, r);
    const failed = (e) => {
      log('ERROR: Pages: ' + e.message);
      send(json(500, { error: 'Something went wrong on the box.' }));
    };
    let r;
    try { r = pages.route(req.method, req.url, req.headers); } catch (e) { req.resume(); return failed(e); }
    if (r.response) {
      req.resume();
      if (!r.response.file) return send(r.response);
      // A page's file is streamed: many slow phones mustn't fill the memory.
      // Its length is read from the file opened, which a save can't change.
      fs.promises.open(r.response.file).then(async (fh) => {
        const { size } = await fh.stat();
        res.writeHead(200, Object.assign({ 'Content-Type': contentType(r.response.type) }, r.response.headers, { 'Content-Length': size }));
        if (req.method === 'HEAD') { await fh.close(); return res.end(); }
        return pipeStreams(fh.createReadStream(), res, () => {});
      }).catch(() => send(json(404, { error: 'Not found.' })));
      return undefined;
    }
    pages.receive(Object.assign({ stream: req }, r.receive)).then(send, failed);
    return undefined;
  });
  server.timeout = 120000;
  server.on('error', (e) => log('ERROR: Pages on port ' + port + ': ' + e.message));
  server.listen(port, () => log('Pages: http://' + require('os').hostname() + '.local' +
    (port === 80 ? '' : ':' + port) + '/'));
  return server;
}

// Starts ~/video-scheduler/sync with its output appended to the log, as the
// hourly timer does. Returns false while a sync it started is still running.
// (The sync's own lock also keeps it from overlapping the timer's.)
function syncStarter(options) {
  const { spawn } = require('child_process');
  let running = false;
  return () => {
    if (running) return false;
    const out = fs.openSync(options.videoRoot + '/scheduler.log', 'a');
    let child;
    try {
      child = spawn(options.videoRoot + '/sync', [], { stdio: ['ignore', out, out] });
    } finally {
      fs.closeSync(out);
    }
    running = true;
    child.on('error', (e) => {
      running = false;
      options.log("ERROR: Couldn't start sync: " + e.message);
    });
    child.on('exit', () => { running = false; });
    return true;
  };
}

// The visitor's page, at /: for someone who scanned the code on the TV and wants
// to put a few of their own pictures on it. Their name becomes a tag on
// everything they add, and that tag then plays until someone changes it.
const PAGE = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>tvBox</title>
<style>
  :root { color-scheme: dark; --bg: #121212; --card: #1e1e1e; --text: #f2f2f2; --dim: #a0a0a0; --accent: #ff8a1f; }
  * { box-sizing: border-box; }
  body { margin: 0; font: 18px/1.4 system-ui, -apple-system, sans-serif; background: var(--bg); color: var(--text); }
  main { max-width: 480px; margin: 0 auto; padding: 24px 16px 40px; }
  h1 { font-size: 26px; margin: 0 0 6px; }
  .lead { color: var(--dim); margin: 0 0 20px; }
  .card { background: var(--card); border-radius: 14px; padding: 16px; }
  label { display: block; font-size: 15px; color: var(--dim); margin: 14px 0 6px; }
  label:first-child { margin-top: 0; }
  input[type=text], input[type=password] { font: inherit; color: var(--text); background: #2c2c2c; border: 1px solid #3a3a3a; border-radius: 10px; padding: 14px; width: 100%; }
  .hint { font-size: 14px; color: var(--dim); margin-top: 6px; }
  .pick { display: block; position: relative; text-align: center; background: #2c2c2c; border: 1px dashed #5a5a5a; border-radius: 10px; padding: 16px; cursor: pointer; }
  .pick input { position: absolute; inset: 0; opacity: 0; width: 100%; cursor: pointer; }
  #chosen { font-size: 15px; color: var(--dim); margin-top: 6px; }
  button { font: inherit; font-weight: 600; width: 100%; margin-top: 20px; padding: 16px; border-radius: 12px; border: none; background: var(--accent); color: #1a1a1a; cursor: pointer; }
  button:disabled { opacity: .45; cursor: default; }
  #message { min-height: 1.4em; margin-top: 14px; color: var(--accent); font-weight: 600; }
  #message.error { color: #ff6b6b; }
  #progress { font-size: 14px; color: var(--dim); margin-top: 8px; }
  #back { background: #2c2c2c; color: var(--text); border: 1px solid #3a3a3a; }
  #backsaid { min-height: 1.4em; margin-top: 10px; text-align: center; color: var(--accent); font-weight: 600; }
  #backsaid.error { color: #ff6b6b; }
  #ask { display: block; margin-top: 10px; padding: 14px; text-align: center; color: var(--accent); }
  #ask[hidden] { display: none; }
  #thumbs { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-top: 10px; }
  #thumbs:empty { display: none; }
  .thumb { position: relative; aspect-ratio: 1; background: #000; border-radius: 8px; overflow: hidden; }
  .thumb img, .thumb video { width: 100%; height: 100%; object-fit: contain; display: block; }
  .thumb .shape { position: absolute; left: 4px; bottom: 4px; padding: 1px 6px; font-size: 12px; border-radius: 4px; color: #fff; background: rgba(0, 0, 0, 0.7); }
  .thumb .shape:empty { display: none; }
  .thumb.off .shape { background: #b3261e; }
  #fit { margin-top: 12px; padding: 10px 12px; border-radius: 10px; background: #3a2a10; color: #ffd28a; font-size: 15px; }
  #fit:empty { display: none; }
</style>
</head>
<body>
<main>
  <h1>Put your pictures on the TV</h1>
  <p class="lead">Add your photos or videos and they'll play on the TV.</p>
  <div class="card">
    <label for="name">Your name</label>
    <input id="name" type="text" autocomplete="given-name" maxlength="60" placeholder="First name">
    <div class="hint">Your pictures are kept together under your name. Next time, use the same name and your new pictures replace these.</div>
    <label>Photos and videos</label>
    <label class="pick">Choose photos or videos<input id="files" type="file" accept="image/*,video/*" multiple></label>
    <div id="chosen"></div>
    <div id="thumbs"></div>
    <div id="fit" role="status" aria-live="polite"></div>
    <button id="send">Put them on the TV</button>
    <div id="message"></div>
    <div id="progress"></div>
  </div>
  <button id="back">Back to the schedule</button>
  <div id="backsaid" role="status" aria-live="polite"></div>
  <a id="ask" href="/chat" hidden>Ask the box</a>
</main>
<script>
  const $ = (id) => document.getElementById(id);
  try { localStorage.removeItem('tvbox-upload-pin'); } catch (e) { /* no longer needed */ }
  try { $('name').value = localStorage.getItem('tvbox-visitor-name') || ''; } catch (e) { /* type it */ }

  // The way to the owner's chat, only once it is set up: before that, it would
  // ask a visitor to set it up.
  async function showAsk(link, get) {
    try { link.hidden = (await (await get('/api/chat')).json()).ready !== true; } catch (e) { /* it stays hidden */ }
  }
  showAsk($('ask'), (at) => fetch(at));

  function say(text, error) {
    $('message').textContent = text;
    $('message').className = error ? 'error' : '';
  }

  // The way the TV faces now, read when the page opens and when files are picked.
  let tvWay = 'portrait';
  async function readTvWay() {
    try { tvWay = (await (await fetch('/api/screen')).json()).orientation || tvWay; } catch (e) { /* keep the last */ }
  }
  readTvWay();

  // Each picked file as a thumbnail labeled with its shape, measured as the
  // box does once the phone has loaded it; then the warning if none fit.
  let shapes = [];
  let picked = 0;
  const LABELS = { portrait: 'Portrait', landscape: 'Landscape', square: 'Square' };
  function showFit() {
    $('fit').textContent = fitNote(shapes, tvWay);
    for (const box of $('thumbs').children) {
      const shape = box.dataset.shape;
      box.classList.toggle('off', Boolean(shape) && shape !== 'square' && shape !== tvWay);
    }
  }
  $('files').onchange = async () => {
    const files = Array.from($('files').files);
    const n = files.length;
    $('chosen').textContent = n ? (n === 1 ? '1 file chosen' : n + ' files chosen') : '';
    $('thumbs').textContent = '';
    $('fit').textContent = '';
    const batch = ++picked;
    shapes = files.map(() => null);
    await readTvWay();
    files.forEach((file, i) => {
      const box = document.createElement('div');
      box.className = 'thumb';
      const label = document.createElement('span');
      label.className = 'shape';
      const isVideo = String(file.type).startsWith('video/') || /[.](mp4|mov|m4v)$/i.test(file.name);
      const media = document.createElement(isVideo ? 'video' : 'img');
      const done = (w, h) => {
        if (batch !== picked) return;
        const shape = shapeOf(w, h);
        shapes[i] = shape;
        box.dataset.shape = shape || '';
        label.textContent = shape ? LABELS[shape] : '';
        showFit();
      };
      if (isVideo) {
        media.muted = true;
        media.playsInline = true;
        media.preload = 'metadata';
        media.onloadedmetadata = () => done(media.videoWidth, media.videoHeight);
      } else {
        media.onload = () => done(media.naturalWidth, media.naturalHeight);
      }
      media.onerror = () => done(0, 0);
      media.src = URL.createObjectURL(file);
      box.appendChild(media);
      box.appendChild(label);
      $('thumbs').appendChild(box);
    });
  };

  async function postJson(path, body) {
    try {
      const r = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const d = await r.json();
      return { ok: r.ok, message: d.message, error: d.error, tag: d.tag };
    } catch (e) { return { ok: false, error: "Couldn't reach the box." }; }
  }

  const api = {
    check: (files, name) => postJson('/api/uploads/check',
      { name, files: files.map((f) => ({ name: f.name, bytes: f.size })) }),
    upload(file, tag, onProgress) {
      return new Promise((resolve) => {
        const x = new XMLHttpRequest();
        x.open('POST', '/api/uploads?name=' + encodeURIComponent(file.name) + '&tag=' + encodeURIComponent(tag));
        x.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(Math.round((e.loaded * 100) / e.total)); };
        x.onload = () => {
          let d = {};
          try { d = JSON.parse(x.responseText); } catch (e) { /* no answer */ }
          resolve({ ok: x.status === 200, message: d.message, saved: d.saved, error: d.error || 'The box refused it.' });
        };
        x.onerror = () => resolve({ ok: false, error: 'The upload stopped. Keep this page open while it sends, then try again.' });
        x.send(file);
      });
    },
    // Keeps just these under the tag (earlier visits' pictures go), then plays it until cleared.
    play: (tag, keep) => postJson('/api/visitor/play', { tag, keep }),
    schedule: () => postJson('/api/schedule', {}),
  };

  const rows = {};
  const ui = {
    say,
    remember(name) {
      try { localStorage.setItem('tvbox-visitor-name', name); } catch (e) { /* not kept */ }
    },
    progress(name, text) {
      if (!rows[name]) {
        rows[name] = document.createElement('div');
        $('progress').appendChild(rows[name]);
      }
      rows[name].textContent = name + ': ' + text;
    },
  };

  // Off while pictures are sent: the visit's last step would undo it.
  $('back').onclick = async () => {
    $('back').disabled = true;
    say('');
    $('backsaid').textContent = '';
    await goBack(api, (text, error) => {
      $('backsaid').textContent = text;
      $('backsaid').className = error ? 'error' : '';
    });
    $('back').disabled = $('send').disabled;
  };

  $('send').onclick = async () => {
    $('send').disabled = true;
    $('back').disabled = true;
    $('backsaid').textContent = '';
    $('progress').textContent = '';
    for (const k of Object.keys(rows)) delete rows[k];
    const form = { name: $('name').value, files: Array.from($('files').files), note: fitNote(shapes, tvWay) };
    const done = await sendVisit(form, api, ui);
    if (done) {
      $('files').value = '';
      $('chosen').textContent = '';
      $('thumbs').textContent = '';
      $('fit').textContent = '';
      shapes = [];
    }
    $('send').disabled = false;
    $('back').disabled = false;
  };
</script>
<script>
  // Put them on the TV: a name and files are needed; the box checks the
  // name and the whole batch, each file is sent with the visitor's tag, and
  // only when all were added does the box keep just these under the tag
  // (deleting an earlier visit's) and play it, until changed. Stops at the
  // first refusal. No page code here, so it can be tried on its own.
  // A picture's shape by the box's rule: wider than tall is landscape,
  // exactly as wide as tall is square; null when it couldn't be measured.
  function shapeOf(width, height) {
    if (!(width > 0) || !(height > 0)) return null;
    return width === height ? 'square' : width > height ? 'landscape' : 'portrait';
  }

  // The warning when every measured picture is the other shape from the TV's
  // way (orientation); '' when any fits, is square, or none are measured.
  function fitNote(shapes, orientation) {
    const known = shapes.filter(Boolean);
    const other = orientation === 'portrait' ? 'landscape' : 'portrait';
    if (!known.length || !known.every((s) => s === other)) return '';
    return 'The TV is ' + orientation + ', so ' + other + " pictures won't show until it's turned.";
  }

  // Back to the schedule: ends what was picked, by anyone. Deletes nothing.
  async function goBack(api, say) {
    const r = await api.schedule();
    say(r.ok ? 'The TV is back to its schedule.' : r.error, !r.ok);
  }

  async function sendVisit(form, api, ui) {
    const name = String(form.name || '').trim();
    const files = form.files || [];
    if (!name) { ui.say('Type your name first.', true); return false; }
    if (!files.length) { ui.say('Choose some photos or videos first.', true); return false; }
    const checked = await api.check(files, name);
    if (!checked.ok) {
      ui.say(checked.error, true);
      return false;
    }
    ui.remember(name);
    const saved = [];
    for (const file of files) {
      ui.progress(file.name, 'Sending…');
      const r = await api.upload(file, checked.tag, (percent) => ui.progress(file.name, 'Sending… ' + percent + '%'));
      ui.progress(file.name, r.ok ? 'Added.' : r.error);
      if (!r.ok) {
        ui.say(r.error, true);
        return false;
      }
      saved.push(r.saved);
    }
    const shown = await api.play(checked.tag, saved);
    if (!shown.ok) { ui.say(shown.error, true); return false; }
    const way = form.note ? /^The TV is ([a-z]+)/.exec(form.note)[1] : null;
    ui.say(way ? "Done! They're on the box, but the TV is " + way + ", so they won't show until it's turned."
      : 'Done! Your pictures are on the TV now.');
    return true;
  }
</script>
</body>
</html>
`;

module.exports = { createWebsite, startWebsite, refusedOrigin, chatAdapters };
