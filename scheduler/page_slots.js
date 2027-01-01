// The live pages on the TV (live_page.js), two at most: which of them has
// which website, which one is in front of the player, and what is done about
// one that stops. player.js says what should be loaded, and in front.
'use strict';

const ASK_MS = 10 * 1000; // the page in front is asked for an answer this often, and has as long to give it
const SOON_MS = 2000; // for a page to get ready to come to the front
const DAY_MS = 24 * 60 * 60 * 1000; // pages leak memory, so a browser is replaced after this long

// `pages` are the two; `screen` is the player's; `now()` gives milliseconds.
function createPageSlots({ pages, screen, log, now }) {
  // url: the website whose page is ready here, or null; old: a newer load of
  // it has taken over, so it goes once it isn't in front; loading: a load is
  // running; plays: whether a video on it does, null when it isn't known;
  // coming: on its way to the front; askedAt and asking: when it was last asked, and whether it still is.
  const slots = pages.map((page) => ({ page, url: null, old: false, loading: false, coming: false, plays: null, askedAt: -Infinity, asking: false, drawing: false }));
  let front = null; // the one in front of the player
  let playerSure = false; // the player is in front, as sway said; if not, it is asked again
  const stoppedAt = new Map(); // website -> when its page stopped, until it runs again
  const warned = new Set();

  // One change to what is in front at a time.
  let busy = Promise.resolve();
  function serially(fn) {
    const done = busy.then(fn);
    busy = done.catch(() => {});
    return done;
  }

  const live = (url) => slots.find((s) => s.url === url && !s.old) || null;

  function release(slot) {
    Object.assign(slot, { url: null, old: false });
    if (slot.page.running) slot.page.blank();
  }

  // Where a website can be loaded: never in front, and rather where there is
  // nothing, then a page that isn't coming up, then the site's own last load,
  // then a page that comes up later than it (`order`: the websites in the
  // order they come up). Null when the others are needed sooner. With `first`,
  // as the site has nothing to show yet, any will do, but never that of the
  // site the player is on (`onTv`), which is coming to the front.
  function pick(url, order, first, onTv = null) {
    const turn = (u) => (order.includes(u) ? order.indexOf(u) : Infinity);
    const cost = (s) => {
      if (!s.url || s.old) return 0;
      if (s.url === url) return 2;
      if (turn(s.url) === Infinity) return 1;
      return first || turn(s.url) > turn(url) ? 3 : Infinity;
    };
    const free = slots.filter((s) => s !== front && !s.loading && !s.coming && !(onTv && s.url === onTv && !s.old) && cost(s) < Infinity);
    return free.sort((a, b) => cost(a) - cost(b) || turn(b.url) - turn(a.url))[0] || null;
  }

  // Loads a website in a slot; what was there is gone. Answers as
  // LivePage.load does, with the slot as `slot`, to be kept or let go.
  async function load(slot, url, width, height, options) {
    Object.assign(slot, { url: null, old: false, loading: true, why: null });
    try {
      return Object.assign(await slot.page.load(url, width, height, options), { slot });
    } catch (e) {
      release(slot);
      throw e;
    } finally {
      slot.loading = false;
    }
  }

  // What was loaded is the site's page from now on.
  function keep(slot, url) {
    if (!slot.page.running) { // it stopped meanwhile
      if (!live(url)) hasStopped(url, slot.why || 'its browser stopped');
      return;
    }
    forget(url);
    Object.assign(slot, { url, old: false });
    stoppedAt.delete(url);
    warned.delete(url);
  }

  // The site's page isn't to be shown any more.
  function forget(url) {
    for (const s of slots.filter((one) => one.url === url)) {
      if (s === front) s.old = true;
      else release(s);
    }
  }

  function hasStopped(url, why) {
    stoppedAt.set(url, now());
    if (!warned.has(url)) log('WARNING: The page ' + url + ' stopped (' + why + '); showing its last picture.');
    warned.add(url);
  }

  async function playerInFront() {
    playerSure = false;
    await screen.front();
    playerSure = true;
    const was = front;
    front = null;
    if (was) leave(was);
  }

  function leave(slot) {
    if (slot.old) release(slot);
    else slot.page.hold().catch(() => {});
  }

  async function stopped(slot, why) {
    const { url, old } = slot;
    Object.assign(slot, { url: null, old: false, why });
    if (slot === front) {
      front = null;
      await playerInFront().catch(() => {}); // asked again each tick
    }
    slot.page.stop();
    if (url && !old) hasStopped(url, why);
  }

  // Brings a website's page to the front if it is ready, or else the player.
  // `over(url)` is what is drawn over it. Answers whether a page is.
  function bring(url, over) {
    return serially(async () => {
      const slot = url ? live(url) : null;
      if (slot ? slot === front : !front && playerSure) return Boolean(front);
      if (!slot) return playerInFront().then(() => false);
      const still = () => { if (slot.url !== url || slot.old || slot.loading) throw new Error('it was let go'); };
      slot.coming = true;
      try {
        await slot.page.draw(over(url), SOON_MS);
        still();
        await slot.page.go(SOON_MS);
        still();
        playerSure = false;
        await slot.page.show();
        still();
      } catch (e) {
        if (/^its window/.test(e.message)) await stopped(slot, e.message);
        else slot.page.hold().catch(() => {});
        // The site's last load stays until this one can come; another site's page doesn't.
        if (front && front.url === url) await front.page.show().catch(() => {});
        else await playerInFront();
        // One that doesn't answer is tried again each second, and given up as in front.
        if (slot.url === url) ask(slot);
        return Boolean(front);
      } finally {
        slot.coming = false;
      }
      const was = front;
      front = slot;
      Object.assign(slot, { plays: null, askedAt: -Infinity });
      if (was) leave(was);
      return true;
    });
  }

  // Asks a page whether a video on it plays, which shows that it is alive.
  function ask(slot) {
    const at = now();
    if (slot.asking) {
      if (at - slot.askedAt >= ASK_MS) {
        slot.asking = false;
        serially(() => stopped(slot, 'it stopped answering'));
      }
      return;
    }
    if (at - slot.askedAt < ASK_MS) return;
    Object.assign(slot, { asking: true, askedAt: at });
    const { url } = slot;
    slot.page.plays(ASK_MS).then((plays) => {
      if (slot.url === url) slot.plays = plays;
      slot.asking = false;
    }, (e) => {
      if (!slot.asking || slot.url !== url) { slot.asking = false; return; }
      slot.asking = false;
      if (e.silent) serially(() => stopped(slot, e.message));
    });
  }

  // Each tick: the page in front is kept alive, with what is over it, and a
  // browser that has run for a day, and isn't in front, is stopped.
  function tick(over) {
    if (front) {
      const slot = front;
      ask(slot);
      if (!slot.drawing) {
        slot.drawing = true;
        slot.page.draw(over(slot.url)).catch(() => {}).then(() => { slot.drawing = false; });
      }
    }
    for (const s of slots) {
      if (s === front || s.loading || s.coming || !s.page.running || s.page.age < DAY_MS) continue;
      Object.assign(s, { url: null, old: false });
      s.page.stop();
    }
  }

  // Nothing that plays has a website: no browser runs.
  function stop() {
    return serially(async () => {
      let failed = null;
      if (front || !playerSure) await playerInFront().catch((e) => { failed = e; });
      for (const s of slots) {
        Object.assign(s, { url: null, old: false });
        if (s.page.running) s.page.stop();
      }
      if (failed) front = null; // asked again next tick
    });
  }

  for (const s of slots) s.page.onStop = (why) => serially(() => stopped(s, why));

  return {
    live, pick, load, keep, release, forget, bring, tick, stop,
    stoppedAt: (url) => stoppedAt.get(url),
    inFront: () => front && { url: front.url, old: front.old, plays: front.plays },
    settled: () => busy,
  };
}

module.exports = { createPageSlots };
