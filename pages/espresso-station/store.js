// What the sign (index.html) and its phone app (grind.html) read from and
// save to their page on the box: beans.json, cafe.json and photos/. No page
// code here, so it also runs under Node (scheduler/tests/espresso.test.js).
//
// `base` is the page's address, ending in /; `fetch` is the browser's. A
// picture to save is { file, body }: its name in photos/ and its bytes.
(function (root) {
  'use strict';
  const WORDS = ['name', 'roaster', 'notes'];
  const TITLES = ['top', 'bottom', 'line'];
  // How long to wait for the box, in ms: a picture can take a while on weak Wi-Fi.
  const WAIT = 15000, PICTURE_WAIT = 120000;
  const within = (ms) => (AbortSignal.timeout ? { signal: AbortSignal.timeout(ms) } : {}); // not on an older phone
  const UNREACHABLE = "Couldn't reach the box. Is this phone on the same Wi‑Fi?";
  const WRONG_KEY = "This key can't change the sign. Ask for a new one, then put it in again.";

  const tidy = (text) => text.trim().replace(/\s+/g, ' ');
  const textOf = (o, k) => (o && typeof o[k] === 'string' ? tidy(o[k]) : '');

  // The page's name, the first part of its address: a box can have several.
  const pageOf = (location) => location.pathname.split('/').filter(Boolean)[0] || '';
  const keyName = (page) => 'tvbox-page-key:' + page;
  const loadKey = (storage, page) => storage.getItem(keyName(page)) || null;
  // No key forgets the one kept.
  function saveKey(storage, page, key) {
    if (key) storage.setItem(keyName(page), key); else storage.removeItem(keyName(page));
  }

  // The phone app beside the sign, where the sign itself was opened.
  const codeAddress = (href) => new URL('grind.html', href).href;

  // <slot>-<date>-<time>.<ext>, by the phone's clock: a new name each time,
  // so nothing ever shows an older picture kept under it.
  function photoName(slot, now, ext) {
    const two = (n) => String(n).padStart(2, '0');
    return [slot, now.getFullYear(), two(now.getMonth() + 1), two(now.getDate()),
      two(now.getHours()), two(now.getMinutes()), two(now.getSeconds())].join('-') + '.' + ext;
  }

  // One of the page's JSON files as it is now; {} when it isn't there yet.
  async function readFile(base, name, fetch) {
    const cant = (why) => new Error("Couldn't read " + name + ' (' + why + ').');
    let r, text;
    try {
      r = await fetch(base + name, { cache: 'no-store', ...within(WAIT) });
      text = await r.text();
    } catch (e) { throw Object.assign(cant(e.message), { unreachable: true }); }
    if (r.status === 404) return {};
    if (!r.ok) throw cant('the box answered ' + r.status);
    let data;
    try { data = JSON.parse(text); } catch (e) { throw cant(e.message); }
    if (data === null) return {};
    if (typeof data !== 'object' || Array.isArray(data)) throw cant('it has the wrong shape');
    return data;
  }
  // The same for the phone app, which says it its own way when the box isn't there.
  async function readNow(base, name, fetch) {
    try { return await readFile(base, name, fetch); } catch (e) { throw e.unreachable ? new Error(UNREACHABLE) : e; }
  }

  // A coffee, and the top of the sign, with every field there.
  function beanOf(bean) {
    const g = bean && bean.grind;
    const n = typeof g === 'number' ? g : typeof g === 'string' && g.trim() ? Number(g) : NaN;
    return { name: textOf(bean, 'name'), roaster: textOf(bean, 'roaster'), notes: textOf(bean, 'notes'),
      photo: bean && typeof bean.photo === 'string' ? bean.photo.trim() : '', grind: Number.isFinite(n) ? n : null };
  }
  function cafeOf(cafe) {
    const at = cafe && cafe.position;
    return { top: textOf(cafe, 'top'), bottom: textOf(cafe, 'bottom'), line: textOf(cafe, 'line'), picture: textOf(cafe, 'picture'),
      position: typeof at === 'number' ? Math.min(100, Math.max(0, at)) : 50 };
  }

  // One change to the box, with the page's key.
  async function send({ base, key, fetch }, method, path, body) {
    const wrongKey = () => Object.assign(new Error(WRONG_KEY), { wrongKey: true });
    // Anything else can't go in a header, and fetch would say it couldn't connect.
    if (!/^[\x21-\x7e]+$/.test(key || '')) throw wrongKey();
    let r, said;
    try {
      r = await fetch(base + path, { method, headers: { 'X-Page-Key': key }, body, ...within(method === 'PUT' && path.startsWith('photos/') ? PICTURE_WAIT : WAIT) });
      said = await r.text();
    } catch (e) { throw new Error(UNREACHABLE); }
    if (r.status === 403) throw wrongKey();
    if (r.ok) return;
    let why;
    try { why = JSON.parse(said).error; } catch (e) { /* no reason given */ }
    throw new Error(why || 'The box answered ' + r.status + '. Try again.');
  }
  const photoPath = (file) => 'photos/' + encodeURIComponent(file);
  const putJson = (where, name, data) => send(where, 'PUT', name, JSON.stringify(data, null, 2) + '\n');

  // Changed on the box since the app read it; `now` is what's there, to show
  // instead, and `slots` the coffees it happened to.
  const changedMeanwhile = (message, now, slots) => Object.assign(new Error(message), { now, slots });

  // Saves changes to the coffees: `opened` is beans.json as the app read it,
  // `changes` { regular: { grind: 12 } } only what the owner changed, and
  // `photos` { regular: picture } new photos. Returns beans.json as saved.
  async function saveBeans({ base, key, fetch, opened, changes, photos }) {
    const where = { base, key, fetch };
    photos = photos || {};
    const slots = [...new Set([...Object.keys(changes), ...Object.keys(photos)])];
    // beans.json as it is now, if nothing being changed here was changed meanwhile.
    const unchanged = async () => {
      const beans = await readNow(base, 'beans.json', fetch);
      const switched = slots.filter((slot) => {
        const was = beanOf(opened[slot]), now = beanOf(beans[slot]);
        // The name always counts: what was set for one coffee must not land on another.
        return ['name', ...Object.keys(changes[slot] || {}), ...(photos[slot] ? ['photo'] : [])].some((k) => now[k] !== was[k]);
      });
      if (switched.length) {
        throw changedMeanwhile('The coffees changed since this page opened. Check them and make your change again.', beans, switched);
      }
      return beans;
    };
    let beans = await unchanged();
    // The pictures go first, so beans.json never names one that isn't there.
    // They can take a while, so it is read again after them.
    const pictures = Object.values(photos);
    for (const picture of pictures) await send(where, 'PUT', photoPath(picture.file), picture.body);
    if (pictures.length) beans = await unchanged();
    const replaced = Object.keys(photos).map((slot) => beanOf(beans[slot]).photo);
    for (const slot of slots) beans[slot] = Object.assign({}, beans[slot], changes[slot], photos[slot] && { photo: photos[slot].file });
    await putJson(where, 'beans.json', beans);
    await dropReplaced(where, replaced);
    return beans;
  }

  // The same for cafe.json: `changes` { top: 'HARBOR' }, `picture` a new one.
  // Its fields go together (the position is the picture's), so any change
  // meanwhile counts.
  async function saveCafe({ base, key, fetch, opened, changes, picture }) {
    const where = { base, key, fetch };
    const unchanged = async () => {
      const cafe = await readNow(base, 'cafe.json', fetch);
      if (JSON.stringify(cafeOf(cafe)) !== JSON.stringify(cafeOf(opened))) {
        throw changedMeanwhile("The cafe's name or picture changed since this page opened. Check it and make your change again.", cafe);
      }
      return cafe;
    };
    let cafe = await unchanged();
    if (picture) {
      await send(where, 'PUT', photoPath(picture.file), picture.body);
      cafe = await unchanged();
    }
    const saved = Object.assign({}, cafe, changes, picture && { picture: picture.file });
    await putJson(where, 'cafe.json', saved);
    await dropReplaced(where, picture ? [cafeOf(cafe).picture] : []);
    return saved;
  }

  // Removes the pictures a save replaced, unless the sign still names them.
  // Nothing goes if that can't be told, and a picture left behind is only
  // wasted room, so this never fails the save.
  async function dropReplaced(where, replaced) {
    replaced = [...new Set(replaced)].filter(Boolean);
    if (!replaced.length) return;
    try {
      const beans = await readFile(where.base, 'beans.json', where.fetch);
      const cafe = await readFile(where.base, 'cafe.json', where.fetch);
      const named = new Set([...Object.values(beans).map((b) => beanOf(b).photo), cafeOf(cafe).picture]);
      for (const file of replaced) if (!named.has(file)) await send(where, 'DELETE', photoPath(file));
    } catch (e) { /* left behind */ }
  }

  const store = { WORDS, TITLES, tidy, pageOf, loadKey, saveKey, codeAddress, photoName, readFile, readNow, beanOf, cafeOf,
    saveBeans, saveCafe };
  if (typeof module === 'object' && module.exports) module.exports = store;
  else root.espressoStore = store;
})(this);
