// The scheduler's logic: the items on the box, the box's
// filters and their schedules, overrides, and the queue in mpv.
// Used by player.js and website.js on the box, and by the tests with fakes.
'use strict';

// `io`: { config, videoRoot, readText(path) -> text or null,
//          writeText(path, text), removeFile(path),
//          listFolder(path) -> [names] or null, log(message),
//          mediaSize(path) -> { width, height } or null (only to play),
//          fileSize(path) -> bytes or null (optional) }
// mpv's extra options for a photo of `size` ({ width, height } as shown,
// with `mirrored` when the photo is stored mirrored; or null): '' when it
// needs none. Two things mpv doesn't get right by itself:
// - A photo stored mirrored (EXIF orientation 2, 4, 5 or 7): mpv takes only
//   the turn from it and drops the mirror, so such a photo comes out
//   mirrored or upside down. Measured on the box (mpv 0.40, ffmpeg 7.1),
//   for all four, flipping it top to bottom first and then letting mpv turn
//   it gives exactly the picture the EXIF orientation means.
//   scheduler/tests/onbox/photo_orientations.sh checks all 8 orientations.
// - A photo more than 4096 pixels on a side: the Pi's graphics can't hold a
//   bigger picture (mpv shows a blank blue screen and logs "texture could
//   not be created"), and phones take photos up to 8064 wide. It is shrunk
//   to fit 4096 square, its shape and turn kept; the TV is far smaller
//   anyway. scheduler/tests/onbox/big_photo.sh checks this on a Pi.
// Both go in one ffmpeg filter graph, length-quoted (%N%) so its comma isn't
// taken as the end of the option.
const MAX_PHOTO_SIDE = 4096;
function photoFilters(size) {
  if (!size) return '';
  const steps = [];
  if (size.mirrored) steps.push('vflip');
  if (Math.max(size.width, size.height) > MAX_PHOTO_SIDE) {
    steps.push('scale=' + MAX_PHOTO_SIDE + ':' + MAX_PHOTO_SIDE + ':force_original_aspect_ratio=decrease');
  }
  if (!steps.length) return '';
  const graph = 'lavfi=[' + steps.join(',') + ']';
  return ',vf=%' + Buffer.byteLength(graph) + '%' + graph;
}

function createScheduler(io) {
  const CONFIG = io.config;
  const { readText, removeFile, listFolder, log } = io;
  const videoRoot = io.videoRoot;

  // Written by the website to override the schedule; checked every second.
  const OVERRIDE_PATH = videoRoot + '/override.json';
  // One line saying what's on screen and why; the website shows it.
  const STATUS_PATH = videoRoot + '/status';
  // A filter here is what people read as a playlist: photos, videos and websites,
  // and when they play. Playlist in this code is the queue of what plays now, and mpv's own.
  // The box's custom filters, in order, with their schedules (edited on the website).
  const FILTERS_PATH = videoRoot + '/filters.json';
  // The uploads whose orientation is set, by path: { "photos/00002-wide.jpg": "portrait" }.
  const ORIENTATION_PATH = videoRoot + '/orientation.json';
  // The box's tags on uploads, from before a filter held its own items (withoutTags).
  const TAGS_PATH = videoRoot + '/tags.json';
  // The GitHub filters, copied by sync from the repo's playlists/filters.json.
  const GITHUB_FILTERS_PATH = videoRoot + '/github-filters.json';
  // The GitHub filters turned off on this box, set on the website: { "off": ["Christmas"] }.
  // They don't play on their schedule here, but can still be picked by hand.
  const GITHUB_OFF_PATH = videoRoot + '/github-filters-off.json';
  // Which way the TV faces, set on the website: { "orientation": "landscape" }.
  const SCREEN_PATH = videoRoot + '/screen.json';
  const ORIENTATIONS = ['portrait', 'landscape'];
  // Whether the TV shows the address code, set on the website: { "show": false }.
  const ADDRESS_CODE_PATH = videoRoot + '/address-code.json';
  // Which ways the picture is turned over (180 degrees more), set on the
  // website for a box whose picture comes out upside down: { "portrait": true }.
  const FLIP_PATH = videoRoot + '/flip.json';
  // Whether the box follows a tilt switch on the TV, and the way the TV faces
  // while it's closed, set on the website: { "on": true, "closed": "portrait" }.
  const TILT_PATH = videoRoot + '/tilt.json';
  // Whether the TV's power follows the device plugged into roboPower, and
  // the reading above which it is on (saved by the website).
  const POWER_PATH = videoRoot + '/power.json';
  const MOST_POWER = 4095; // the highest reading: all of the Photon's 12-bit ADC
  // The time and weather strip, set on the website: { "show": true, "place":
  // { "name", "region", "country", "latitude", "longitude" } }. Kept only on the box.
  const OVERLAY_PATH = videoRoot + '/overlay.json';

  // Videos queued ahead of time, so one follows the next without a gap.
  const QUEUE_AHEAD = 3;
  const MAX_WEBSITES = 10; // websites in one filter

  // The uploads from the website live here.
  const PHOTOS = 'photos';
  const PAGES = 'pages'; // the pages the box hosts: a video on one isn't an item

  const once = {}; // messages logged once, by key (cleared when they stop applying)
  function logOnce(key, message) {
    if (once[key] === message) return;
    once[key] = message;
    log(message);
  }
  function forget(key) { delete once[key]; }

  // ---------- Items ----------

  // A folder's name in a filter: 1 to 30 lowercase letters, digits and dashes,
  // not starting or ending with a dash.
  function isFolderName(value) {
    return typeof value === 'string' && /^[a-z0-9](?:[a-z0-9-]{0,28}[a-z0-9])?$/.test(value);
  }

  // 'halloween/kid' -> 'halloween-kid', 'Easter Eggs' -> 'easter-eggs'.
  function folderName(rel) {
    return rel.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
  }

  // A JSON file's object: { value }, {} when there is no file, or { bad: why }
  // when it can't be read, so that nobody saves over it.
  function readJson(path) {
    let text;
    try { text = readText(path); } catch (e) { return { bad: e.message }; }
    if (text === null) {
      const at = path.lastIndexOf('/');
      return (listFolder(path.slice(0, at)) || []).includes(path.slice(at + 1)) ? { bad: "it can't be opened" } : {};
    }
    try {
      const value = JSON.parse(text);
      return value && typeof value === 'object' && !Array.isArray(value) ? { value } : { bad: 'not an object' };
    } catch (e) {
      return { bad: e.message };
    }
  }

  // The orientations set for uploads: { value: { path: 'portrait' | 'landscape' }, bad }.
  // From the shape tags while a box still has those.
  function readOrientations() {
    const { value, bad } = readJson(ORIENTATION_PATH);
    if (bad) logOnce('orientation', 'ERROR: Ignoring ' + ORIENTATION_PATH + ': ' + bad + '.');
    else forget('orientation');
    const out = Object.fromEntries(Object.entries(value || {}).filter(([path, o]) => path.startsWith(PHOTOS + '/') && ORIENTATIONS.includes(o)));
    if (!readCustom().done) {
      for (const [path, tags] of Object.entries(readTags().value)) {
        const said = ORIENTATIONS.filter((o) => tags.includes(o));
        if (said.length === 1 && out[path] === undefined) out[path] = said[0];
      }
    }
    return { value: out, bad };
  }

  // Every item on the box: { path (relative), file (absolute), name, folder,
  // number, kind, orientation }. Videos in each top folder (other than photos)
  // and its subfolders, folders in name order and files in name order within
  // them, then the uploads in upload order. `folder` is null for an upload,
  // and `number` for anything else (0 for one copied in by hand).
  function items() {
    const orientations = readOrientations().value;
    return allFiles().map((i) => Object.assign(i, { orientation: orientations[i.path] || null }));
  }
  function allFiles() {
    const out = [];
    const visible = (n) => !n.startsWith('.');
    const isFolder = (rel) => listFolder(videoRoot + '/' + rel) !== null;
    const add = (at, folder) => {
      const names = (listFolder(videoRoot + '/' + at) || [])
        .filter((n) => isVideoFile(n, folder === null)).sort(compareNames);
      for (const name of names) {
        const number = folder === null ? Number((/^(\d+)-/.exec(name) || [0, 0])[1]) : null;
        out.push({ path: at + '/' + name, file: videoRoot + '/' + at + '/' + name, name, folder, number, kind: isPhotoFile(name) ? 'photo' : 'video' });
      }
    };
    const folder = (rel) => {
      const name = folderName(rel);
      if (!isFolderName(name)) {
        logOnce('folder:' + rel, 'Leaving out ' + rel + ": a playlist can't use its name (at most 30 letters, digits and dashes).");
        return;
      }
      add(rel, name);
    };
    const tops = (listFolder(videoRoot) || []).filter(visible).sort(compareNames);
    for (const top of tops) {
      if (top === PHOTOS || top === PAGES || !isFolder(top)) continue;
      folder(top);
      const subs = (listFolder(videoRoot + '/' + top) || []).filter(visible).sort(compareNames);
      for (const sub of subs) if (isFolder(top + '/' + sub)) folder(top + '/' + sub);
    }
    add(PHOTOS, null);
    return out;
  }

  // ---------- From tags to what a filter holds ----------
  // Until 2026-12 an upload had tags, a video had its folder's, and a filter
  // said which it plays ("anyOf", but none of "except"). GitHub's filters.json
  // still says so, of folders. A box's own filters are turned here whenever
  // they are read, so what plays doesn't depend on whether the result could be
  // saved (see changeOver in website.js).

  const UPLOAD_TAG = 'upload'; // every upload had it
  const isTagList = (v) => v === undefined || (Array.isArray(v) && v.every(isFolderName));
  const hasSites = (f) => f.website !== undefined || (Array.isArray(f.websites) && f.websites.length > 0);
  const HOLDS = ['items', 'folders', 'leave_out', 'uploads_after'];
  // Whether a filter from then has its tags right: one that hasn't is left as
  // it is, to be skipped as it was.
  const goodTags = (f) => isTagList(f.anyOf) && isTagList(f.except) &&
    ((f.anyOf || []).length > 0 || (hasSites(f) && !(f.except || []).length));
  const isTagged = (f) => !!f && typeof f === 'object' && !Array.isArray(f) && (f.anyOf !== undefined || f.except !== undefined);

  // The box's tags on uploads: { value: { path: [tags] }, bad, there }.
  function readTags() {
    const { value, bad } = readJson(TAGS_PATH);
    if (bad) return { value: {}, bad, there: true };
    if (!value) return { value: {}, there: false };
    if (!value.tags || typeof value.tags !== 'object' || Array.isArray(value.tags)) return { value: {}, bad: 'no "tags"', there: true };
    const out = {};
    for (const [path, list] of Object.entries(value.tags)) {
      if (path.startsWith(PHOTOS + '/') && Array.isArray(list)) out[path] = list.filter((t) => isFolderName(t) && t !== UPLOAD_TAG);
    }
    return { value: out, there: true };
  }

  // One filter with tags as one that holds what they picked. `files` are the
  // items on the box, `tags` those of its uploads, and `folderTags` the tags
  // GitHub names, which are folders, here already or not.
  function untagged(f, files = [], tags = {}, folderTags = new Set()) {
    if (!isTagged(f) || !goodTags(f)) return f;
    const { anyOf = [], except = [], ...out } = f;
    const own = new Set(files.filter((i) => i.folder === null).flatMap((i) => tags[i.path] || []));
    const folders = new Set(files.map((i) => i.folder));
    out.folders = anyOf.filter((t) => !except.includes(t) && t !== UPLOAD_TAG && !ORIENTATIONS.includes(t) && t !== 'square' && (folders.has(t) || folderTags.has(t) || !own.has(t)));
    if (anyOf.includes(UPLOAD_TAG) && !except.includes(UPLOAD_TAG)) out.uploads_after = 0;
    out.items = [];
    out.leave_out = [];
    for (const i of files.filter((x) => x.folder === null)) {
      const has = [UPLOAD_TAG].concat(tags[i.path] || []);
      const plays = anyOf.some((t) => has.includes(t)) && !except.some((t) => has.includes(t));
      if (plays && out.uploads_after === undefined) out.items.push(i.path);
      if (!plays && out.uploads_after !== undefined) out.leave_out.push(i.path);
    }
    for (const k of ['folders', 'items', 'leave_out']) if (!out[k].length) delete out[k];
    return out;
  }

  // The box's own filters, from before, without tags: every filter holds what
  // it played, and each tag of an upload that no filter named is one of its own,
  // last, that plays only when picked.
  function withoutTags(custom, github, files, tags) {
    const oldMarker = (e) => !!e && typeof e === 'object' && typeof e.github === 'string' && ['anyOf', 'website', 'websites'].concat(HOLDS).every((k) => e[k] === undefined);
    const nothing = (e) => !!e && typeof e === 'object' && !Array.isArray(e) && !hasSites(e) && ['anyOf'].concat(HOLDS).every((k) => e[k] === undefined);
    const named = new Set();
    const name = (e) => { if (isTagged(e) && goodTags(e)) (e.anyOf || []).concat(e.except || []).forEach((t) => named.add(t)); };
    let list = custom.slice();
    // GitHub's as GitHub has them: one that plays an upload by its tag is the
    // box's own version now, in the same place.
    const theirs = github.filter((f) => f && typeof f.name === 'string');
    const folderTags = new Set(theirs.filter((f) => isTagged(f) && goodTags(f)).flatMap((f) => (f.anyOf || []).concat(f.except || [])));
    const now = (f) => untagged(f, files, tags, folderTags);
    // The box's version of one, unless a mistake in it leaves GitHub's playing.
    const edits = list.filter((e) => e && typeof e.github === 'string' && !oldMarker(e) && !nothing(e) && !filterError(now(e))).map((e) => e.github.toLowerCase());
    const placed = edits.concat(list.filter(oldMarker).map((e) => e.github.toLowerCase()));
    const taking = (f) => { const n = now(f); return (n.items || []).length > 0 || (n.leave_out || []).length > 0; };
    if (theirs.some((f) => !placed.includes(f.name.toLowerCase()) && taking(f))) {
      list = list.concat(theirs.filter((f) => !placed.includes(f.name.toLowerCase())).map((f) => ({ github: f.name })));
    }
    theirs.filter((f) => !edits.includes(f.name.toLowerCase())).forEach(name);
    list = list.map((e) => {
      if (oldMarker(e)) {
        const f = theirs.find((x) => x.name.toLowerCase() === e.github.toLowerCase());
        return f && taking(f) ? Object.assign({}, now(f), { github: f.name }) : { github: e.github };
      }
      name(e);
      // With nothing to play at all it was skipped, and still is.
      return nothing(e) ? Object.assign({}, e, { anyOf: [] }) : now(e);
    });
    const taken = new Set(list.concat(theirs).map((f) => f && String(f.name || f.github).toLowerCase()));
    const uploads = files.filter((i) => i.folder === null);
    const left = new Set(uploads.flatMap((i) => tags[i.path] || []).filter((t) => !named.has(t) && !ORIENTATIONS.includes(t) && t !== 'square'));
    for (const tag of Array.from(left).sort(compareNames)) {
      const called = freeName(tag, 'photos', (n) => taken.has(n.toLowerCase()));
      taken.add(called.toLowerCase());
      list.push({ name: called, items: uploads.filter((i) => (tags[i.path] || []).includes(tag)).map((i) => i.path), schedule: [] });
    }
    return list;
  }

  // `wanted` as a filter's name nobody has: cut to fit, with `word`, then
  // `word` and a number, when it is taken or not allowed.
  function freeName(wanted, word, isTaken) {
    for (let n = 0; ; n++) {
      const end = n === 0 ? '' : ' ' + word + (n === 1 ? '' : ' ' + n);
      const tried = wanted.slice(0, 30 - end.length).trim() + end;
      if (isFilterName(tried) && !isTaken(tried)) return tried;
    }
  }

  // The box's own filters, without tags: { list, bad: why the file can't be
  // read, done: whether the box has changed over, pending: whether there is
  // something to change }.
  function readCustom() {
    const { value, bad } = readJson(FILTERS_PATH);
    if (bad || (value && !Array.isArray(value.filters))) return { list: [], bad: bad || 'not a list of playlists', done: false, pending: false };
    const list = value ? value.filters : [];
    const there = readText(TAGS_PATH) !== null;
    const done = !!value && value.without_tags === true;
    if (done || (!there && !list.some(isTagged))) return { list: list.map((f) => untagged(f)), done, pending: false };
    return { list: withoutTags(list, readGithub(), allFiles(), readTags().value), done: false, pending: true };
  }
  // GitHub's filters as written, their tags read as folders.
  function readGithub() {
    const { value } = readJson(GITHUB_FILTERS_PATH);
    return value && Array.isArray(value.filters) ? value.filters : [];
  }

  // ---------- Filters ----------

  const FILTER_NAME = /^[A-Za-z0-9' -]{1,30}$/;

  function isFilterName(value) {
    return typeof value === 'string' && FILTER_NAME.test(value) && value.trim() === value &&
      !['black', 'off'].includes(value.toLowerCase());
  }

  // Whether a filter can hold it: a path of a file in a folder of the video folder.
  function isItemName(p) {
    return typeof p === 'string' && p.length <= 400 && p.includes('/') && p.split('/').every((part) => part && !part.startsWith('.'));
  }

  // What is wrong with one filter (raw, as in filters.json), or null.
  function filterError(f) {
    if (!f || typeof f !== 'object') return 'it is not a playlist';
    if (typeof f.name !== 'string' || !FILTER_NAME.test(f.name.trim()) || f.name.trim() !== f.name) {
      return "a name is 1 to 30 letters, digits, spaces, - or '";
    }
    if (['black', 'off'].includes(f.name.toLowerCase())) return f.name + ' is kept for the Black button';
    if (f.website !== undefined && f.websites !== undefined) return 'a playlist has "websites" or "website", not both';
    const sites = rawWebsites(f);
    if (!Array.isArray(sites)) return 'its websites should be a list of { url, refreshMinutes }';
    if (sites.length > MAX_WEBSITES) return 'a playlist has at most ' + MAX_WEBSITES + ' websites';
    const seenUrls = new Set();
    for (const site of sites) {
      const error = websiteError(site);
      if (error) return error;
      if (seenUrls.has(site.url)) return 'it has the website ' + site.url.slice(0, 100) + ' twice';
      seenUrls.add(site.url);
    }
    if (isTagged(f)) {
      return f.except === undefined && Array.isArray(f.anyOf) && !f.anyOf.length ? 'it has nothing to play'
        : 'it names tags, and playlists hold photos and videos themselves now';
    }
    if (f.guest !== undefined && !(f.guest && typeof f.guest.id === 'string' && Array.isArray(f.guest.sent))) return 'bad "guest"';
    for (const [k, what] of [['items', 'photos and videos'], ['leave_out', 'photos and videos to leave out']]) {
      if (f[k] !== undefined && !Array.isArray(f[k])) return 'its ' + what + ' should be a list';
      const bad = (f[k] || []).find((p) => !isItemName(p));
      if (bad !== undefined) return 'not a photo or video on the box: ' + String(JSON.stringify(bad)).slice(0, 100);
    }
    if (f.folders !== undefined && !Array.isArray(f.folders)) return 'its folders should be a list';
    const folder = (f.folders || []).find((x) => !isFolderName(x));
    if (folder !== undefined) return 'not a folder: ' + String(JSON.stringify(folder)).slice(0, 100);
    if (f.uploads_after !== undefined && !(Number.isInteger(f.uploads_after) && f.uploads_after >= 0)) return '"uploads_after" should be a number';
    if (f.schedule !== undefined && !Array.isArray(f.schedule)) return 'its schedule should be a list';
    // No entries is fine: the filter plays only when picked by hand.
    for (const [i, e] of (f.schedule || []).entries()) {
      const error = entryError(e);
      if (error) return 'schedule entry ' + (i + 1) + ': ' + error;
    }
    return null;
  }

  // A filter's websites: the list, or the old single website as a list of one.
  function rawWebsites(f) {
    return f.websites !== undefined ? f.websites : f.website !== undefined ? [f.website] : [];
  }
  function websitesOf(f) {
    return rawWebsites(f).map((site) => Object.assign({ url: site.url, refreshMinutes: site.refreshMinutes || 1 },
      site.showSeconds ? { showSeconds: site.showSeconds } : {}, site.hideAddressCode ? { hideAddressCode: true } : {},
      site.wholeVideo ? { wholeVideo: true } : {}));
  }

  // What is wrong with a website filter's page, { url, refreshMinutes,
  // showSeconds, hideAddressCode, wholeVideo } (refreshed every minute when
  // left out; up as long as a photo when left out; the box's address code taken
  // down while it shows when true; up until its video has played when true), or null.
  function websiteError(site) {
    if (!site || typeof site !== 'object' || Array.isArray(site)) return 'its website should be { url, refreshMinutes }';
    if (typeof site.url !== 'string' || !site.url) return 'it has no website address';
    if (!/^https?:\/\/[^\s]+$/i.test(site.url)) {
      return 'a website address starts with http:// or https://, not ' + JSON.stringify(site.url.slice(0, 100));
    }
    if (site.url.length > 2000) return 'a website address is at most 2000 characters';
    const r = site.refreshMinutes;
    if (r !== undefined && !(Number.isInteger(r) && r >= 1 && r <= 1440)) return 'a refresh is a whole number of minutes from 1 to 1440';
    const s = site.showSeconds;
    if (s !== undefined && !(Number.isInteger(s) && s >= 10 && s <= 3600)) return 'a website\'s "showSeconds" is a whole number of seconds from 10 to 3600';
    if (site.hideAddressCode !== undefined && site.hideAddressCode !== true) return 'a website\'s "hideAddressCode" is true or left out';
    if (site.wholeVideo !== undefined && site.wholeVideo !== true) return 'a website\'s "wholeVideo" is true or left out';
    return null;
  }

  function entryError(e) {
    if (!e || typeof e !== 'object') return 'not an entry';
    const hasFrom = e.from !== undefined && e.from !== '';
    const hasTo = e.to !== undefined && e.to !== '';
    if (hasFrom !== hasTo) return 'it needs both a first and a last day, or neither';
    if (hasFrom && !parseDay(e.from, false)) return 'bad first day ' + JSON.stringify(e.from);
    if (hasTo && !parseDay(e.to, false)) return 'bad last day ' + JSON.stringify(e.to);
    if (e.weekdays !== undefined && e.weekdays.length !== 0 && parseWeekdays(e.weekdays) === null) return 'bad weekdays';
    if (e.also !== undefined) {
      if (!Array.isArray(e.also)) return 'extra days should be a list';
      const bad = e.also.find((d) => !parseDay(d, true));
      if (bad !== undefined) return 'bad extra day ' + JSON.stringify(bad);
    }
    if (!hasFrom && !(e.also || []).length) return 'it has no days';
    if (e.times !== undefined) {
      if (!Array.isArray(e.times)) return 'times should be a list';
      for (const w of e.times) {
        if (!w || !isTime(w.start) || !isTime(w.stop)) return 'bad time ' + JSON.stringify(w);
        if (w.start === w.stop) return 'a time needs a stop different from its start';
      }
    }
    return null;
  }

  // Checks a list of raw filters. { filters: the usable ones, compiled, in
  // order; errors: [{ index, name, error }] }. Names must differ, ignoring case.
  function checkFilters(list) {
    const out = { filters: [], errors: [] };
    const seen = new Set();
    (Array.isArray(list) ? list : []).forEach((f, index) => {
      let error = filterError(f);
      if (!error && seen.has(f.name.toLowerCase())) error = 'two playlists are called ' + f.name;
      if (error) {
        out.errors.push({ index, name: f && typeof f.name === 'string' && f.name.trim() ? f.name : null, error });
        return;
      }
      seen.add(f.name.toLowerCase());
      out.filters.push(compileFilter(f));
    });
    return out;
  }

  function compileFilter(f) {
    return {
      name: f.name,
      items: new Set(f.items || []),
      folders: (f.folders || []).slice(),
      uploadsAfter: f.uploads_after === undefined ? null : f.uploads_after,
      leaveOut: new Set(f.leave_out || []),
      guest: f.guest || null,
      websites: websitesOf(f),
      entries: (f.schedule || []).map((e) => ({
        fromDay: e.from ? parseDay(e.from, false) : null,
        toDay: e.to ? parseDay(e.to, false) : null,
        // Whether the range runs across the new year, from the months as
        // written, so a day that moves with the year (11-4thu) can't flip it.
        wraps: !!e.from && Number(e.from.slice(0, 2)) > Number(e.to.slice(0, 2)),
        weekdays: e.weekdays && e.weekdays.length ? parseWeekdays(e.weekdays) : null,
        alsoDays: (e.also || []).map((d) => parseDay(d, true)),
        times: e.times && e.times.length
          ? e.times.map((w) => ({ start: toMinutes(w.start), stop: toMinutes(w.stop) }))
          : [{ start: 0, stop: 24 * 60 }],
      })),
    };
  }

  // The box's filters, in one order: filters.json (edited on the website)
  // holds the box's own filters and GitHub filters, each GitHub one either a
  // marker ({ github: name }: GitHub's filter of that name, from
  // github-filters.json, which sync copies from the repo) or the box's edit
  // of it (in full, with `github`: kept as saved whatever GitHub does).
  // GitHub filters not in filters.json come after it, in GitHub's order. A
  // marker whose GitHub filter is gone is skipped. A box's own filter with a
  // GitHub filter's name is left out. Reread when either file changes;
  // what's wrong is logged once per version of them.
  let filtersCache = { key: undefined, filters: [], clean: true };
  const isMarker = (e) => !!e && typeof e === 'object' && typeof e.github === 'string' && Object.keys(e).length === 1;
  const isGithubEdit = (e) => !!e && typeof e === 'object' && typeof e.github === 'string' && !isMarker(e);
  function readFilters() {
    const customText = readText(FILTERS_PATH);
    const githubText = readText(GITHUB_FILTERS_PATH);
    const off = readGithubOff();
    // While tags are still being read, the uploads and theirs count too.
    const { pending } = customText === null && readText(TAGS_PATH) === null ? { pending: false } : readCustom();
    const key = JSON.stringify([customText, githubText, off, pending && [readText(TAGS_PATH), allFiles().map((i) => i.path)]]);
    if (key === filtersCache.key) return filtersCache.filters;
    let clean = true;
    const ignore = (path) => {
      log('ERROR: Ignoring ' + path + ': not a list of playlists.');
      clean = false;
    };
    const custom = readCustom();
    if (custom.bad) ignore(FILTERS_PATH);
    const theirs = readJson(GITHUB_FILTERS_PATH);
    if (theirs.bad || (theirs.value && !Array.isArray(theirs.value.filters))) ignore(GITHUB_FILTERS_PATH);
    const checkedGithub = checkFilters(githubFull());
    for (const e of checkedGithub.errors) {
      log('ERROR: Ignoring GitHub playlist ' + (e.index + 1) + (e.name ? ' (' + e.name + ')' : '') + ': ' + e.error + '.');
      clean = false;
    }
    const github = checkedGithub.filters.map((f) => Object.assign(f, { source: 'github', edited: false, off: off.includes(f.name) }));
    const githubByName = new Map(github.map((f) => [f.name.toLowerCase(), f]));
    const filters = [];
    const seen = new Set();
    custom.list.forEach((e, i) => {
      const skip = (name, error) => {
        log('ERROR: Ignoring playlist ' + (i + 1) + (name ? ' (' + name + ')' : '') + ': ' + error + '.');
        clean = false;
      };
      if (isMarker(e)) {
        const f = githubByName.get(e.github.toLowerCase());
        if (f && !seen.has(f.name.toLowerCase())) { seen.add(f.name.toLowerCase()); filters.push(f); }
        return;
      }
      let error = filterError(e);
      const name = e && typeof e.name === 'string' && e.name.trim() ? e.name : null;
      if (!error && seen.has(e.name.toLowerCase())) error = 'two playlists are called ' + e.name;
      if (!error && isGithubEdit(e) && e.github.toLowerCase() !== e.name.toLowerCase()) error = 'a GitHub playlist keeps its name, ' + e.github;
      if (!error && !isGithubEdit(e) && githubByName.has(e.name.toLowerCase())) error = 'GitHub has a playlist called ' + githubByName.get(e.name.toLowerCase()).name;
      if (!error && !isGithubEdit(e) && e.off !== undefined && typeof e.off !== 'boolean') error = '"off" is true or false';
      if (error) return skip(name, error);
      seen.add(e.name.toLowerCase());
      const f = compileFilter(e);
      if (isGithubEdit(e)) Object.assign(f, { source: 'github', edited: true, off: off.includes(f.name) });
      else Object.assign(f, { source: 'custom', off: e.off === true });
      filters.push(f);
    });
    for (const f of github) if (!seen.has(f.name.toLowerCase())) filters.push(f);
    if (customText === null && githubText === null && !filters.length) {
      log('No playlists on this box yet, so nothing is scheduled. Get the videos from GitHub, or add a playlist.');
    }
    filtersCache = { key, filters, clean };
    return filters;
  }

  // The box's filters as saved, for the website, in the same order as
  // readFilters: each a filter as written, GitHub ones with `github` (their
  // GitHub name) and `edited`; markers are filled in with GitHub's filter.
  function listFilters() {
    const { custom, github } = readRawFilters();
    const githubByName = new Map(github.filter((f) => f && typeof f.name === 'string').map((f) => [f.name.toLowerCase(), f]));
    const out = [];
    const placed = new Set();
    for (const e of custom) {
      if (isMarker(e)) {
        const f = githubByName.get(e.github.toLowerCase());
        if (!f || placed.has(f.name.toLowerCase())) continue;
        placed.add(f.name.toLowerCase());
        out.push(Object.assign({}, f, { github: f.name, edited: false }));
      } else if (isGithubEdit(e)) {
        placed.add(e.github.toLowerCase());
        out.push(Object.assign({}, e, { edited: true }));
      } else if (e && typeof e === 'object') {
        out.push(e);
      }
    }
    for (const f of github) {
      if (f && typeof f.name === 'string' && !placed.has(f.name.toLowerCase())) out.push(Object.assign({}, f, { github: f.name, edited: false }));
    }
    return out;
  }

  // The names of the GitHub filters turned off on this box; none when
  // nothing is saved, or when what is saved can't be read (logged once).
  function readGithubOff() {
    const text = readText(GITHUB_OFF_PATH);
    if (text === null) return [];
    try {
      const saved = JSON.parse(text);
      if (saved && Array.isArray(saved.off) && saved.off.every((n) => typeof n === 'string')) return saved.off;
    } catch (e) { /* below */ }
    logOnce('github-off', "WARNING: Couldn't read " + GITHUB_OFF_PATH + ': every GitHub playlist plays on its schedule.');
    return [];
  }

  // The position (1-based) of the filter called `name` in a filters file.
  function rawIndex(text, name) {
    try {
      return JSON.parse(text).filters.findIndex((f) => f && f.name === name) + 1;
    } catch (e) {
      return 0;
    }
  }

  // The page this box hosts that a website's address shows, or null. `hosts`
  // are the box's names and addresses.
  function hostedPage(url, hosts) {
    let u;
    try { u = new URL(url); } catch (e) { return null; }
    if (Number(u.port || 80) !== CONFIG.box.pagesPort) return null;
    if (!hosts.concat('127.0.0.1').includes(u.hostname.toLowerCase())) return null;
    return u.pathname.split('/')[1] || null;
  }

  // GitHub's filters in full, their tags read as folders. One with nothing to
  // play is a mistake there, and is left to be skipped.
  function githubFull() {
    return readGithub().map((f) => (f && typeof f === 'object' && !isTagged(f) && !hasSites(f) && HOLDS.every((k) => f[k] === undefined)
      ? Object.assign({}, f, { anyOf: [] }) : untagged(f)));
  }

  // The raw filters as saved, without tags (for the website): { custom, github, off }.
  function readRawFilters() {
    return { custom: readCustom().list, github: githubFull(), off: readGithubOff() };
  }

  function findFilter(filters, name) {
    return filters.find((f) => f.name === name) || null;
  }

  // Whether an item joins a filter by itself: a video of one of its folders,
  // or an upload added since the filter took new ones (0: all there are).
  function joins(filter, item) {
    if (item.folder !== null) return filter.folders.includes(item.folder);
    return filter.uploadsAfter !== null && (filter.uploadsAfter === 0 || item.number > filter.uploadsAfter);
  }

  // The filter's items, in play order: name order (numbers as numbers),
  // then path.
  function filterItems(filter, list) {
    return (list || items())
      .filter((i) => (filter.items.has(i.path) || joins(filter, i)) && !filter.leaveOut.has(i.path))
      .sort((a, b) => compareNames(a.name, b.name) || compareNames(a.path, b.path));
  }

  // ---------- Schedule ----------

  function isTime(value) {
    return typeof value === 'string' && /^([01]?\d|2[0-3]):[0-5]\d$/.test(value);
  }

  function toMinutes(hhmm) {
    const [hours, minutes] = hhmm.split(':').map(Number);
    return hours * 60 + minutes;
  }

  // The first filter, in list order, with an entry covering `date`, or null.
  function scheduledFilter(filters, date) {
    return filters.find((f) => !f.off && f.entries.some((e) => entryCovers(e, date))) || null;
  }

  function entryCovers(entry, date) {
    const now = date.getHours() * 60 + date.getMinutes();
    for (const w of entry.times) {
      let day = null;
      if (w.start < w.stop) {
        if (now >= w.start && now < w.stop) day = date;
      } else if (now >= w.start) {
        day = date; // crosses midnight: the part before midnight
      } else if (now < w.stop) {
        day = new Date(date.getFullYear(), date.getMonth(), date.getDate() - 1, 12); // the part after
      }
      if (day && dayCovered(entry, day)) return true;
    }
    return false;
  }

  // Whether an entry's days include `date`: an extra day whatever its
  // weekday, or a day in its range (inclusive; a range whose last day is
  // before its first wraps the new year) that is one of its weekdays.
  function dayCovered(e, date) {
    const year = date.getFullYear();
    const today = (date.getMonth() + 1) * 100 + date.getDate();
    const sameDay = (d) => d && d.year === year && d.month * 100 + d.day === today;
    // An extra day with an offset can land in the year before or after the
    // one it is written for ('01-01-1' is Dec 31 of the year before).
    if (e.alsoDays.some((f) => sameDay(f(year)) || sameDay(f(year + 1)) || sameDay(f(year - 1)))) return true;
    if (!e.fromDay || !e.toDay) return false; // only extra days
    if (e.weekdays && !e.weekdays.includes(date.getDay())) return false;
    // from and to as month-day numbers in this year (a nth-weekday day
    // moves from year to year). A day with an offset that lands in another
    // year (e.g. '01-01-1') is taken by its month and day.
    const from = e.fromDay(year);
    const to = e.toDay(year);
    if (!from || !to) return false; // e.g. 02-29 in a year without one
    const f = from.month * 100 + from.day;
    const t = to.month * 100 + to.day;
    return e.wraps ? today >= f || today <= t : today >= f && today <= t;
  }

  // Whether a filter, compiled or as written, is scheduled all day on every
  // day of the year by one entry. A stop at 23:59 counts, as 24:00 can't be
  // written. 2028 has every day there is, February 29 too.
  function playsAllTheTime(f) {
    const { entries } = f.entries ? f : checkFilters([{ name: 'It', schedule: f.schedule }]).filters[0] || { entries: [] }; // whatever else it has
    return entries.some((e) => {
      if (!e.times.some((w) => w.start === 0 && w.stop >= 24 * 60 - 1)) return false;
      for (let day = 1; day <= 366; day++) if (!dayCovered(e, new Date(2028, 0, day, 12))) return false;
      return true;
    });
  }

  function scheduledName(filters, date) {
    const f = scheduledFilter(filters, date);
    return f ? f.name : null;
  }

  // When what the schedule plays next differs from what it plays at `from`,
  // to the minute, looking `days` ahead (1 for the status line; a year for
  // an override that lasts until the schedule changes). null if it doesn't
  // change in that time. What is scheduled can only change at midnight or
  // where some window starts or stops, so only those minutes are checked.
  function nextScheduleChange(filters, from, days = 1) {
    const current = scheduledName(filters, from);
    const marks = new Set([0]);
    for (const f of filters.filter((x) => !x.off)) for (const e of f.entries) for (const w of e.times) { marks.add(w.start % 1440); marks.add(w.stop % 1440); }
    const minutes = Array.from(marks).sort((a, b) => a - b);
    const start = new Date(from.getFullYear(), from.getMonth(), from.getDate());
    const end = from.getTime() + days * 24 * 60 * 60 * 1000;
    for (let d = 0; d <= days; d++) {
      for (const m of minutes) {
        const t = new Date(start.getFullYear(), start.getMonth(), start.getDate() + d, 0, m);
        if (t.getTime() <= from.getTime()) continue;
        if (t.getTime() > end) return null;
        if (scheduledName(filters, t) !== current) return t;
      }
    }
    return null;
  }

  const WEEKDAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

  // ['fri', 'Saturday'] -> [5, 6]; null if anything isn't a weekday.
  function parseWeekdays(days) {
    if (!Array.isArray(days) || days.length === 0) return null;
    const full = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
    const out = [];
    for (const d of days) {
      const name = typeof d === 'string' ? d.trim().toLowerCase() : '';
      const n = WEEKDAYS.includes(name) ? WEEKDAYS.indexOf(name) : full.indexOf(name);
      if (n < 0) return null;
      out.push(n);
    }
    return out;
  }

  // Parses a day written as 'MM-DD', 'MM-<n><weekday>' ('11-4thu', '05-lastmon'),
  // either with an optional '+N'/'-N' days, or (if withYear) 'YYYY-MM-DD'.
  // Returns a function from a year to { year, month, day } (null if the day
  // doesn't exist that year, e.g. 02-29), or null if the text is invalid.
  function parseDay(text, withYear) {
    if (typeof text !== 'string') return null;
    const t = text.trim().toLowerCase();
    let m = withYear && /^(\d{4})-(\d\d)-(\d\d)$/.exec(t);
    if (m) {
      const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
      if (!isMonthDay(m[2] + '-' + m[3])) return null;
      return (year) => (year === y && validDate(y, mo, d) ? { year: y, month: mo, day: d } : null);
    }
    m = /^(\d\d)-(\d\d|[1-5](?:st|nd|rd|th)?|last)(sun|mon|tue|wed|thu|fri|sat)?([+-]\d+)?$/.exec(t);
    if (!m) return null;
    const month = Number(m[1]);
    if (month < 1 || month > 12) return null;
    const offset = m[4] ? Number(m[4]) : 0;
    let base;
    if (/^\d\d$/.test(m[2]) && m[3] === undefined) {
      if (!isMonthDay(m[1] + '-' + m[2])) return null;
      const day = Number(m[2]);
      base = (year) => (validDate(year, month, day) ? new Date(year, month - 1, day) : null);
    } else {
      if (m[3] === undefined || /^\d\d$/.test(m[2])) return null;
      const weekday = WEEKDAYS.indexOf(m[3]);
      const nth = m[2] === 'last' ? -1 : parseInt(m[2], 10);
      base = (year) => nthWeekday(year, month, nth, weekday);
    }
    return (year) => {
      const d = base(year);
      if (!d) return null;
      d.setDate(d.getDate() + offset);
      return { year: d.getFullYear(), month: d.getMonth() + 1, day: d.getDate() };
    };
  }

  function validDate(year, month, day) {
    const d = new Date(year, month - 1, day);
    return d.getMonth() === month - 1;
  }

  // The nth (1-5, or -1 for last) given weekday of a month, or null.
  function nthWeekday(year, month, nth, weekday) {
    if (nth === -1) {
      const d = new Date(year, month, 0); // last day of the month
      d.setDate(d.getDate() - ((d.getDay() - weekday + 7) % 7));
      return d;
    }
    const d = new Date(year, month - 1, 1);
    d.setDate(1 + ((weekday - d.getDay() + 7) % 7) + (nth - 1) * 7);
    return d.getMonth() === month - 1 ? d : null;
  }

  function isMonthDay(value) {
    if (typeof value !== 'string' || !/^\d\d-\d\d$/.test(value)) return false;
    const [month, day] = value.split('-').map(Number);
    const daysIn = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    return month >= 1 && month <= 12 && day >= 1 && day <= daysIn[month - 1];
  }


  // ---------- What to show: override or schedule ----------

  // Returns { filter, status }: the filter's name to play (null for black)
  // and a one-line description of what's showing and why.
  function whatToShow(filters, now, overrideState) {
    const override = currentOverride(filters, now, overrideState);
    if (override) {
      return {
        filter: override.filter,
        status: (override.filter === null ? 'black' : override.filter) + ' (override ' + override.until + ')',
      };
    }
    const name = scheduledName(filters, now);
    const change = nextScheduleChange(filters, now);
    if (!name) {
      return { filter: null, status: 'black (nothing scheduled' + (change ? ' until ' + formatTime(change, now) : '') + ')' };
    }
    return { filter: name, status: name + ' (scheduled ' + (change ? 'until ' + formatTime(change, now) : 'all day') + ')' };
  }

  // The same while the box doesn't know the time: only what was picked until
  // cleared, which needs no clock. Null for anything else.
  function whatToShowWithoutClock(filters, now, overrideState) {
    const text = readText(OVERRIDE_PATH);
    const parsed = text === null ? { ok: false } : parseOverride(text);
    if (!parsed.ok || !parsed.value.untilCleared) return null;
    return currentOverride(filters, now, overrideState) ? whatToShow(filters, now, overrideState) : null;
  }

  // Whether text can name an item in a pick: a path in the video folder. No
  // filter name has a '/', and ' + ' joins the parts of a pick's name.
  function isItemPath(value) {
    return typeof value === 'string' && value.includes('/') && !value.includes(' + ');
  }

  // Reads the override file. Ends an override whose time is up, whose
  // filter is gone, or that names a tag, by deleting the file. Returns
  // { filter, until } while one is in force, else null.
  function currentOverride(filters, now, state) {
    const text = readText(OVERRIDE_PATH);
    if (text === null) return null;
    const end = (message) => {
      // Only delete it if the website hasn't just replaced it with a new one.
      if (readText(OVERRIDE_PATH) === text) removeFile(OVERRIDE_PATH);
      log(message);
      return null;
    };

    const parsed = parseOverride(text);
    if (!parsed.ok) {
      if (parsed.old) return end('Ending an override that names a tag (' + parsed.old + '): the box has none now.');
      if (state.warnedText !== text) {
        state.warnedText = text;
        log('ERROR: Ignoring ' + OVERRIDE_PATH + ': ' + parsed.error);
      }
      return null;
    }
    const o = parsed.value;
    // A filter missing from a file with mistakes in it may come back when
    // they are fixed, so its override is only ended when the files are clean.
    const gone = o.filters.find((name) => !findFilter(filters, name));
    if (gone !== undefined && filtersCache.clean) {
      return end('Ending the override: there is no playlist called ' + gone + ' any more.');
    }
    if (o.items.length && !o.filters.length) {
      const there = new Set(items().map((i) => i.path));
      if (!o.items.some((p) => there.has(p))) {
        return end('Ending the override: ' + o.items.join(', ') + (o.items.length === 1 ? " isn't" : " aren't") + ' on the box any more.');
      }
    }
    const name = o.black ? null : pickName(o.filters, o.items);

    const decision = decideOverride(o, filters, now);
    if (!decision.active) {
      return end('Override of ' + (name === null ? 'black' : name) + ' ended: ' + decision.reason + '.');
    }
    return {
      filter: name,
      until: decision.endsAt
        ? (decision.atScheduleChange ? 'until the schedule changes at ' : 'until ') + formatTime(decision.endsAt, now)
        : 'until cleared',
    };
  }

  // Override file, as written by the website:
  //   { "filters": ["Halloween kid"], "items": ["christmas/tree.mp4"],
  //     "setAt": <ms>, "expires": <ms> | null, "untilCleared": true | false }
  // or with "black": true in place of the first two. It plays everything each
  // filter does, plus the items themselves. With no `expires` and untilCleared
  // false, it lasts until the schedule next changes after `setAt`. With
  // `expires` and "orSchedule": true it ends at whichever is first, looking a
  // day ahead. Until 2026-12 a pick had "tags" too, null for black. One that
  // names a tag, or older still ({ "filter": ... } or { "playlist": ... }), is
  // { ok: false, old: <what it named> }.
  function parseOverride(text) {
    let o;
    try {
      o = JSON.parse(text);
    } catch (e) {
      return { ok: false, error: 'not valid JSON' };
    }
    if (o === null || typeof o !== 'object') return { ok: false, error: 'not an object' };
    if (Array.isArray(o.tags) && o.tags.length && o.tags.every(isFolderName)) {
      return { ok: false, old: o.tags.join(', '), error: 'it names a tag' };
    }
    if (!('tags' in o) && !('filters' in o) && ('filter' in o || 'playlist' in o)) {
      const old = 'filter' in o ? o.filter : o.playlist;
      return { ok: false, old: old === null ? 'black' : String(old), error: 'from before tags could be played' };
    }
    if (o.tags !== undefined && o.tags !== null && !(Array.isArray(o.tags) && !o.tags.length)) return { ok: false, error: 'bad "tags"' };
    if (o.black !== undefined && o.black !== true) return { ok: false, error: 'bad "black"' };
    const black = o.black === true || o.tags === null;
    if (o.filters !== undefined && (!Array.isArray(o.filters) || !o.filters.every(isFilterName))) return { ok: false, error: 'bad "filters"' };
    if (o.items !== undefined && (!Array.isArray(o.items) || !o.items.every(isItemPath))) return { ok: false, error: 'bad "items"' };
    const filters = o.filters || [];
    const single = o.items || [];
    if (black !== (filters.length + single.length === 0)) {
      return { ok: false, error: black ? 'black and something else' : 'no playlists or items' };
    }
    if (typeof o.setAt !== 'number') return { ok: false, error: 'bad "setAt"' };
    if (o.expires !== null && o.expires !== undefined && typeof o.expires !== 'number') {
      return { ok: false, error: 'bad "expires"' };
    }
    return {
      ok: true,
      value: {
        black,
        filters,
        items: single,
        setAt: o.setAt,
        expires: typeof o.expires === 'number' ? o.expires : null,
        untilCleared: o.untilCleared === true,
        orSchedule: o.orSchedule === true,
      },
    };
  }

  // What a pick of filters and items is called on screen and in the log:
  // 'Halloween kid + christmas/tree.mp4'. Also the key of its playlist.
  function pickName(filters, single = []) {
    return filters.concat(single).join(' + ');
  }

  // { active: true, endsAt: Date | null, atScheduleChange } or
  // { active: false, reason }.
  function decideOverride(o, filters, now) {
    if (o.untilCleared) return { active: true, endsAt: null, atScheduleChange: false };
    const change = o.expires !== null && !o.orSchedule ? null : nextScheduleChange(filters, new Date(o.setAt), o.expires === null ? 366 : 1);
    const bySchedule = change !== null && (o.expires === null || change.getTime() < o.expires);
    const ends = bySchedule ? change.getTime() : o.expires;
    if (ends === null) return { active: true, endsAt: null, atScheduleChange: false };
    return now.getTime() >= ends
      ? { active: false, reason: bySchedule ? 'the schedule changed' : 'time is up' }
      : { active: true, endsAt: new Date(ends), atScheduleChange: bySchedule };
  }

  // "8:00 PM", or "Sat 8:00 PM" when it isn't today.
  function formatTime(date, now) {
    const time = date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
    if (date.toDateString() === now.toDateString()) return time;
    return date.toLocaleDateString('en-US', { weekday: 'short' }) + ' ' + time;
  }


  // ---------- Playing a filter ----------

  // Which way the TV faces: 'portrait' (also when nothing is saved, or what
  // is saved can't be read) or 'landscape'.
  function readScreen() {
    const text = readText(SCREEN_PATH);
    if (text === null) return 'portrait';
    try {
      const o = JSON.parse(text).orientation;
      if (ORIENTATIONS.includes(o)) return o;
    } catch (e) { /* below */ }
    logOnce('screen', "WARNING: Couldn't read " + SCREEN_PATH + ': taking the TV as portrait.');
    return 'portrait';
  }

  // Whether to show the address code on the TV: yes unless switched off
  // (also when what is saved can't be read).
  function addressCodeOn() {
    const text = readText(ADDRESS_CODE_PATH);
    if (text === null) return true;
    try {
      return JSON.parse(text).show !== false;
    } catch (e) {
      return true;
    }
  }

  // Whether the code stays up on a dark screen too (nothing scheduled, black
  // chosen, the clock not set): only when switched so on the website.
  // The time and weather strip's setting: { show, place } (off, with no
  // place, when never set or unreadable, logged once).
  function readOverlay() {
    const text = readText(OVERLAY_PATH);
    if (text === null) return { show: false, place: null };
    try {
      const d = JSON.parse(text);
      const p = d.place;
      const place = p && typeof p.name === 'string' && Number.isFinite(p.latitude) && Number.isFinite(p.longitude) ? p : null;
      return { show: d.show === true, place };
    } catch (e) {
      logOnce('overlay', "WARNING: Couldn't read " + OVERLAY_PATH + ': not showing the time and weather.');
      return { show: false, place: null };
    }
  }

  function addressCodeOnDark() {
    const text = readText(ADDRESS_CODE_PATH);
    if (text === null) return false;
    try {
      return JSON.parse(text).onDark === true;
    } catch (e) {
      return false;
    }
  }

  // Which ways the picture is turned over: { portrait, landscape }, each
  // true or false (neither when nothing is saved, or what is saved can't be read).
  function readFlip() {
    const none = { portrait: false, landscape: false };
    const text = readText(FLIP_PATH);
    if (text === null) return none;
    try {
      const saved = JSON.parse(text);
      if (saved && typeof saved === 'object') return { portrait: saved.portrait === true, landscape: saved.landscape === true };
    } catch (e) { /* below */ }
    logOnce('flip', "WARNING: Couldn't read " + FLIP_PATH + ': not turning the picture over.');
    return none;
  }

  // Whether the box follows a tilt switch, and the way the TV faces while it
  // is closed: off, closed while portrait, when nothing is saved; off when
  // what is saved can't be read.
  function readTilt() {
    const off = { on: false, closed: 'portrait' };
    const text = readText(TILT_PATH);
    if (text === null) return off;
    try {
      const saved = JSON.parse(text);
      if (saved && typeof saved === 'object') {
        return { on: saved.on === true, closed: saved.closed === 'landscape' ? 'landscape' : 'portrait' };
      }
    } catch (e) { /* below */ }
    logOnce('tilt', "WARNING: Couldn't read " + TILT_PATH + ': not reading a tilt switch.');
    return off;
  }

  // A reading the TV can be told to turn on above.
  function isThreshold(n) {
    return Number.isInteger(n) && n >= 1 && n <= MOST_POWER;
  }

  // Whether the TV follows roboPower, and above which reading it is on: off,
  // with the configuration's threshold, when nothing is saved or it can't be
  // read.
  function readPower() {
    const off = { on: false, threshold: CONFIG.box.powerThreshold };
    const text = readText(POWER_PATH);
    if (text === null) return off;
    try {
      const saved = JSON.parse(text);
      if (saved && typeof saved === 'object') {
        return { on: saved.on === true, threshold: isThreshold(saved.threshold) ? saved.threshold : off.threshold };
      }
    } catch (e) { /* below */ }
    logOnce('power', "WARNING: Couldn't read " + POWER_PATH + ': not following roboPower.');
    return off;
  }

  // How far the screen is turned for the way the TV faces: `rotate` or
  // `landscapeRotate` from the configuration, and 180 degrees more when the
  // picture is turned over for that way.
  function rotationFor(orientation) {
    const base = orientation === 'landscape' ? CONFIG.box.landscapeRotate : CONFIG.box.rotate;
    return readFlip()[orientation] ? (base + 180) % 360 : base;
  }

  // Items' sizes as shown, measured once each: by path and file size, since
  // sync can replace a video under the same name.
  const sizes = new Map();
  // { width, height } as shown, or null for an item that can't be measured.
  function sizeOf(path) {
    const key = path + ':' + (io.fileSize ? io.fileSize(path) : '');
    if (!sizes.has(key)) sizes.set(key, io.mediaSize ? io.mediaSize(path) : null);
    return sizes.get(key);
  }
  // 'portrait', 'landscape', 'square', or null for an item that can't be measured.
  function shapeOf(path) {
    const size = sizeOf(path);
    return !size ? null : size.width === size.height ? 'square' : size.width > size.height ? 'landscape' : 'portrait';
  }

  // mpv's options for a photo, to flip or shrink it if needed (see photoFilters).
  function photoOptions(path) {
    return photoFilters(sizeOf(path));
  }

  // An item's shape for choosing what plays: the orientation set for it, or
  // else its measured shape.
  function itemShape(item) {
    return item.orientation || shapeOf(item.file);
  }

  // Whether an item plays on a TV facing that way: when it's the TV's
  // shape, or square. One that can't be measured (and has no orientation set)
  // never plays.
  function suitsScreen(item, facing) {
    const shape = itemShape(item);
    return shape === 'square' || shape === facing;
  }

  // Whether a photo fills a screen facing that way: only when it's the
  // same shape (portrait or landscape) as the screen. A square photo, or
  // one that can't be measured, is shown whole.
  function photoFills(path, orientation) {
    return shapeOf(path) === orientation;
  }

  // The queue state for one filter, by name.
  function createPlaylist(name) {
    return {
      name,
      lastQueued: null, // the last item put in mpv's queue, as { name, path }
      resumeAt: null, // when the filter comes back: the item to start at
      nowPlaying: null, // the playing item, as { name, path }
      filesById: {}, // mpv playlist entry id -> path, to name failed items
      held: null, // mpv playlist entry id of a lone photo held on screen
      sitePictures: {}, // website url -> { file, shape, note, good, saved }: the picture its turns show (kept by the player)
      siteOfFile: {}, // a website picture's path -> { url, note }, also for replaced pictures still queued
      sites: {}, // website url -> { tried, done, stop, failing, refusedUrl, badSince, dropped }, the player's
      oldPictures: [], // replaced website pictures, deleted by the player once mpv is past them
      warnings: {},
    };
  }

  // What a playlist plays, from its name: a filter's name (on its schedule),
  // or a pick by hand ('Halloween kid + christmas/tree.mp4': filters, and items
  // by their path). { known, items: [{ name, path (absolute) }], none }:
  // known is false when it names nothing playable (a filter that's gone);
  // none is what to say when there is nothing in it yet.
  function playlistItems(playlist) {
    const filters = readFilters();
    const parts = playlist.name.split(' + ');
    const single = parts.filter(isItemPath);
    const picked = parts.filter((p) => !isItemPath(p)).map((n) => findFilter(filters, n)).filter(Boolean);
    if (!picked.length && !single.length) return { known: false, items: [], none: '' };
    const all = items();
    const chosen = new Set(all.filter((i) => single.includes(i.path)));
    for (const f of picked) filterItems(f, all).forEach((i) => chosen.add(i));
    let list = Array.from(chosen)
      .sort((a, b) => compareNames(a.name, b.name) || compareNames(a.path, b.path))
      .map((i) => ({ name: i.name, path: i.file, file: i.file, orientation: i.orientation }));
    // Only the items the TV's shape play; with none, nothing (black).
    const orientation = readScreen();
    for (const i of list) {
      if (itemShape(i) === null) {
        warnOnce(playlist, 'unmeasured:' + i.path, 'WARNING: Leaving out ' + i.name + ' in ' + playlist.name +
          ": it can't be measured. Set its orientation to play it.");
      }
    }
    const suiting = list.filter((i) => suitsScreen(i, orientation));
    const sites = sitesOf(playlist);
    if (sites.length) {
      // Its websites take turns with the items: each one with a picture,
      // in their listed order, spread evenly through the items' name order.
      // While a site has no picture yet, the screen is just black (no
      // "Nothing in" message: the site's own warnings say what's wrong).
      const shown = sites.filter((site) => playlist.sitePictures[site.url])
        .map((site) => ({ name: site.url, path: playlist.sitePictures[site.url].file, site: site.url, key: 'site:' + site.url, showSeconds: turnOf(site, playlist.sitePictures[site.url]) }));
      return { known: true, items: withSites(suiting.map(withKey), shown), none: null };
    }
    if (list.length && !suiting.length) {
      return { known: true, items: [], none: 'Nothing in ' + playlist.name + ' is ' + orientation +
        '. Showing black until something is, or the TV is turned back.' };
    }
    list = suiting;
    const none = single.length ? 'Nothing in ' + playlist.name + ' is on the box. Showing black until something is.'
      : 'Nothing in ' + playlist.name + ' yet. Showing black until something is.';
    return { known: true, items: list.map(withKey), none };
  }
  // How long a website's turn is: until the longest video on its page has
  // played (`pic.video`, its seconds), if it is to, and its own time at least.
  // mpv's clock starts a moment before the page is up, so half a second more.
  function turnOf(site, pic) {
    return site.wholeVideo && pic.video ? Math.max(site.showSeconds, pic.video + 0.5) : site.showSeconds;
  }
  // An item's key, its place in the round: its path (a website's is
  // site:<url>, as its picture's path changes on each refresh).
  function withKey(item) {
    return Object.assign({}, item, { key: item.path });
  }
  // The items with the sites spread evenly through them: with n items and
  // m sites, site k (from 1) comes after item ceil(k * n / m).
  function withSites(items, sites) {
    if (!items.length) return sites.slice();
    const out = [];
    let k = 0;
    items.forEach((item, i) => {
      out.push(item);
      while (k < sites.length && Math.ceil(((k + 1) * items.length) / sites.length) === i + 1) out.push(sites[k++]);
    });
    return out.concat(sites.slice(k));
  }
  // The key of what mpv has at `path`: a website's picture (or note) maps
  // to its site, anything else is its own path.
  function keyOf(playlist, path) {
    const site = playlist.siteOfFile[path];
    return site ? 'site:' + site.url : path;
  }

  // The websites of what a playlist plays: every picked filter's, in pick
  // order, each address once (the first one's refresh wins), each with the
  // name of the filter it came from, and hiding the address code when any
  // of the filters showing it does.
  function sitesOf(playlist) {
    const filters = readFilters();
    const out = [];
    for (const part of playlist.name.split(' + ')) {
      const f = findFilter(filters, part);
      for (const site of (f && f.websites) || []) {
        // One entry per address: up for the longest time any filter gives it,
        // and hiding the address code if any filter showing it does.
        const known = out.find((s) => s.url === site.url);
        const showSeconds = site.showSeconds || CONFIG.photoSeconds;
        if (known) {
          known.showSeconds = Math.max(known.showSeconds, showSeconds);
          if (site.hideAddressCode) known.hideAddressCode = true;
          if (site.wholeVideo) known.wholeVideo = true;
          continue;
        }
        out.push(Object.assign({ url: site.url, refreshMinutes: site.refreshMinutes, showSeconds, filter: f.name },
          site.hideAddressCode ? { hideAddressCode: true } : {}, site.wholeVideo ? { wholeVideo: true } : {}));
      }
    }
    return out;
  }

  // What mpv plays now, logged as it comes on: a website by its address
  // (but not its note, or a refresh of the same site), anything else by its
  // name.
  function notePlaying(playlist, playing) {
    const site = playing ? playlist.siteOfFile[playing] : null;
    const logKey = site ? (site.note ? 'note:' : 'site:') + site.url : playing;
    if (playing && (!playlist.nowPlaying || playlist.nowPlaying.logKey !== logKey)) {
      if (!site) log(playlist.name + ': playing ' + baseName(playing));
      else if (!site.note) log(playlist.name + ': showing ' + site.url);
    }
    playlist.nowPlaying = playing
      ? { name: site ? site.url : baseName(playing), path: playing, key: keyOf(playlist, playing), logKey } : null;
  }

  // Keeps mpv's queue topped up with the filter's items (and its websites'
  // pictures), round and round. Re-reads the items each time, so added or removed ones
  // are picked up without a restart. Returns whether there is anything to
  // show. `mpv` is the box's mpv (or the tests' fake):
  // command(...args), getProperty(name), takeEvents().
  async function keepPlaying(playlist, mpv) {
    // An item mpv failed on stays in its playlist (behind the current one)
    // until removed below, so read the playlist first: then every failure
    // can be named.
    let entries = (await mpv.getProperty('playlist')) || [];
    entries.forEach((e) => { playlist.filesById[e.id] = e.filename; });
    for (const e of mpv.takeEvents()) {
      if (e.event === 'end-file' && e.reason === 'error') {
        const path = playlist.filesById[e.playlist_entry_id];
        const name = path ? baseName(path) : 'an item';
        warnOnce(playlist, 'bad:' + name,
          'ERROR: Skipping ' + name + ' in ' + playlist.name + ': ' + (e.file_error || 'mpv could not play it'));
      }
    }
    // Only what mpv still has is kept, so the map doesn't grow for ever.
    playlist.filesById = {};
    entries.forEach((e) => { playlist.filesById[e.id] = e.filename; });

    const current = entries.findIndex((e) => e.current);
    if (current === -1 && entries.length > 0) {
      // Everything queued has played: start a fresh queue.
      await mpv.command('stop');
      entries = [];
    }
    // Drop the items that have already played.
    for (let i = 0; i < current; i++) await mpv.command('playlist-remove', 0);
    if (current > 0) entries = entries.slice(current);

    notePlaying(playlist, entries.length ? entries[0].filename : null);
    const queue = { changed: false };
    const result = await queueMore(playlist, mpv, entries, queue);
    if (queue.changed) {
      // What was queued may have come on at once (nothing was playing, or a
      // held picture gave way): logged as it does.
      const on = ((await mpv.getProperty('playlist')) || []).find((e) => e.current);
      if (on && (!playlist.nowPlaying || on.filename !== playlist.nowPlaying.path)) notePlaying(playlist, on.filename);
    }
    return result;
  }

  // Queues what comes next behind `entries` (mpv's playlist from the one on
  // screen) until QUEUE_AHEAD are waiting, or holds a lone picture.
  // queue.changed says whether mpv's playlist was changed. Returns whether
  // there is anything to show.
  async function queueMore(playlist, mpv, entries, queue) {
    const command = (...args) => { queue.changed = true; return mpv.command(...args); };
    // A lone photo is held on screen (queued once, see below) for as long as
    // it is the only thing to play. Once something else is to play, it goes:
    // straight away if it's waiting behind, or once what comes next is queued
    // if it's on screen, so mpv moves straight on rather than going black.
    let releaseHeld = false;
    if (playlist.held !== null) {
      const at = entries.findIndex((e) => e.id === playlist.held);
      if (at === -1) playlist.held = null;
      else {
        const now = playlistItems(playlist).items;
        if (now.length === 1 && now[0].path === entries[at].filename) return true;
        playlist.held = null;
        if (at === 0) releaseHeld = true;
        else {
          await command('playlist-remove', at);
          entries.splice(at, 1);
        }
      }
    }
    const done = async (result) => {
      // Removing the entry on screen makes mpv play the next one (or stop).
      if (releaseHeld) await command('playlist-remove', 0);
      return result;
    };

    let queued = entries.length - (releaseHeld ? 1 : 0); // not counting a photo on its way out
    if (queued >= QUEUE_AHEAD) return done(true);

    const { known, items: videos, none } = playlistItems(playlist);
    if (!known) return done(queued > 0);
    if (videos.length === 0) {
      if (none) warnOnce(playlist, 'none', none);
      return done(queued > 0);
    }
    clearWarning(playlist, 'none');

    const orientation = readScreen();
    while (queued < QUEUE_AHEAD) {
      let video;
      if (playlist.resumeAt) {
        video = resumeVideo(videos, playlist.resumeAt);
        playlist.resumeAt = null;
      } else {
        video = nextVideo(videos, playlist.lastQueued);
      }
      // A photo the screen's shape fills it, its edges cropped; any other
      // photo, and every video, is fitted whole, with black around it. Each
      // item says which for itself (see mpv.js for why). A website's
      // picture is the screen's size already.
      const fills = !video.site && isPhotoFile(video.path) && photoFills(video.path, orientation);
      const panscan = (fills ? 'panscan=1.0' : 'panscan=0') + (!video.site && isPhotoFile(video.path) ? photoOptions(video.path) : '');
      if (videos.length === 1 && isPhotoFile(video.path)) {
        // The only thing to play is one photo: queue it once and hold it on
        // screen, instead of reloading it every few seconds (which flashes
        // black each time). It goes when something else is to play (above).
        await command('loadfile', video.path, 'append-play', -1, panscan + ',image-display-duration=inf');
        const queuedNow = (await mpv.getProperty('playlist')) || [];
        playlist.held = queuedNow.length ? queuedNow[queuedNow.length - 1].id : null;
        playlist.lastQueued = queuedAs(videos, video);
        break;
      }
      const time = video.showSeconds && video.showSeconds !== CONFIG.photoSeconds ? ',image-display-duration=' + video.showSeconds : '';
      await command('loadfile', video.path, 'append-play', -1, panscan + time);
      playlist.lastQueued = queuedAs(videos, video);
      queued++;
    }
    return done(true);
  }

  // The filter is leaving the screen: when it comes back, start again at the
  // item it was on.
  // (The player drops its websites' pictures with it: dropSites.)
  function setAside(playlist) {
    playlist.resumeAt = playlist.nowPlaying;
    playlist.lastQueued = null;
    playlist.nowPlaying = null;
    playlist.filesById = {};
    playlist.held = null;
  }

  function baseName(path) {
    return path.split('/').pop();
  }

  function isVideoFile(name, withPhotos) {
    if (name.startsWith('.') || !name.includes('.')) return false;
    const extension = name.split('.').pop().toLowerCase();
    return CONFIG.videoExtensions.includes(extension) ||
      (!!withPhotos && CONFIG.photoExtensions.includes(extension));
  }

  function isPhotoFile(path) {
    return CONFIG.photoExtensions.includes(path.split('.').pop().toLowerCase());
  }

  // Name order, with numbers compared as numbers: 2-ghost.mp4 before 10-hand.mp4.
  function compareNames(a, b) {
    return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
  }

  // By file name, then by path, so the same name in two folders has a fixed order.
  function compareVideos(a, b) {
    return compareNames(a.name, b.name) || compareNames(a.path, b.path);
  }

  // What comes after `last` in the round: the entry after it, found by its
  // key; when it has left the round, the next item by name (for an item) or
  // whatever is now where it was (for a website).
  function nextVideo(videos, last) {
    if (last === null) return videos[0];
    const at = last.key !== undefined ? videos.findIndex((v) => v.key === last.key) : -1;
    if (at !== -1) return videos[(at + 1) % videos.length];
    if (isSiteKey(last.key)) return videos[(last.index || 0) % videos.length];
    return videos.find((v) => !v.site && compareVideos(v, last) > 0) || videos[0];
  }
  // Where a filter that comes back starts: the entry it was on, or the next
  // item by name.
  function resumeVideo(videos, at) {
    const same = at.key !== undefined ? videos.find((v) => v.key === at.key) : null;
    if (same) return same;
    if (isSiteKey(at.key)) return videos[0];
    return videos.find((v) => !v.site && compareVideos(v, at) >= 0) || videos[0];
  }
  function isSiteKey(key) {
    return typeof key === 'string' && key.startsWith('site:');
  }
  // What lastQueued keeps of an entry: its name, path and key, and where it
  // was in the round.
  function queuedAs(videos, video) {
    return { name: video.name, path: video.path, key: video.key, index: videos.indexOf(video) };
  }

  // ---------- Logging ----------

  function warnOnce(playlist, key, message) {
    if (playlist.warnings[key]) return;
    playlist.warnings[key] = true;
    log(message);
  }

  function clearWarning(playlist, key) {
    delete playlist.warnings[key];
  }

  return {
    CONFIG, videoRoot, OVERRIDE_PATH, STATUS_PATH, FILTERS_PATH, GITHUB_FILTERS_PATH, GITHUB_OFF_PATH, TAGS_PATH, ORIENTATION_PATH, SCREEN_PATH, ADDRESS_CODE_PATH, FLIP_PATH, TILT_PATH, POWER_PATH, MOST_POWER, OVERLAY_PATH, ORIENTATIONS, QUEUE_AHEAD, PHOTOS,
    readScreen, addressCodeOn, addressCodeOnDark, readOverlay, readFlip, readTilt, readPower, isThreshold, rotationFor, photoFills, suitsScreen, shapeOf, itemShape, isPhotoFile,
    items, readOrientations, readTags, readCustom, freeName, joins,
    isFilterName, checkFilters, readFilters, readRawFilters, listFilters, isMarker, isGithubEdit, readGithubOff, hostedPage, findFilter, filterItems,
    scheduledFilter, playsAllTheTime, nextScheduleChange, whatToShow, whatToShowWithoutClock, parseOverride, decideOverride, pickName, isItemPath, parseDay, parseWeekdays, formatTime,
    createPlaylist, playlistItems, sitesOf, withSites, keyOf, nextVideo, keepPlaying, setAside, compareNames, compareVideos, isVideoFile,
  };
}

module.exports = { createScheduler, photoFilters, MAX_PHOTO_SIDE };
