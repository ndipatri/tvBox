// Pages the box hosts: each a named folder of files in ~/video-scheduler/pages,
// served at http://<box>.local:8090/<page>/ (config.box.pagesPort). Anyone on
// the Wi-Fi can read a page, and save or remove its files (PUT and DELETE);
// no other website can (fromOwnAddress). The box's website makes, lists,
// removes and puts back pages (website.js). Nothing here knows what a page is
// for.
//
// A page's earlier versions are in pages/.versions/<page>/<date and time>/,
// each the page's files as hard links: they take no room until a file is
// replaced, and nothing here ever writes into a file in place.
'use strict';
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { PassThrough } = require('stream');
const { pipeline } = require('stream/promises');

const NAME = /^[a-z0-9][a-z0-9-]{0,39}$/;
const PART = /^[A-Za-z0-9_.-]+$/; // one part of a file's path, once decoded
const MAX_FOLDERS = 5;
const MAX_PATH = 200;
const KEYS = '.keys.json'; // left by earlier software, when each page had a key
const VERSIONS = '.versions';
const MAKING = '.making'; // what is being made for a page, a folder each
const NEW_PREFIX = '.new-'; // a version, or a page put back, not yet whole
const VERSION = /^(\d{4}(?:-\d\d){5})(?:-(\d+))?$/;
const MOST_VERSIONS = 10;
const QUIET = 5 * 60 * 1000; // changes closer together than this make one version
const REMOVED_FOR = 30 * 24 * 3600 * 1000; // how long a removed page is kept
const PART_PREFIX = '.part-';
const ABOUT_WITHIN = 16 * 1024; // bytes of index.html read for what the page is about
const MOST_ABOUT = 160; // characters
const MOST_READ = 48 * 1024; // bytes in a file read() gives: about what an agent can take in at once
const MOST_DATA = 1024 * 1024; // bytes in a file change() reads, all at once

const TYPES = {
  html: 'text/html', htm: 'text/html', css: 'text/css', js: 'text/javascript', mjs: 'text/javascript',
  json: 'application/json', webmanifest: 'application/manifest+json', txt: 'text/plain', svg: 'image/svg+xml',
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif',
  ico: 'image/x-icon', woff2: 'font/woff2', mp4: 'video/mp4', webm: 'video/webm',
};

const MB = 1024 * 1024;
const GB = 1024 * MB;
function sizeText(bytes) {
  if (bytes < MB) return Math.ceil(bytes / 1024) + ' KB';
  return bytes >= GB ? Math.round((bytes / GB) * 10) / 10 + ' GB' : Math.round(bytes / MB) + ' MB';
}

// `options`: { root, config, hostname (default the box's), readAddress() ->
//   the box's IPv4 address or null, freeBytes() -> bytes free on the card,
//   log, changed(name) -> told after a page's files change,
//   designsDir (default: beside this file, as setup puts them, or the repo's),
//   now() -> Date, rename(from, to) (default fs's) }
function createPages(options) {
  const root = options.root;
  const config = options.config;
  const limits = config.pages;
  const port = config.box.pagesPort;
  const log = options.log || (() => {});
  const changed = options.changed || (() => {});
  const hostname = () => options.hostname || os.hostname();
  const now = options.now || (() => new Date());
  const rename = options.rename || ((from, to) => fs.renameSync(from, to));
  const versionsRoot = path.join(root, VERSIONS);
  const lastChange = new Map(); // page -> when it last changed, in ms, since the box started
  let arriving = 0; // bytes of the saves under way, not yet all on the card
  const saving = new Map(); // folder -> how many saves into it are under way

  const pageDir = (name) => path.join(root, name);
  const exists = (name) => NAME.test(name) && fs.existsSync(pageDir(name)) && fs.statSync(pageDir(name)).isDirectory();
  const portText = port === 80 ? '' : ':' + port;
  function addresses(name) {
    const ip = options.readAddress ? options.readAddress() : null;
    return {
      address: 'http://' + hostname() + '.local' + portText + '/' + name + '/',
      ipAddress: ip ? 'http://' + ip + portText + '/' + name + '/' : null,
    };
  }

  // ---- Earlier versions ----
  const versionsDir = (name) => path.join(versionsRoot, name);
  const parts = (version) => { const m = VERSION.exec(version); return [m[1], Number(m[2] || 1)]; };
  const byAge = (a, b) => {
    const [timeA, nA] = parts(a), [timeB, nB] = parts(b);
    return timeA < timeB ? -1 : timeA > timeB ? 1 : nA - nB;
  };
  // The names under a folder; none when it isn't there.
  const namesIn = (dir) => { try { return fs.readdirSync(dir); } catch (e) { return []; } };
  // A page's versions, newest first. The page may be gone.
  const versionsOf = (name) => namesIn(versionsDir(name)).filter((v) => VERSION.test(v)).sort(byAge).reverse();

  // The next version's name: the box's time, or, when that isn't after the
  // newest one's (the clock went back), the newest one's and the next number.
  function nextVersion(name) {
    const t = now();
    const two = (n) => String(n).padStart(2, '0');
    const time = [t.getFullYear(), two(t.getMonth() + 1), two(t.getDate()), two(t.getHours()), two(t.getMinutes()), two(t.getSeconds())].join('-');
    const [newest] = versionsOf(name);
    if (!newest || parts(newest)[0] < time) return time;
    const [last, n] = parts(newest);
    return last + '-' + (n + 1);
  }

  // The finished files of a folder as hard links in a new folder beside the
  // versions, which it returns.
  function linked(from) {
    const to = path.join(versionsRoot, NEW_PREFIX + crypto.randomBytes(6).toString('hex'));
    try {
      fs.mkdirSync(to, { recursive: true });
      for (const f of allFilesOf(from)) {
        fs.mkdirSync(path.dirname(path.join(to, f.path)), { recursive: true });
        fs.linkSync(path.join(from, f.path), path.join(to, f.path));
      }
    } catch (e) {
      clear(to);
      throw e;
    }
    return to;
  }
  // Deletes a folder; what can't be deleted is logged, never fatal.
  function clear(dir) {
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { log("WARNING: Pages: couldn't clear " + path.basename(dir) + ': ' + e.message); }
  }
  // Moves a folder to be the page's newest version, and returns its name.
  function moveToVersions(name, dir) {
    const version = nextVersion(name);
    fs.mkdirSync(versionsDir(name), { recursive: true });
    rename(dir, path.join(versionsDir(name), version));
    return version;
  }
  // All but the ten newest go, though never one in `keep`.
  function dropOldest(name, keep) {
    for (const v of versionsOf(name).slice(MOST_VERSIONS)) if (!keep.includes(v)) clear(path.join(versionsDir(name), v));
  }

  // Before a page's files change: keeps it as it is, unless it changed in the
  // last five minutes, or even then with `always`, for when a file is to go.
  // A failure doesn't stop the change: a page that can't be changed is worse
  // than one that can't be undone. Answers whether a version has it as it is.
  function keep(name, always = false) {
    const last = lastChange.get(name);
    const quiet = last === undefined ? Infinity : now().getTime() - last;
    touched(name);
    if (!always && quiet >= 0 && quiet <= QUIET) return false;
    let copy = null;
    try {
      if (!allFilesOf(pageDir(name)).length) return true;
      copy = linked(pageDir(name));
      dropOldest(name, [moveToVersions(name, copy)]);
      return true;
    } catch (e) {
      if (copy) clear(copy);
      log("WARNING: Pages: couldn't keep the earlier " + name + ': ' + e.message);
      return false;
    }
  }
  const touched = (name) => lastChange.set(name, now().getTime());

  function versions(name) {
    if (typeof name !== 'string' || !name) return badRequest();
    return answer(200, (NAME.test(name) ? versionsOf(name) : []).map((version) =>
      ({ version, bytes: bytesIn(path.join(versionsDir(name), version)) })));
  }

  // Makes the page exactly one of its versions, keeping it first as it is. A
  // removed page comes back the same way. If the box stops between the two
  // renames, the page shows as removed, and its newest version is what it was.
  function restore(name, version) {
    if (typeof name !== 'string' || !name || typeof version !== 'string' || !version) return badRequest();
    if (!NAME.test(name) || !versionsOf(name).includes(version)) return notFound();
    const page = pageDir(name);
    let copy = null;
    let kept = null;
    let empty = false;
    try {
      copy = linked(path.join(versionsDir(name), version));
      empty = exists(name) && !allFilesOf(page).length;
      if (exists(name)) {
        if (!empty) kept = moveToVersions(name, page);
        else fs.rmSync(page, { recursive: true, force: true });
      }
      rename(copy, page);
    } catch (e) {
      if (copy) clear(copy);
      if (kept) rename(path.join(versionsDir(name), kept), page);
      if (empty) fs.mkdirSync(page, { recursive: true });
      return cantKeep(name, e);
    }
    dropOldest(name, [version, kept]);
    touched(name);
    log('Pages: put ' + name + ' back to ' + version);
    changed(name);
    return answer(200, { message: 'Put ' + name + ' back to ' + version + '.' });
  }
  function cantKeep(name, e) {
    log("ERROR: Pages: couldn't keep " + name + ': ' + e.message);
    return answer(500, { error: "The box couldn't keep " + name + ' as it is, so nothing was changed.' });
  }

  // When a page was removed is its versions folder's modified time.
  const removedAt = (name) => fs.statSync(versionsDir(name)).mtimeMs;
  const gone = () => namesIn(versionsRoot).filter((name) => NAME.test(name) && !exists(name) && versionsOf(name).length);
  const tooOld = (name) => now().getTime() - removedAt(name) > REMOVED_FOR;

  // The pages removed in the last 30 days, each with its newest version.
  function removed() {
    return gone().filter((name) => !tooOld(name)).sort().map((name) => ({ name, version: versionsOf(name)[0] }));
  }
  // Deletes the versions of pages removed longer ago: at start, and daily.
  function forget() {
    for (const name of gone().filter(tooOld)) {
      clear(versionsDir(name));
      log('Pages: deleted ' + name + ', removed over 30 days ago');
    }
  }

  // Whether `bytes` more would fit on the card with `keepFree` left, deleting
  // earlier versions if need be. Deletes nothing.
  function hasRoom(bytes, keepFree) {
    const short = shortBy(bytes, keepFree);
    return short <= 0 || held().bytes >= short;
  }
  // The same, and makes that room: the oldest versions go until they fit, but
  // not those that would free nothing, and a removed page's newest, the only
  // copy of it, after the rest. When all of them wouldn't be enough, none go.
  function makeRoom(bytes, keepFree) {
    if (shortBy(bytes, keepFree) <= 0) return true;
    if (!hasRoom(bytes, keepFree)) return false;
    const last = (v) => (!exists(v.name) && versionsOf(v.name)[0] === v.version ? 1 : 0);
    const queue = held().versions.map((v) => Object.assign(v, { last: last(v) }))
      .sort((a, b) => a.last - b.last || byAge(a.version, b.version));
    const from = new Set();
    while (queue.length && shortBy(bytes, keepFree) > 0) {
      const { name, version } = queue.shift();
      // The folder's time says when a page was removed: it stays.
      const { atime, mtime } = fs.statSync(versionsDir(name));
      clear(path.join(versionsDir(name), version));
      fs.utimesSync(versionsDir(name), atime, mtime);
      from.add(name);
    }
    log('Pages: removed earlier versions to make room, from ' + [...from].sort().join(', '));
    return shortBy(bytes, keepFree) <= 0;
  }
  const shortBy = (bytes, keepFree) => (options.freeBytes ? keepFree + arriving + bytes - options.freeBytes() : 0);
  // What only versions hold, files whose every link is in one: how many bytes,
  // and which versions hold any of it.
  function held() {
    const files = new Map(); // inode -> { left: links outside the versions, bytes, versions }
    for (const name of namesIn(versionsRoot).filter((n) => NAME.test(n))) {
      for (const version of versionsOf(name)) {
        const dir = path.join(versionsDir(name), version);
        for (const f of filesOf(dir)) {
          const stat = fs.statSync(path.join(dir, f.path));
          const file = files.get(stat.ino) || { left: stat.nlink, bytes: stat.size, versions: [] };
          file.left--;
          file.versions.push(name + '/' + version);
          files.set(stat.ino, file);
        }
      }
    }
    const theirs = [...files.values()].filter((f) => f.left === 0 && f.bytes > 0);
    return {
      bytes: theirs.reduce((sum, f) => sum + f.bytes, 0),
      versions: [...new Set(theirs.flatMap((f) => f.versions))].map((v) => ({ name: v.split('/')[0], version: v.split('/')[1] })),
    };
  }

  // ---- The box's website: make, list, remove ----
  // `files`, for a page that starts with some: [{ path, from (a file to copy)
  // or text }]. They are all there before the page is.
  function make(name, files = []) {
    if (typeof name !== 'string' || !NAME.test(name)) {
      return answer(400, { error: 'A page name is 1 to 40 lowercase letters, digits and dashes.' });
    }
    if (exists(name)) return answer(409, { error: "There's already a page called " + name + '.' });
    if (files.length) {
      const bytes = files.reduce((n, f) => n + (f.from ? fs.statSync(f.from).size : Buffer.byteLength(f.text)), 0);
      if (!makeRoom(bytes, limits.keepFreeBytes)) return noRoom(name);
      const copy = path.join(versionsRoot, NEW_PREFIX + crypto.randomBytes(6).toString('hex'));
      try {
        for (const f of files) {
          const to = path.join(copy, f.path);
          fs.mkdirSync(path.dirname(to), { recursive: true });
          if (f.from) fs.copyFileSync(f.from, to); else fs.writeFileSync(to, f.text);
        }
        rename(copy, pageDir(name));
      } catch (e) {
        clear(copy);
        return cantSave(name, e);
      }
    } else fs.mkdirSync(pageDir(name), { recursive: true });
    log('Pages: made ' + name);
    if (files.length) changed(name); // a filter may show it already
    return answer(201, Object.assign({ name }, addresses(name)));
  }

  // The whole folder becomes a version, so the page can be brought back.
  function remove(name) {
    if (typeof name !== 'string' || !name) return badRequest();
    if (!exists(name)) return notFound();
    try {
      if (allFilesOf(pageDir(name)).length) dropOldest(name, [moveToVersions(name, pageDir(name))]);
      else fs.rmSync(pageDir(name), { recursive: true, force: true });
    } catch (e) { return cantKeep(name, e); }
    try { if (fs.existsSync(versionsDir(name))) fs.utimesSync(versionsDir(name), now(), now()); } catch (e) {
      log("WARNING: Pages: couldn't note when " + name + ' was removed: ' + e.message);
    }
    lastChange.delete(name);
    log('Pages: removed ' + name);
    changed(name);
    return answer(200, { message: 'Removed the page ' + name + '.' });
  }

  // The finished files of a page's folder, or a version's, as { path, bytes },
  // in path order. A folder that can't be read counts as empty, except with
  // `strict`: then it throws, for what would otherwise lose files.
  function filesOf(folder, strict = false) {
    const out = [];
    const walk = (dir, rel) => {
      let entries;
      try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) {
        if (strict) throw e;
        return;
      }
      for (const e of entries) {
        if (e.name.startsWith('.')) continue;
        if (e.isDirectory()) walk(path.join(dir, e.name), rel + e.name + '/');
        else if (e.isFile()) out.push({ path: rel + e.name, bytes: fs.statSync(path.join(dir, e.name)).size });
      }
    };
    walk(folder, '');
    return out.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  }

  const allFilesOf = (folder) => filesOf(folder, true);
  const bytesIn = (folder) => filesOf(folder).reduce((n, f) => n + f.bytes, 0);
  function list() {
    let names = [];
    try { names = fs.readdirSync(root); } catch (e) {
      if (e.code !== 'ENOENT') log("WARNING: Pages: couldn't list the pages: " + e.message); // no folder: none made yet
    }
    return names.filter(exists).sort().map((name) => {
      const about = aboutOf(pageDir(name));
      return Object.assign({ name }, addresses(name), { bytes: bytesIn(pageDir(name)) }, about ? { about } : {}, formOf(name) ? { form: true } : {});
    });
  }

  // ---- The pages server ----

  // A file's path in a page, from the raw request's parts after the page's
  // name; null when it breaks the rule (see the hosted-pages spec).
  function filePath(parts) {
    const decoded = [];
    for (const raw of parts) {
      let p;
      try { p = decodeURIComponent(raw); } catch (e) { return null; }
      if (!p || p.startsWith('.') || !PART.test(p)) return null;
      decoded.push(p);
    }
    if (!decoded.length || decoded.length - 1 > MAX_FOLDERS) return null;
    const rel = decoded.join('/');
    return rel.length > MAX_PATH ? null : rel;
  }
  // The file's full path, only if it is inside the page's folder.
  function inside(name, rel) {
    const dir = path.resolve(pageDir(name));
    const full = path.resolve(dir, rel);
    return full.startsWith(dir + path.sep) ? full : null;
  }

  // One request to the pages server, before its body is read: a response
  // (with `file`, its path, in place of a body for a page's file), or
  // { receive: { page, path, length } } for a save to go on. A removal is
  // done here. OPTIONS is refused like any other method.
  function route(method, rawUrl, headers = {}) {
    const rawPath = String(rawUrl).split('?')[0].split('#')[0];
    if (!['GET', 'HEAD', 'PUT', 'DELETE'].includes(method)) return { response: answer(405, { error: 'Not allowed.' }) };
    if (!rawPath.startsWith('/')) return { response: notFound() };
    const parts = rawPath.slice(1).split('/');
    const name = parts[0];
    if (!exists(name)) return { response: notFound() };
    if (parts.length === 1) {
      return { response: method === 'GET' || method === 'HEAD'
        ? { status: 301, type: 'text/plain', body: '', headers: Object.assign(baseHeaders(), { Location: '/' + name + '/' }) }
        : notFound() };
    }
    let rest = parts.slice(1);
    if (method === 'GET' || method === 'HEAD') {
      if (rest.length === 1 && rest[0] === '.files') return { response: answer(200, filesOf(pageDir(name))) };
      if (rest[rest.length - 1] === '') rest = rest.slice(0, -1).concat(['index.html']);
      const rel = filePath(rest);
      const full = rel && inside(name, rel);
      if (!full) return { response: notFound() };
      let stat;
      try { stat = fs.statSync(full); } catch (e) { return { response: notFound() }; }
      if (!stat.isFile()) return { response: notFound() };
      return { response: { status: 200, type: typeOf(rel), file: full, headers: Object.assign(baseHeaders(), { ETag: tagOf(stat) }) } };
    }
    // A save or removal.
    if (!fromOwnAddress(headers)) return { response: answer(403, { error: OWN_ADDRESS }) };
    const rel = filePath(rest);
    const full = rel && inside(name, rel);
    if (!full) return { response: answer(400, { error: 'Bad file name.' }) };
    let stat = null;
    try { stat = fs.statSync(full); } catch (e) { stat = null; }
    const only = { match: headers['if-match'], noneMatch: headers['if-none-match'] };
    if (outOfDate(full, only)) return { response: changedSince(rel) };
    if (method === 'DELETE') {
      if (!stat || !stat.isFile()) return { response: notFound() };
      keep(name);
      fs.unlinkSync(full);
      prune(name, path.dirname(full));
      changed(name);
      return { response: answer(200, { message: 'Removed ' + rel + '.' }) };
    }
    if (stat && !stat.isFile()) return { response: answer(400, { error: 'Bad file name.' }) };
    const length = Number(headers['content-length']);
    if (headers['content-length'] === undefined || !Number.isInteger(length) || length < 0) {
      return { response: answer(411, { error: 'Send the length of the file.' }) };
    }
    if (length > limits.maxFileBytes) {
      return { response: answer(413, { error: 'Too big: one file on a page can be at most ' + sizeText(limits.maxFileBytes) + '.' }) };
    }
    if (!makeRoom(length, limits.keepFreeBytes)) {
      return { response: noRoom(rel) };
    }
    return { receive: { page: name, path: rel, length, only } };
  }

  // Saves the body of a save route() allowed: to a part file, renamed over
  // the file once all of it has arrived; nothing is left if it doesn't. The
  // page may have been removed or put back meanwhile: then the part file went
  // with its old folder, and the save is refused.
  async function receive({ page, path: rel, length, only = {}, stream }) {
    const full = inside(page, rel);
    const dir = path.dirname(full);
    const part = path.join(dir, PART_PREFIX + crypto.randomBytes(6).toString('hex') + '-' + path.basename(full));
    const drop = () => { try { fs.rmSync(part, { force: true }); } catch (e) { /* cleared at the next start */ } prune(page, dir); };
    // A removal meanwhile mustn't take away the folder the save is going to.
    saving.set(dir, (saving.get(dir) || 0) + 1);
    try {
      return await save();
    } finally {
      if (saving.get(dir) > 1) saving.set(dir, saving.get(dir) - 1);
      else saving.delete(dir);
    }

    async function save() {
    try { fs.mkdirSync(dir, { recursive: true }); } catch (e) {
      stream.resume();
      if (e.code === 'ENOTDIR' || e.code === 'EEXIST') return answer(400, { error: 'Bad file name.' }); // a file is in the way
      return cantSave(rel, e);
    }
    // The sender going away is expected; the box failing to write is not.
    // The body comes through `source`, so a failed write leaves the sender
    // connected, to be told why.
    let got = 0;
    let dropped = null;
    let failure = null;
    const source = new PassThrough();
    stream.on('error', (e) => { dropped = e; source.destroy(e); });
    stream.pipe(source);
    const out = fs.createWriteStream(part, { flags: 'wx' });
    out.on('error', (e) => { failure = e; });
    arriving += length;
    try {
      await pipeline(source, async function* count(source) {
        for await (const chunk of source) {
          got += chunk.length;
          if (got > length) throw (dropped = new Error('longer than it said'));
          yield chunk;
        }
      }, out);
    } catch (e) {
      got = -1;
    } finally {
      arriving -= length;
    }
    if (got !== length) {
      stream.unpipe(source);
      stream.resume();
      drop();
      if (failure && failure !== dropped && failure.syscall) return cantSave(rel, failure);
      return answer(400, { error: "The file didn't arrive whole: " + path.basename(rel) + '.' });
    }
    try {
      if (!exists(page)) { drop(); return notFound(); }
      if (outOfDate(full, only)) { drop(); return changedSince(rel); } // somebody saved it while this arrived
      keep(page);
      rename(part, full);
    } catch (e) {
      drop();
      return cantSave(rel, e);
    }
    changed(page);
    return answer(200, { message: 'Saved ' + rel + '.' });
    }
  }
  // A page's files, or with `file`, the exact text of that one, for an agent
  // that can't open the page's address.
  function read(name, file) {
    if (!name || !exists(name)) return answer(404, { error: "There's no page called " + (name || '') + '.' });
    if (file === null) return answer(200, { files: filesOf(pageDir(name)) });
    const rel = filePath(file.split('/'));
    const full = rel && inside(name, rel);
    if (!full) return answer(400, { error: 'Bad file name.' });
    let stat;
    try { stat = fs.statSync(full); } catch (e) { stat = null; }
    if (!stat || !stat.isFile()) return answer(404, { error: "There's no " + rel + ' on ' + name + '.' });
    if (stat.size > MOST_READ) {
      return answer(413, { error: rel + ' is too big to read this way: ' + sizeText(stat.size) + ', and at most ' + sizeText(MOST_READ) + '.', at: rel });
    }
    const text = textOf(fs.readFileSync(full));
    return text === null || text.includes('\0') ? answer(400, { error: rel + " isn't text.", at: rel }) : answer(200, { path: rel, text });
  }

  // Changes values in a page's JSON file: `changes` is [{ at: ['decaf',
  // 'grind'], was: 6.5, now: 7 }], with `was` left out where nothing is yet,
  // and `now` left out to only check. It all happens before any other
  // request is seen to, so nobody else's change is lost.
  function change(name, file, changes) {
    if (typeof name !== 'string' || !name || typeof file !== 'string') return badRequest();
    if (!exists(name)) return notFound();
    const rel = filePath(file.split('/'));
    const full = rel && inside(name, rel);
    if (!full) return answer(400, { error: 'Bad file name.' });
    let stat;
    try { stat = fs.statSync(full); } catch (e) { stat = null; }
    if (!stat || !stat.isFile()) return answer(404, { error: "There's no " + rel + ' on ' + name + '.' });
    if (stat.size > MOST_DATA) return tooBig(rel);
    let data;
    const was = textOf(fs.readFileSync(full));
    try { data = JSON.parse(was); } catch (e) { data = null; }
    if (data === null || typeof data !== 'object') return answer(400, { error: rel + " isn't JSON with values to change." });
    if (!keepsNumbers(was)) return answer(400, { error: rel + ' has a number too long to keep as it is. Save the whole file instead.' });
    let what;
    try { what = applyChanges(data, changes, rel); } catch (e) {
      if (!(e instanceof NoChange)) throw e;
      return answer(e.status, { error: e.message });
    }
    let text = null;
    try { text = JSON.stringify(data, null, 2) + '\n'; } catch (e) { /* too deep */ }
    if (text === null || Buffer.byteLength(text) > MOST_DATA) return tooBig(rel);
    if (!makeRoom(Buffer.byteLength(text), limits.keepFreeBytes)) return noRoom(rel);
    const part = path.join(path.dirname(full), PART_PREFIX + crypto.randomBytes(6).toString('hex') + '-' + path.basename(full));
    try {
      fs.writeFileSync(part, text, { flag: 'wx' });
      keep(name);
      rename(part, full);
    } catch (e) {
      try { fs.rmSync(part, { force: true }); } catch (e2) { /* cleared at the next start */ }
      return cantSave(rel, e);
    }
    changed(name);
    return answer(200, { message: 'Changed ' + what + ' in ' + rel + '.' });
  }

  // Puts a new file on a page, never over one that is there. With no bytes it
  // only says whether it could: null, or why not.
  function add(name, file, bytes = null) {
    if (typeof name !== 'string' || typeof file !== 'string') return badRequest();
    if (!exists(name)) return answer(404, { error: "There's no page called " + name + '.' });
    const rel = filePath(file.split('/'));
    const full = rel && inside(name, rel);
    if (!full) return answer(400, { error: 'Bad file name.' });
    if (fs.existsSync(full)) return answer(409, { error: "There's already a " + rel + ' on ' + name + '. Give the picture a new name.' });
    if (bytes === null) return null;
    if (!makeRoom(bytes.length, limits.keepFreeBytes)) return noRoom(rel);
    const part = path.join(path.dirname(full), PART_PREFIX + crypto.randomBytes(6).toString('hex') + '-' + path.basename(full));
    try {
      fs.mkdirSync(path.dirname(full), { recursive: true });
      fs.writeFileSync(part, bytes, { flag: 'wx' });
      keep(name);
      rename(part, full);
    } catch (e) {
      try { fs.rmSync(part, { force: true }); } catch (e2) { /* cleared at the next start */ }
      prune(name, path.dirname(full));
      if (e.code === 'ENOTDIR' || e.code === 'EEXIST') return answer(400, { error: 'Bad file name.' }); // a file is in the way
      return cantSave(rel, e);
    }
    changed(name);
    return answer(200, { message: 'Put ' + rel + ' on ' + name + '.' });
  }

  // Puts a file the box made on a page, never over one that is there, by
  // moving it. The page isn't loaded again: none of its files name it yet.
  function addFile(name, file, from) {
    const cant = add(name, file);
    if (cant) return cant;
    const full = inside(name, filePath(file.split('/')));
    try {
      fs.mkdirSync(path.dirname(full), { recursive: true });
      keep(name);
      rename(from, full);
    } catch (e) {
      prune(name, path.dirname(full));
      if (e.code === 'ENOTDIR' || e.code === 'EEXIST') return answer(400, { error: 'Bad file name.' });
      return cantSave(file, e);
    }
    return answer(200, { message: 'Put ' + file + ' on ' + name + '.' });
  }

  // A folder for what is being made for a page, on the same disk, to be
  // deleted by who asked. What is there when the box starts is cleared away.
  function workFolder() {
    const dir = path.join(root, MAKING, crypto.randomBytes(6).toString('hex'));
    fs.mkdirSync(dir, { recursive: true });
    return dir;
  }

  // Deletes such a folder. What can't be is cleared at the next start: the TV
  // must go on.
  function clearWork(dir) {
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { log("WARNING: Pages: couldn't clear away what was made: " + e.message); }
  }
  // Whether a page has the file, by its name.
  const hasFile = (name, file) => { const full = exists(name) && inside(name, file); return Boolean(full) && fs.existsSync(full); };

  // Changes a page all at once: `files` are new ones, [{ file, from }], moved
  // there; `data` is { <JSON file>: changes } as change() takes them, where a
  // file or a part of one that isn't there is made; `replaced` are files that
  // go after that, unless one of the page's JSON files still names them. The
  // page is kept first, always when a file is to go, and is as it was when
  // anything fails.
  function save(name, { files, data, replaced }) {
    if (!exists(name)) return answer(404, { error: "There's no page called " + name + '.' });
    const texts = [];
    for (const [file, changes] of Object.entries(data)) {
      const was = dataIn(name, file);
      if (was.refused) return was.refused;
      try { applyChanges(was.data, changes, file, true); } catch (e) {
        if (!(e instanceof NoChange)) throw e;
        return answer(e.status, { error: e.message });
      }
      const text = JSON.stringify(was.data, null, 2) + '\n';
      if (Buffer.byteLength(text) > MOST_DATA) return tooBig(file);
      texts.push({ full: inside(name, file), was: was.text, text });
    }
    for (const { file } of files) {
      const cant = add(name, file);
      if (cant) return cant;
    }
    if (!makeRoom(texts.reduce((n, t) => n + Buffer.byteLength(t.text), 0), limits.keepFreeBytes)) return noRoom(name);
    const undo = [];
    const parts = [];
    let kept = false;
    try {
      for (const t of texts) {
        t.part = path.join(path.dirname(t.full), PART_PREFIX + crypto.randomBytes(6).toString('hex') + '-' + path.basename(t.full));
        parts.push(t.part);
        fs.mkdirSync(path.dirname(t.full), { recursive: true });
        fs.writeFileSync(t.part, t.text, { flag: 'wx' });
      }
      kept = keep(name, replaced.length > 0);
      for (const { file, from } of files) {
        const full = inside(name, file);
        fs.mkdirSync(path.dirname(full), { recursive: true });
        undo.push(() => { fs.rmSync(full, { force: true }); prune(name, path.dirname(full)); });
        rename(from, full);
      }
      for (const t of texts) {
        undo.push(() => putBack(t));
        rename(t.part, t.full);
      }
    } catch (e) {
      for (const back of undo.reverse()) {
        try { back(); } catch (e2) { log("ERROR: Pages: couldn't put " + name + ' back as it was: ' + e2.message); }
      }
      for (const part of parts) fs.rmSync(part, { force: true });
      return cantSave(name, e);
    }
    if (kept) replaced.forEach((file) => dropUnnamed(name, file));
    changed(name);
    return answer(200, { message: 'Changed ' + name + '.' });
  }
  // A JSON file as it was before save(), whole at every moment.
  function putBack({ full, was, part }) {
    if (was === null) return fs.rmSync(full, { force: true });
    fs.writeFileSync(part, was);
    return fs.renameSync(part, full);
  }
  function dropUnnamed(name, file) {
    const rel = filePath(file.split('/'));
    const full = rel && inside(name, rel);
    if (!full) return;
    try {
      const named = filesOf(pageDir(name), true).some((f) => f.path.endsWith('.json') &&
        fs.readFileSync(path.join(pageDir(name), f.path), 'utf8').includes(JSON.stringify(path.basename(rel)).slice(1, -1)));
      if (named || !fs.existsSync(full)) return;
      fs.unlinkSync(full);
      prune(name, path.dirname(full));
    } catch (e) { log("WARNING: Pages: couldn't remove " + rel + ' from ' + name + ': ' + e.message); }
  }
  // One of a page's JSON files, to change: { text, data }, with no text and
  // nothing in it when it isn't there; or { refused }, an answer.
  function dataIn(name, file) {
    const full = inside(name, file);
    let text;
    try {
      if (fs.statSync(full).size > MOST_DATA) return { refused: tooBig(file) };
      text = textOf(fs.readFileSync(full));
    } catch (e) {
      if (e.code === 'ENOENT') return { text: null, data: {} };
      return { refused: cantSave(file, e) };
    }
    let data = null;
    try { data = JSON.parse(text); } catch (e) { /* not JSON */ }
    if (data === null || typeof data !== 'object' || Array.isArray(data) || !keepsNumbers(text)) {
      return { refused: answer(400, { error: file + " isn't JSON with values to change." }) };
    }
    return { text, data };
  }

  // A picture or video on a page, as { file, type, bytes }, or null.
  function picture(name, file) {
    const rel = exists(name) ? filePath(file.split('/')) : null;
    const full = rel && inside(name, rel);
    if (!full || !/^(image\/(jpeg|png|gif|webp)|video\/(mp4|webm))$/.test(typeOf(rel))) return null;
    try {
      const stat = fs.statSync(full);
      return stat.isFile() ? { file: full, type: typeOf(rel), bytes: stat.size } : null;
    } catch (e) { return null; }
  }

  // ---- Designs: what a new page can start from ----

  const designsDir = options.designsDir || [path.join(__dirname, 'pages'), path.join(__dirname, '..', 'pages')].find((d) => fs.existsSync(d));
  function readDesigns() {
    try { return JSON.parse(fs.readFileSync(path.join(designsDir, 'designs.json'), 'utf8')); } catch (e) {
      log("ERROR: Pages: couldn't read the designs: " + e.message);
      return {};
    }
  }
  const headOf = (dir) => startOf(path.join(dir, 'index.html'), ABOUT_WITHIN);
  const aboutOf = (dir) => aboutIn(headOf(dir));
  // What can be changed on a page by a form (page_form.js), as the design it
  // names in its index.html has it, or null.
  function formOf(name) {
    if (!exists(name)) return null;
    const named = metaIn(headOf(pageDir(name)), 'tvbox-form').trim();
    const all = named ? readDesigns() : {};
    return (has(all, named) && all[named].form) || null;
  }
  const designs = () => Object.entries(readDesigns()).map(([name, { parts }]) => ({ name, about: aboutOf(path.join(designsDir, name)), parts }));
  // { files (for make()), hideAddressCode }, or null when there is no such design.
  function design(name) {
    const all = readDesigns();
    if (typeof name !== 'string' || !has(all, name)) return null;
    const { hideAddressCode = false, starts = {} } = all[name];
    const dir = path.join(designsDir, name);
    return {
      hideAddressCode,
      files: [...allFilesOf(dir).map((f) => ({ path: f.path, from: path.join(dir, f.path) })),
        ...Object.entries(starts).map(([file, data]) => ({ path: file, text: JSON.stringify(data, null, 2) + '\n' }))],
    };
  }
  // The page's address for the box itself to open: by number, so a code it
  // makes of its own address works on any phone.
  const ownAddress = (name) => (exists(name) ? addresses(name).ipAddress || 'http://127.0.0.1' + portText + '/' + name + '/' : null);

  function tooBig(rel) {
    return answer(413, { error: rel + ' is too big to change this way: at most ' + sizeText(MOST_DATA) + ', with each value on its own line. Save the whole file instead.' });
  }
  function noRoom(rel) {
    return answer(507, { error: 'Not enough room on the box for ' + path.basename(rel) + ': ' + sizeText(limits.keepFreeBytes) + ' must stay free.' });
  }
  function changedSince(rel) {
    return answer(412, { error: rel + ' changed since you read it. Nothing was done: read it again.' });
  }
  function cantSave(rel, e) {
    log("ERROR: Pages: couldn't save " + rel + ': ' + e.message);
    return answer(500, { error: "The box couldn't save " + path.basename(rel) + '.' });
  }

  // Removes the folders inside a page that are left empty, up to (never
  // including) the page's own folder.
  function prune(name, from) {
    const top = path.resolve(pageDir(name));
    let dir = path.resolve(from);
    const busy = (d) => [...saving.keys()].some((s) => s === d || s.startsWith(d + path.sep));
    while (dir.startsWith(top + path.sep) && !busy(dir)) {
      try {
        if (fs.readdirSync(dir).length) return;
        fs.rmdirSync(dir);
      } catch (e) { return; }
      dir = path.dirname(dir);
    }
  }

  // What was left half done when the box stopped, and the keys earlier
  // software kept. One that can't be removed is logged, never fatal: the TV
  // must still start.
  function clearLeftovers() {
    const drop = (p) => {
      try { fs.rmSync(p, { force: true }); } catch (e) { log("WARNING: Pages: couldn't clear a leftover: " + e.message); }
    };
    const walk = (dir) => {
      let entries;
      try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return; }
      for (const e of entries) {
        const p = path.join(dir, e.name);
        if (e.isDirectory() && ((dir === versionsRoot && e.name.startsWith(NEW_PREFIX)) || (dir === root && e.name === MAKING))) clear(p);
        else if (e.isDirectory()) walk(p);
        else if (e.name.startsWith(PART_PREFIX) || (dir === root && (e.name === KEYS || e.name.startsWith(KEYS + '.')))) drop(p);
      }
    };
    walk(root);
  }

  return { make, list, remove, versions, restore, removed, forget, hasRoom, makeRoom, route, receive, read, change, add, addFile, save, dataIn, workFolder, clearWork, hasFile, picture, designs, design, formOf, ownAddress, clearLeftovers };
}

// ---- Whether a file is still as it was read ----
// A file's ETag: a save always makes a new file, so it is different after
// every one, whatever was saved.
const tagOf = (stat) => '"' + [stat.ino, stat.size, Math.round(stat.mtimeMs * 1000)].map((n) => n.toString(36)).join('-') + '"';
// Whether a save or removal asked to be done only to the file as it was read
// (`match`, from If-Match) or only if there is none (`noneMatch`, from
// If-None-Match: *), and that isn't so.
function outOfDate(full, { match, noneMatch }) {
  if (match === undefined && noneMatch === undefined) return false;
  let tag = null;
  try { tag = tagOf(fs.statSync(full)); } catch (e) { /* no such file */ }
  const names = (header) => tag !== null && header.split(',').some((t) => t.trim() === '*' || t.trim() === tag);
  return (match !== undefined && !names(match)) || (noneMatch !== undefined && names(noneMatch));
}

// ---- Changing a value ----
// What change() refuses, with its status.
class NoChange extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const isValue = (v) => typeof v === 'string' || typeof v === 'boolean' || Number.isFinite(v);
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
// Whether every number in this JSON is still the same once read and written:
// a very long one is rounded, and a very large one lost.
function keepsNumbers(json) {
  const numbers = json.replace(/"(?:\\.|[^"\\])*"/g, '""').match(/-?\d[\d.eE+-]*/g) || [];
  return numbers.every((text) => {
    const n = Number(text);
    const digits = text.replace(/[eE].*/, '').replace(/[-.]/g, '').replace(/^0+/, '');
    return Number.isFinite(n) && (n !== 0 || !digits) && (digits.length <= 15 || String(n) === text);
  });
}
// A value as said to whoever asked: a long one is cut.
function said(value) {
  const text = JSON.stringify(value);
  return text.length > 80 ? text.slice(0, 80) + '…' : text;
}

// Checks every one of `changes` against `data`, then makes them in it, and
// says what changed: `decaf.grind to 7`. With `making`, what would hold a
// value and isn't there is made.
function applyChanges(data, changes, file, making = false) {
  if (!Array.isArray(changes) || !changes.length) throw new NoChange(400, 'Say what to change.');
  if (making) for (const c of changes) if (has(c, 'now')) makeHolders(data, c.at);
  const places = changes.filter((c) => !making || has(c, 'was') || has(c, 'now')).map((c) => {
    const at = c && c.at;
    if (!Array.isArray(at) || !at.length || !at.every((k) => typeof k === 'string' && k !== '__proto__')) {
      throw new NoChange(400, 'Say where each value is, as a list of names.');
    }
    if ((has(c, 'was') && c.was !== null && !isValue(c.was)) || (has(c, 'now') && !isValue(c.now))) {
      throw new NoChange(400, 'Only text, a number, true or false can be changed this way. Save the whole file for anything else.');
    }
    return { at, holder: holderOf(data, at, file), key: at[at.length - 1], change: c };
  });
  if (new Set(places.map(({ at }) => JSON.stringify(at))).size < places.length) throw new NoChange(400, 'Change each value once.');
  for (const { at, holder, key, change } of places) {
    const there = has(holder, key);
    if (there === has(change, 'was') && (!there || holder[key] === change.was)) continue;
    throw new NoChange(409, at.join('.') + ' in ' + file + (there ? ' is ' + said(holder[key]) + ' now, not ' +
      (has(change, 'was') ? said(change.was) : 'left out') : " isn't there now") + '. Nothing was changed: read the file again.');
  }
  const made = places.filter(({ change }) => has(change, 'now'));
  if (!made.length) throw new NoChange(400, 'Say what at least one value should be now.');
  for (const { holder, key, change } of made) holder[key] = change.now;
  return made.map(({ at, change }) => at.join('.') + ' to ' + said(change.now)).join(' and ');
}
function makeHolders(data, at) {
  let holder = data;
  for (const key of at.slice(0, -1)) {
    if (!has(holder, key) || holder[key] === null) holder[key] = {};
    holder = holder[key];
    if (holder === null || typeof holder !== 'object') return; // holderOf refuses it
  }
}
// What holds the value at `at`. A list takes only the places it has.
function holderOf(data, at, file) {
  let holder = data;
  for (const [i, key] of at.entries()) {
    const holds = holder !== null && typeof holder === 'object';
    if (!holds || (Array.isArray(holder) && !(/^\d+$/.test(key) && has(holder, key))) || (i < at.length - 1 && !has(holder, key))) {
      throw new NoChange(409, "There's no " + at.join('.') + ' in ' + file + '. Nothing was changed: read the file again.');
    }
    if (i < at.length - 1) holder = holder[key];
  }
  return holder;
}

// Bytes as text, with nothing in them altered; null when they aren't UTF-8.
function textOf(bytes) {
  try { return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes); } catch (e) { return null; }
}

// The first `most` bytes of a file as text; '' when it can't be read.
function startOf(file, most) {
  let fd = null;
  try {
    fd = fs.openSync(file, 'r');
    const bytes = Buffer.alloc(most);
    return bytes.toString('utf8', 0, fs.readSync(fd, bytes, 0, most, 0));
  } catch (e) {
    return '';
  } finally {
    if (fd !== null) fs.closeSync(fd);
  }
}

// What a page says it is about: its <meta name="description">, on one line
// and cut short; '' when it has none. Anyone on the Wi-Fi can have written it.
function aboutIn(html) {
  const letters = Array.from(oneLine(decoded(metaIn(html, 'description'))));
  return letters.length > MOST_ABOUT ? letters.slice(0, MOST_ABOUT - 1).join('') + '…' : letters.join('');
}
// The content of a page's first <meta> of that name, as written, or ''.
function metaIn(html, called) {
  for (const [tag] of html.matchAll(MARKUP)) {
    if (!/^<meta/i.test(tag)) continue;
    const says = {};
    for (const [, name, ...values] of tag.slice(5).matchAll(/([^\s=<>"'/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'<>]+)))?/g)) {
      says[name.toLowerCase()] = values.find((v) => v !== undefined) || '';
    }
    if ((says.name || '').toLowerCase() === called) return says.content || '';
  }
  return '';
}
// A comment, an element whose insides aren't the page's own tags, or a <meta>.
const MARKUP = /<!--(?:-?>|[\s\S]*?(?:--!?>|$))|<(script|style|title|template)\b[\s\S]*?(?:<\/\1\s*>|$)|<meta\s(?:[^<>"']|"[^"]*"|'[^']*')*>/gi;
// The commonest; any other is left as it is written.
const LETTERS = {
  lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', amp: '&', ndash: '–', mdash: '—', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', hellip: '…',
  middot: '·', bull: '•', deg: '°', copy: '©', pound: '£', euro: '€', eacute: 'é', Eacute: 'É', egrave: 'è', agrave: 'à', ccedil: 'ç', ntilde: 'ñ', ouml: 'ö', uuml: 'ü',
};
const decoded = (html) => html.replace(/&(?:#(\d+)|#x([\da-f]+)|([a-z]+));/gi, (all, ten, sixteen, name) => {
  if (name) return Object.hasOwn(LETTERS, name) ? LETTERS[name] : all;
  const code = ten ? parseInt(ten, 10) : parseInt(sixteen, 16);
  return code <= 0x10ffff ? String.fromCodePoint(code) : all;
});
// Without what can't be seen, such as marks that turn the text round, but with
// the two that join emoji and the letters of some languages.
const oneLine = (words) => words.replace(/(?![\u200c\u200d])\p{Cf}/gu, '').replace(/(?:\s|(?![\u200c\u200d])\p{C})+/gu, ' ').trim();

// Whether a request that changes something was sent by the box's own address,
// for the pages server and the website. A browser says in Origin which page
// sent it, and in Host which name it looked up: another website's page fails
// the first, and one whose own name was pointed at the box fails the second,
// as none of these kinds of name can be had by a stranger. A request with no
// Origin (curl, an agent) needs only the Host.
const OWN_ADDRESS = 'Open the box by its own address to change it.';
const OWN_NAME = /^([^.]+|.+\.(local|lan|localdomain|home|home\.arpa|internal))$/;
function fromOwnAddress(headers) {
  const m = /^(\[[0-9a-f:.]+\]|[a-z0-9_.-]+)(:\d+)?$/i.exec((headers && headers.host) || '');
  if (!m) return false;
  const name = m[1].toLowerCase().replace(/\.$/, '');
  if (!name.startsWith('[') && !/^\d{1,3}(\.\d{1,3}){3}$/.test(name) && !OWN_NAME.test(name)) return false;
  const { origin } = headers;
  if (origin === undefined) return true;
  try {
    const from = new URL(origin);
    return from.protocol === 'http:' && from.host === new URL('http://' + headers.host).host;
  } catch (e) { return false; }
}

function baseHeaders() {
  // No other site may show a page in a frame and have someone tap in it.
  return { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'SAMEORIGIN' };
}
function answer(status, value) {
  return { status, type: 'application/json', body: JSON.stringify(value), headers: baseHeaders() };
}
function notFound() { return answer(404, { error: 'Not found.' }); }
function badRequest() { return answer(400, { error: 'Bad request.' }); }
function typeOf(rel) {
  const ext = rel.includes('.') ? rel.split('.').pop().toLowerCase() : '';
  return TYPES[ext] || 'application/octet-stream';
}

module.exports = { createPages, fromOwnAddress, OWN_ADDRESS };
