#!/usr/bin/env node
// Copies a page the box hosts (pages.js) to a folder on this computer, as a
// backup, and puts a folder's files on a page. For the computer the backup
// goes to, over the home network: setup doesn't install it on the box. Needs
// Node 18 or later. It knows nothing of what a page is for.
//
//   node scheduler/page-copy.js save http://tvbox.local:8090/<page>/ <new folder>
//   TVBOX_PAGE_KEY="$(cat <key file>)" node scheduler/page-copy.js put <folder> http://tvbox.local:8090/<page>/
//
// Exits 0 when done, 1 when it couldn't (and says why), 2 when asked wrongly.
'use strict';
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const USAGE = 'Use: node scheduler/page-copy.js save <page address> <new folder>\n' +
  '     node scheduler/page-copy.js put <folder> <page address>   (the page\'s key in TVBOX_PAGE_KEY)';

class Problem extends Error {
  constructor(message, code = 1) { super(message); this.code = code; }
}

// { address: ending in /, page: its name, said: as it was typed }.
function pageAt(said) {
  let url;
  try { url = new URL(said); } catch (e) { throw new Problem(USAGE, 2); }
  const page = url.pathname.split('/').filter(Boolean).pop();
  if (!/^https?:$/.test(url.protocol) || !page) throw new Problem(USAGE, 2);
  return { address: url.origin + url.pathname.replace(/\/*$/, '/'), page, said };
}
const webPath = (file) => file.split('/').map(encodeURIComponent).join('/');
const files = (n) => n + (n === 1 ? ' file' : ' files');

// One request; its answer's body is read whole, so a connection lost partway counts too.
async function ask(at, where, options) {
  try {
    const r = await fetch(at.address + where, options);
    return { status: r.status, ok: r.ok, body: Buffer.from(await r.arrayBuffer()) };
  } catch (e) { throw new Problem("Couldn't reach " + at.said + '.'); }
}

async function save(at, folder) {
  if (fs.existsSync(folder)) throw new Problem(folder + ' already exists: give a new folder.');
  const answer = await ask(at, '.files');
  if (answer.status === 404) throw new Problem("There's no page " + at.page + ' on that box.');
  let list = null;
  try { list = JSON.parse(answer.body).map((f) => f.path); } catch (e) { /* not a list */ }
  // The names come from the box: none may lead out of the folder.
  const plain = (p) => typeof p === 'string' && !p.includes('\\') && p.split('/').every((part) => part && part !== '.' && part !== '..');
  if (!answer.ok || !list || !list.every(plain)) throw new Problem("The box didn't give a list of the files on " + at.page + '.');

  const part = path.resolve(folder) + '.part-' + crypto.randomBytes(4).toString('hex');
  try {
    fs.mkdirSync(part, { recursive: true });
    for (const file of list) {
      const got = await ask(at, webPath(file));
      if (!got.ok) throw new Problem("Couldn't copy " + file + ': the box answered ' + got.status + '.');
      fs.mkdirSync(path.dirname(path.join(part, file)), { recursive: true });
      fs.writeFileSync(path.join(part, file), got.body);
    }
    fs.renameSync(part, folder);
  } catch (e) {
    fs.rmSync(part, { recursive: true, force: true });
    throw e;
  }
  return 'Copied ' + files(list.length) + ' from ' + at.page + ' to ' + folder + '.';
}

// A folder's files, with / between folders: those in folders first, and
// index.html last, so if it stops partway the page doesn't yet use a file
// that isn't there. Names starting with a dot are left out: a page has none.
function filesIn(folder, rel = '') {
  const names = fs.readdirSync(path.join(folder, rel)).sort().filter((name) => !name.startsWith('.'));
  const folders = names.filter((name) => fs.statSync(path.join(folder, rel, name)).isDirectory());
  const own = names.filter((name) => !folders.includes(name) && name !== 'index.html');
  if (names.includes('index.html') && !folders.includes('index.html')) own.push('index.html');
  return [...folders.flatMap((name) => filesIn(folder, rel + name + '/')), ...own.map((name) => rel + name)];
}

async function put(folder, at) {
  const key = (process.env.TVBOX_PAGE_KEY || '').trim();
  if (!key) throw new Problem("Put the page's key in TVBOX_PAGE_KEY first.", 2);
  const refused = "That key can't change the page " + at.page + '.';
  if (!/^[\x21-\x7e]+$/.test(key)) throw new Problem(refused); // can't be sent
  if (!fs.existsSync(folder) || !fs.statSync(folder).isDirectory()) throw new Problem("There's no folder " + folder + '.');
  let done = 0;
  for (const file of filesIn(folder)) {
    const r = await ask(at, webPath(file), { method: 'PUT', headers: { 'X-Page-Key': key }, body: fs.readFileSync(path.join(folder, file)) });
    if (r.status === 403) throw new Problem(refused);
    if (r.status === 404) throw new Problem("There's no page " + at.page + ' on that box.');
    if (!r.ok) {
      let why = 'the box answered ' + r.status + '.';
      try { why = JSON.parse(r.body).error || why; } catch (e) { /* no reason given */ }
      throw new Problem("Couldn't put " + file + ': ' + why + (done ? ' The ' + files(done) + ' before it went on the page.' : ''));
    }
    done++;
  }
  return 'Put ' + files(done) + ' on ' + at.page + '.';
}

async function main([command, from, to, ...more]) {
  if (!from || !to || more.length) throw new Problem(USAGE, 2);
  if (command === 'save') return save(pageAt(from), to);
  if (command === 'put') return put(from, pageAt(to));
  throw new Problem(USAGE, 2);
}

main(process.argv.slice(2)).then((said) => console.log(said), (e) => {
  console.error(e.message);
  process.exitCode = e.code === 2 ? 2 : 1;
});
