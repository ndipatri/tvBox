#!/usr/bin/env node
// Changes an espresso sign (pages/espresso-station/) from a computer on the
// box's Wi-Fi, by the same rules as its phone app: it reads the sign first,
// saves a new photo before the coffee that names it, removes the photo that
// one replaces, and never writes over somebody else's change. Run it from a
// copy of this repo: setup doesn't install it on the box. Needs Node 18 or
// later.
//
//   node scheduler/sign.js http://tvbox.local:8090/<page>/ regular '{"name":"Hologram","grind":12}' [photo]
//   node scheduler/sign.js http://tvbox.local:8090/<page>/ cafe '{"top":"HARBOR"}' [picture]
//
// The photo is sent as it is: shrink it, and take out where it was taken, first.
// Prints the coffees (or the cafe) as they are now. Exits 0 when saved, 1
// when it couldn't be (and says why), 2 when asked wrongly.
'use strict';
const fs = require('fs');
const path = require('path');
const store = require('../pages/espresso-station/store.js');

const USAGE = "Use: node scheduler/sign.js <page address> <regular|decaf|cafe> '<changes as JSON>' [photo]";
const PICTURES = ['jpg', 'jpeg', 'png', 'gif', 'webp'];
const text = (v) => typeof v === 'string';
const number = (least, most) => (v) => typeof v === 'number' && v >= least && v <= most;
const COFFEE = { name: text, roaster: text, notes: text, grind: (v) => v === '' || number(0, 50)(v) };
const CAFE = { top: text, bottom: text, line: text, position: number(0, 100) };

const GIF_MOST = 8e6; // the phone app's limit too

class Wrong extends Error {}

function read([address, what, said, photo, ...more]) {
  if (!said || more.length || !/^https?:\/\/[^/]+\/[^/]+\/?$/.test(address) || !['regular', 'decaf', 'cafe'].includes(what)) throw new Wrong(USAGE);
  let changes;
  try { changes = JSON.parse(said); } catch (e) { throw new Wrong('The changes must be JSON, such as \'{"grind":12}\'.'); }
  if (!changes || typeof changes !== 'object' || Array.isArray(changes)) throw new Wrong('The changes must be JSON, such as \'{"grind":12}\'.');
  const fields = what === 'cafe' ? CAFE : COFFEE;
  for (const [field, value] of Object.entries(changes)) {
    if (!Object.keys(fields).includes(field)) throw new Wrong("There's no " + field + ' to change: ' + Object.keys(fields).join(', ') + '.');
    if (!fields[field](value)) throw new Wrong(field + " can't be " + JSON.stringify(value) + '.');
  }
  let picture = null;
  if (photo) {
    const ext = path.extname(photo).slice(1).toLowerCase();
    if (!PICTURES.includes(ext)) throw new Wrong('A photo must be one of: ' + PICTURES.join(', ') + '.');
    try { picture = { file: store.photoName(what, new Date(), ext), body: fs.readFileSync(photo) }; } catch (e) { throw new Wrong("Couldn't read " + photo + '.'); }
    if (ext === 'gif' && picture.body.length > GIF_MOST) throw new Wrong('That GIF is too big. Use one under 8 MB, or a photo.');
  }
  if (!picture && !Object.keys(changes).length) throw new Wrong('Nothing to change.');
  return { base: address.replace(/\/*$/, '/'), what, changes, picture };
}

async function main(args) {
  const { base, what, changes, picture } = read(args);
  const opened = await store.readNow(base, what === 'cafe' ? 'cafe.json' : 'beans.json', fetch);
  return what === 'cafe'
    ? store.saveCafe({ base, fetch, opened, changes, picture })
    : store.saveBeans({ base, fetch, opened, changes: { [what]: changes }, photos: picture ? { [what]: picture } : {} });
}

main(process.argv.slice(2)).then((now) => console.log(JSON.stringify(now, null, 2)), (e) => {
  console.error(e.message.replace('Is this phone on', 'Is this computer on'));
  process.exitCode = e instanceof Wrong ? 2 : 1;
});
