// Pages the box hosts: each a named folder of files in ~/video-scheduler/pages,
// served at http://<box>.local:8090/<page>/ (config.box.pagesPort). Anyone on
// the Wi-Fi can read a page; only the holder of its key can save or remove
// its files (PUT and DELETE, with the key in X-Page-Key), get a new key or
// remove the page. The box's website makes and lists pages (website.js).
// Nothing here knows what a page is for. A lost key is replaced on the box:
//   node /opt/tvbox/pages.js new-key <page>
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
const KEYS = '.keys.json';
const PART_PREFIX = '.part-';

const TYPES = {
  html: 'text/html', htm: 'text/html', css: 'text/css', js: 'text/javascript', mjs: 'text/javascript',
  json: 'application/json', webmanifest: 'application/manifest+json', txt: 'text/plain', svg: 'image/svg+xml',
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif',
  ico: 'image/x-icon', woff2: 'font/woff2',
};

const MB = 1024 * 1024;
const GB = 1024 * MB;
function sizeText(bytes) {
  return bytes >= GB ? Math.round((bytes / GB) * 10) / 10 + ' GB' : Math.round(bytes / MB) + ' MB';
}

// `options`: { root, config, hostname (default the box's), readAddress() ->
//   the box's IPv4 address or null, freeBytes() -> bytes free on the card,
//   log, changed(name) -> told after a page's files change }
function createPages(options) {
  const root = options.root;
  const config = options.config;
  const limits = config.pages;
  const port = config.box.pagesPort;
  const log = options.log || (() => {});
  const changed = options.changed || (() => {});
  const hostname = () => options.hostname || os.hostname();
  const keysFile = path.join(root, KEYS);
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

  // ---- Keys: only their hashes are kept ----
  const hash = (key) => crypto.createHash('sha256').update(String(key)).digest('hex');
  // Only a missing file means no keys: a file that can't be read must not
  // be written over, or every page would lose its key.
  function readKeys() {
    let text;
    try { text = fs.readFileSync(keysFile, 'utf8'); } catch (e) {
      if (e.code === 'ENOENT') return {};
      throw e;
    }
    return JSON.parse(text);
  }
  function writeKeys(keys) {
    fs.mkdirSync(root, { recursive: true });
    const tmp = keysFile + '.' + crypto.randomBytes(6).toString('hex');
    fs.writeFileSync(tmp, JSON.stringify(keys, null, 2) + '\n');
    fs.renameSync(tmp, keysFile);
  }
  function giveKey(name) {
    const key = crypto.randomBytes(32).toString('base64url');
    const keys = readKeys();
    keys[name] = hash(key);
    writeKeys(keys);
    return key;
  }
  function keyFits(name, key) {
    const kept = readKeys()[name];
    if (typeof kept !== 'string' || typeof key !== 'string' || !key) return false;
    const a = Buffer.from(hash(key), 'hex');
    const b = Buffer.from(kept, 'hex');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }

  // ---- The box's website: make, list, new key, remove ----
  function make(name) {
    if (typeof name !== 'string' || !NAME.test(name)) {
      return answer(400, { error: 'A page name is 1 to 40 lowercase letters, digits and dashes.' });
    }
    if (exists(name)) return answer(409, { error: "There's already a page called " + name + '.' });
    fs.mkdirSync(pageDir(name), { recursive: true });
    let key;
    try { key = giveKey(name); } catch (e) {
      fs.rmSync(pageDir(name), { recursive: true, force: true }); // no page without a key
      throw e;
    }
    log('Pages: made ' + name);
    return answer(201, Object.assign({ name }, addresses(name), { key }));
  }

  // A new key for a page, in exchange for its key now.
  function newKey(name, oldKey) {
    if (typeof name !== 'string' || !exists(name)) return notFound();
    if (!keyFits(name, oldKey)) return wrongKey(name);
    return resetKey(name);
  }
  // The same with no key, for a lost one: only from the box itself (see the end).
  function resetKey(name) {
    if (!exists(name)) return notFound();
    const key = giveKey(name);
    log('Pages: new key for ' + name);
    return answer(200, Object.assign({ name }, addresses(name), { key }));
  }

  function remove(name, key) {
    if (typeof name !== 'string' || !exists(name)) return notFound();
    if (!keyFits(name, key)) return wrongKey(name);
    fs.rmSync(pageDir(name), { recursive: true, force: true });
    const keys = readKeys();
    delete keys[name];
    writeKeys(keys);
    log('Pages: removed ' + name);
    changed(name);
    return answer(200, { message: 'Removed the page ' + name + '.' });
  }

  // A page's finished files, as { path, bytes }, in path order.
  function filesOf(name) {
    const out = [];
    const walk = (dir, rel) => {
      let entries;
      try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return; }
      for (const e of entries) {
        if (e.name.startsWith('.')) continue;
        if (e.isDirectory()) walk(path.join(dir, e.name), rel + e.name + '/');
        else if (e.isFile()) out.push({ path: rel + e.name, bytes: fs.statSync(path.join(dir, e.name)).size });
      }
    };
    walk(pageDir(name), '');
    return out.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  }

  function list() {
    let names;
    try { names = fs.readdirSync(root); } catch (e) { names = []; }
    return names.filter(exists).sort().map((name) =>
      Object.assign({ name }, addresses(name), { bytes: filesOf(name).reduce((n, f) => n + f.bytes, 0) }));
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
  // { receive: { page, path, length, key } } for a save to go on. A removal
  // is done here. OPTIONS is refused like any other method, so a browser
  // never lets another site's script send a key.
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
      if (rest.length === 1 && rest[0] === '.files') return { response: answer(200, filesOf(name)) };
      if (rest[rest.length - 1] === '') rest = rest.slice(0, -1).concat(['index.html']);
      const rel = filePath(rest);
      const full = rel && inside(name, rel);
      if (!full) return { response: notFound() };
      let stat;
      try { stat = fs.statSync(full); } catch (e) { return { response: notFound() }; }
      if (!stat.isFile()) return { response: notFound() };
      return { response: { status: 200, type: typeOf(rel), file: full, headers: baseHeaders() } };
    }
    // A save or removal.
    const rel = filePath(rest);
    const full = rel && inside(name, rel);
    if (!full) return { response: answer(400, { error: 'Bad file name.' }) };
    if (!keyFits(name, headers['x-page-key'])) {
      return { response: wrongKey(name) };
    }
    let stat = null;
    try { stat = fs.statSync(full); } catch (e) { stat = null; }
    if (method === 'DELETE') {
      if (!stat || !stat.isFile()) return { response: notFound() };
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
    if (options.freeBytes && options.freeBytes() - arriving - length < limits.keepFreeBytes) {
      return { response: answer(507, { error: 'Not enough room on the box for ' + path.basename(rel) + ': ' + sizeText(limits.keepFreeBytes) + ' must stay free.' }) };
    }
    return { receive: { page: name, path: rel, length, key: headers['x-page-key'] } };
  }

  // Saves the body of a save route() allowed: to a part file, renamed over
  // the file once all of it has arrived; nothing is left if it doesn't. The
  // key is checked again then, in case it was replaced meanwhile.
  async function receive({ page, path: rel, length, key, stream }) {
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
      if (!keyFits(page, key)) { drop(); return wrongKey(page); }
      fs.renameSync(part, full);
    } catch (e) {
      drop();
      return cantSave(rel, e);
    }
    changed(page);
    return answer(200, { message: 'Saved ' + rel + '.' });
    }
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

  // Part files left by saves cut off when the box stopped. One that can't be
  // removed is logged, never fatal: the TV must still start.
  function clearLeftovers() {
    const drop = (p) => {
      try { fs.rmSync(p, { force: true }); } catch (e) { log("WARNING: Pages: couldn't clear a leftover: " + e.message); }
    };
    const walk = (dir) => {
      let entries;
      try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return; }
      for (const e of entries) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) walk(p);
        else if (e.name.startsWith(PART_PREFIX) || (dir === root && e.name.startsWith(KEYS + '.'))) drop(p);
      }
    };
    walk(root);
  }

  return { make, newKey, resetKey, remove, list, route, receive, clearLeftovers };
}

function baseHeaders() {
  return { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
}
function answer(status, value) {
  return { status, type: 'application/json', body: JSON.stringify(value), headers: baseHeaders() };
}
function notFound() { return answer(404, { error: 'Not found.' }); }
function wrongKey(name) { return answer(403, { error: "That key can't change the page " + name + '.' }); }
function typeOf(rel) {
  const ext = rel.includes('.') ? rel.split('.').pop().toLowerCase() : '';
  return TYPES[ext] || 'application/octet-stream';
}

module.exports = { createPages };

// On the box, for a page whose key is lost, as the box's user.
if (require.main === module) {
  const [command, name] = process.argv.slice(2);
  if (command !== 'new-key' || !name) {
    console.error('Usage: node pages.js new-key <page>');
    process.exit(2);
  }
  const config = require('./config.js');
  const videoRoot = config.box.videoRoot || path.join(os.homedir(), 'video-scheduler');
  const r = createPages({ root: path.join(videoRoot, 'pages'), config }).resetKey(name);
  if (r.status !== 200) {
    console.error('No page called ' + name + ' on this box.');
    process.exit(1);
  }
  console.log('New key for ' + name + ': ' + JSON.parse(r.body).key);
}
