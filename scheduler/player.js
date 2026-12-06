// The box's player: every second, works out what should be on the TV and
// has mpv show it. Also serves the website. Run by systemd (tvbox.service):
//   node /opt/tvbox/player.js
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createScheduler } = require('./logic.js');
const { addressUrl, codeCorner } = require('./address_code.js');

const CLOCK_NOT_SET = 'black (waiting for the clock to be set)';

// `options`: { config, videoRoot, mpv, now() -> Date, clockIsSet() -> bool,
//              readText, writeText, removeFile, listFolder, log,
//              mediaSize(path) -> { width, height } or null,
//              readTilt(gpio) -> promise of 'closed' | 'open' (only while the tilt switch is on),
//              readAddress() -> the box's IPv4 address or null, and
//              makeAddressCode(url, maxSize) -> promise of { size, stride, pixels }
//              (both for the address code; without them it isn't shown) }
function createPlayer(options) {
  const { mpv, now, clockIsSet, writeText, log } = options;
  const logic = createScheduler(options);

  const playlists = {};
  const overrideState = { warnedText: null };
  let activeName; // undefined until the first tick, then a key or null
  let active = null;
  let status = null;
  let idle = false; // mpv stopped with nothing queued
  let facing; // which way the picture is turned for: undefined until the first tick
  let turned = options.config.box.rotate; // how far mpv turns the picture: it starts at `rotate` (mpv.js)

  // A picture of the TV: mpv saves what it draws (turned for the TV, the
  // address code included) next to its socket, in memory under /run. The
  // answer is { jpeg, turned } (how far mpv turns the picture, so it can be
  // turned back upright), or null. One at a time, so two askers don't
  // overwrite each other's file.
  const SNAPSHOT_PATH = path.dirname(options.config.box.mpvSocket) + '/tv.jpg';
  let snapping = Promise.resolve();
  function snapshot() {
    const run = snapping.then(async () => {
      try {
        if (options.removeFile) options.removeFile(SNAPSHOT_PATH);
        await mpv.command('screenshot-to-file', SNAPSHOT_PATH, 'window');
        const jpeg = options.readBytes(SNAPSHOT_PATH);
        if (!jpeg) throw new Error('mpv saved nothing');
        return { jpeg, turned };
      } catch (e) {
        log("WARNING: Couldn't take a picture of the TV: " + e.message);
        return null;
      }
    });
    snapping = run;
    return run;
  }

  // The tilt switch, while it is switched on for this box on the website:
  // the way it says is saved once it has held a new position for
  // TILT_SETTLE_MS (a switch rattles while the TV turns). A way chosen on the
  // website stays until the switch moves. Switched on, or told it's the
  // other way round, it is followed afresh: what it reads then is saved once
  // it settles. Switched off, the pin isn't read.
  const gpio = options.config.box.tiltGpio;
  const TILT_SETTLE_MS = 2000;
  const switchState = { seen: null, since: 0, acted: null, warned: false, closed: null };
  async function followTilt(tilt) {
    if (tilt.closed !== switchState.closed) {
      switchState.closed = tilt.closed;
      switchState.acted = null;
    }
    let reading;
    try {
      reading = await options.readTilt(gpio);
    } catch (e) {
      if (!switchState.warned) log("WARNING: Couldn't read the tilt switch on GPIO" + gpio + ': ' + e.message);
      switchState.warned = true;
      return;
    }
    switchState.warned = false;
    const at = now().getTime();
    if (reading !== switchState.seen) {
      switchState.seen = reading;
      switchState.since = at;
    }
    if (reading === switchState.acted || at - switchState.since < TILT_SETTLE_MS) return;
    switchState.acted = reading;
    const way = reading === 'closed' ? tilt.closed : (tilt.closed === 'portrait' ? 'landscape' : 'portrait');
    if (logic.readScreen() === way) return;
    writeText(logic.SCREEN_PATH, JSON.stringify({ orientation: way }) + '\n');
    log('Screen: ' + way + ' (from the tilt switch).');
  }

  // ---------- The address code ----------

  // A QR code of the website's address, drawn by mpv on top of the picture
  // (overlay-add, from raw pixels in a file) the whole time something
  // plays, in the corner that is bottom-right for someone looking at the
  // TV. Its place is also written to address-code.json beside the file, for
  // the emulator's picture of the TV (its mpv draws nothing).
  const codeSettings = options.config.addressCode;
  const codeUsed = Boolean(codeSettings && options.readAddress && options.makeAddressCode);
  const RUN_DIR = path.dirname(options.config.box.mpvSocket);
  const CODE_FILE = RUN_DIR + '/address-code.bgra';
  const CODE_STATE = RUN_DIR + '/address-code.json';
  const CODE_OVERLAY = 1;
  // The TV's panel, when mpv can't say (it says 0 with no picture output).
  const PANEL = { width: 1920, height: 1080 };
  const code = { entry: null, shownAt: null, lastShow: null, url: null, made: null, warned: null };

  function warnCode(message) {
    if (code.warned !== message) log('WARNING: ' + message);
    code.warned = message;
  }

  async function hideCode() {
    if (code.shownAt === null) return;
    code.shownAt = null;
    code.lastShow = null; // taken down on purpose: back as soon as it may be
    writeText(CODE_STATE, JSON.stringify({ showing: false }) + '\n');
    await mpv.command('overlay-remove', CODE_OVERLAY);
  }

  async function showCode() {
    code.lastShow = now().getTime(); // tried now: the next try is CODE_RETRY_MS on
    if (!logic.addressCodeOn()) return;
    const url = addressUrl(options.readAddress(), options.config.box.webPort);
    if (!url) return;
    if (url !== code.url) {
      try {
        code.made = await options.makeAddressCode(url, codeSettings.size);
      } catch (e) {
        warnCode("Couldn't make the address code: " + e.message);
        return;
      }
      writeText(CODE_FILE, code.made.pixels);
      code.url = url;
      log('Address code: ' + url);
    }
    const width = (await mpv.getProperty('osd-width')) || PANEL.width;
    const height = (await mpv.getProperty('osd-height')) || PANEL.height;
    const { size, stride } = code.made;
    const { x, y } = codeCorner(turned, width, height, size, codeSettings.margin);
    await mpv.command('overlay-add', CODE_OVERLAY, x, y, CODE_FILE, 0, 'bgra', size, size, stride);
    code.shownAt = now().getTime();
    writeText(CODE_STATE, JSON.stringify({ showing: true, x, y, size, width, height, url }) + '\n');
  }

  // Each tick: up whenever something plays and the switch is on, and left
  // up from item to item (not redrawn, so it never blinks); redrawn when an
  // item starts with a new address. Also up while the screen is black only
  // because nothing in what is playing is there or fits the TV, so a phone
  // can still find the page and add something; redrawn there as soon as the
  // address changes. Down when switched off, and on a black chosen on the
  // website or by the schedule (no filter playing), so the TV is dark then.
  // Taken down for a turn, it is back next tick. Between items (no current
  // entry for a moment) it is left as it is.
  const CODE_RETRY_MS = 3000; // with no address or no code, try again this often
  async function followCode() {
    if (!logic.addressCodeOn() || (!active && !logic.addressCodeOnDark())) {
      code.entry = null;
      return hideCode();
    }
    // Black: nothing in what plays is there or fits, or (when switched so)
    // nothing plays at all. The code stays up, drawn only when needed.
    if (!active || !logic.playlistItems(active).items.length) {
      code.entry = null;
      const url = addressUrl(options.readAddress(), options.config.box.webPort);
      if (!url) return hideCode();
      if (code.shownAt !== null && url === code.url) return;
      if (code.shownAt !== null || code.lastShow === null || now().getTime() - code.lastShow >= CODE_RETRY_MS) await showCode();
      return;
    }
    const entries = (await mpv.getProperty('playlist')) || [];
    const at = entries.findIndex((e) => e.current);
    if (at === -1) return;
    const entry = entries[at].id !== undefined ? entries[at].id : entries[at].filename + '#' + at;
    if (entry !== code.entry) {
      code.entry = entry;
      const url = addressUrl(options.readAddress(), options.config.box.webPort);
      if (code.shownAt !== null && url === code.url) return;
      return showCode();
    }
    if (code.shownAt === null && (code.lastShow === null || now().getTime() - code.lastShow >= CODE_RETRY_MS)) await showCode();
  }

  // ---------- Website filters ----------

  // A website filter shows a picture of its page (options.webshot(url,
  // width, height, signal, filterName) -> promise of the picture's path, or
  // of { file, refused } when it is a note for a site that refused the box;
  // signal stops it), taken at the TV's size
  // and held on screen, taken again every refreshMinutes, and as soon as
  // Chromium is free when the TV is turned or the address changes. One
  // Chromium runs at a time, in the background (up to a minute), and its
  // picture is put up on the tick after. A page that can't be loaded leaves
  // what is on screen as it is, and is tried again on the refresh.
  const PAGE_SIZE = { portrait: [1080, 1920], landscape: [1920, 1080] };
  let pageLoading = false; // Chromium is running

  function hostOf(url) {
    try { return new URL(url).host; } catch (e) { return url; }
  }

  function removeFile(file) {
    try { if (options.removeFile) options.removeFile(file); } catch (e) { /* gone already */ }
  }

  // The filter is no longer showing its page: its picture goes, and so does
  // one still being taken, once it arrives.
  function dropPage(playlist) {
    const page = playlist.page;
    if (!page) return;
    playlist.page = null;
    page.dropped = true;
    if (page.stop) page.stop.abort(); // Chromium needn't finish
    if (page.file) removeFile(page.file);
    if (page.done && page.done.file) removeFile(page.done.file);
  }

  // A picture that has arrived: put up (in place of the one on screen,
  // with no black between) if still wanted, otherwise deleted; a failure
  // is warned about once until a load works again.
  async function putUpPicture(playlist, page, site, shape) {
    const { file, error, refused, url, shape: takenFor } = page.done;
    page.done = null;
    if (url !== site.url || takenFor !== shape) {
      if (file) removeFile(file); // for an address or a shape gone meanwhile: neither shown nor warned about
      return;
    }
    if (error) {
      if (!page.failing) log("WARNING: Couldn't load " + url + ' for ' + playlist.name + ': ' + error);
      page.failing = true;
      return;
    }
    if (refused) {
      // A note in place of the site, which won't let the box in.
      if (page.refusedUrl !== url) {
        log('WARNING: ' + hostOf(url) + " won't let the box show it (" + refused + '); showing a note on the TV instead.');
      }
      page.refusedUrl = url;
    } else if (page.failing || page.refusedUrl === url) {
      log('Loaded ' + url + ' for ' + playlist.name + ' again.');
    }
    if (!refused) page.refusedUrl = null;
    page.failing = false;
    try {
      await mpv.command('loadfile', file, 'append-play', -1, 'image-display-duration=inf');
      let entries = (await mpv.getProperty('playlist')) || [];
      while (entries.length > 1) {
        await mpv.command('playlist-remove', 0);
        entries = (await mpv.getProperty('playlist')) || [];
      }
    } catch (e) {
      removeFile(file); // not up: the next refresh tries again
      throw e;
    }
    if (page.file) removeFile(page.file);
    if (!refused && page.url !== url) log(playlist.name + ': showing ' + url);
    page.file = file;
    page.url = refused ? null : url; // the address whose picture is up (not a note's)
  }

  // Starts Chromium on the page at the TV's shape; what it gives is kept in
  // page.done for the next tick.
  function takeNextPicture(page, site, shape, at) {
    pageLoading = true;
    if (page.tried && page.tried.url !== site.url) page.failing = false; // a new address hasn't failed yet
    const filterName = page.name;
    page.tried = { url: site.url, shape, at };
    const [width, height] = PAGE_SIZE[shape] || PAGE_SIZE.portrait;
    page.stop = new AbortController();
    const finish = (result) => {
      pageLoading = false;
      page.stop = null;
      if (page.dropped) {
        if (result.file) removeFile(result.file);
        return;
      }
      page.done = Object.assign(result, { url: site.url, shape });
    };
    Promise.resolve()
      .then(() => options.webshot(site.url, width, height, page.stop.signal, filterName))
      .then((got) => finish(typeof got === 'string' ? { file: got } : got), (e) => finish({ error: e.message }));
  }

  // Returns whether there is a picture on screen.
  async function showPage(playlist, site) {
    mpv.takeEvents(); // a picture held on screen has nothing to report
    const shape = logic.readScreen();
    const at = now().getTime();
    const page = playlist.page || (playlist.page = {
      name: playlist.name, file: null, url: null, tried: null, done: null, failing: false, refusedUrl: null, dropped: false,
    });
    if (page.done) await putUpPicture(playlist, page, site, shape);
    // Due on its refresh (as the filter has it now), or at once for an
    // address or shape not yet tried (a failed try waits for the refresh
    // like any other).
    const tried = page.tried;
    const due = !tried || tried.url !== site.url || tried.shape !== shape ||
      at >= tried.at + site.refreshMinutes * 60 * 1000;
    if (due && !pageLoading && !page.done) takeNextPicture(page, site, shape, at);
    return page.file !== null;
  }

  async function blank() {
    if (!idle) await mpv.command('stop');
    idle = true;
  }

  // mpv's playlist is changed by the tick and by dropFile; one at a time, so
  // neither reads it while the other is changing it.
  let busy = Promise.resolve();
  function serially(fn) {
    const done = busy.then(fn);
    busy = done.catch(() => {});
    return done;
  }

  // The TV was turned (saved on the website), or the box started with it
  // landscape: turn the picture, refit the item on screen for the new
  // shape, and queue the rest again for it. Turned over (or back) on the
  // website, the TV facing the same way: only turn the picture.
  async function turnFor(orientation) {
    const starting = facing === undefined;
    const turning = !starting && orientation !== facing;
    facing = orientation;
    const degrees = logic.rotationFor(orientation);
    if (!turning && degrees === turned) return;
    turned = degrees;
    await hideCode(); // its corner is somewhere else now
    await mpv.command('set_property', 'video-rotate', degrees);
    const over = logic.readFlip()[orientation] ? ', turned over' : '';
    log('Screen: ' + orientation + over + ' (the picture turned ' + degrees + ' degrees).');
    if (!turning) return; // the same shape: nothing to refit
    const entries = (await mpv.getProperty('playlist')) || [];
    const onScreen = entries.find((e) => e.current);
    if (onScreen && !(active && active.page)) {
      const fills = logic.isPhotoFile(onScreen.filename) && logic.photoFills(onScreen.filename, orientation);
      await mpv.command('set_property', 'panscan', fills ? 1 : 0);
    }
    await refilterNow();
  }

  async function tickNow() {
    const tilt = logic.readTilt();
    if (tilt.on) await followTilt(tilt);
    else Object.assign(switchState, { seen: null, since: 0, acted: null, warned: false, closed: null });
    const orientation = logic.readScreen();
    if (orientation !== facing || logic.rotationFor(orientation) !== turned) await turnFor(orientation);

    const choice = clockIsSet()
      ? logic.whatToShow(logic.readFilters(), now(), overrideState)
      : { filter: null, status: CLOCK_NOT_SET };

    if (choice.status !== status) {
      status = choice.status;
      log('Now showing: ' + status);
      writeText(logic.STATUS_PATH, status + '\n');
    }

    const name = choice.filter;
    if (name !== activeName) {
      if (active) { logic.setAside(active); dropPage(active); }
      idle = false;
      await blank();
      activeName = name;
      if (name) {
        if (!playlists[name]) playlists[name] = logic.createPlaylist(name);
        active = playlists[name];
      } else {
        active = null;
      }
    }

    const site = active && options.webshot ? logic.websiteOf(active) : null;
    if (active && !site && active.page) {
      // A website filter changed to tags: its picture goes, and the tags'
      // items are queued afresh below.
      dropPage(active);
      await blank();
    }
    if (site) {
      if (!active.page) {
        // A filter changed from tags to a website: what it had queued goes.
        idle = false;
        await blank();
      }
      idle = !(await showPage(active, site));
    } else if (active) {
      const hasVideo = await logic.keepPlaying(active, mpv);
      idle = !hasVideo;
    } else {
      mpv.takeEvents(); // nothing to report while black
    }
    if (codeUsed) await followCode();
  }

  // An upload is about to be deleted: take it out of mpv's playlist first,
  // so mpv moves on cleanly instead of failing on a missing file.
  async function dropFileNow(file) {
    const entries = (await mpv.getProperty('playlist')) || [];
    for (let i = entries.length - 1; i >= 0; i--) {
      if (entries[i].filename === file) await mpv.command('playlist-remove', i);
    }
  }

  // Tags or filters were saved on the website (or an upload removed). While
  // a filter plays, the queue behind the item on screen is rebuilt from its
  // items as they are now; an item on screen that no longer belongs gives
  // way to the next one after it, queued first so mpv moves straight on to
  // it rather than going black.
  let refilterWaiting = null;
  async function refilterNow() {
    if (!active || active.page || logic.websiteOf(active)) return; // a page is redone by the tick
    // What it plays is gone (a filter renamed or deleted): the next tick sorts it out.
    if (!logic.playlistItems(active).known) return;
    const entries = (await mpv.getProperty('playlist')) || [];
    const current = entries.findIndex((e) => e.current);
    if (current === -1) {
      idle = !(await logic.keepPlaying(active, mpv));
      return;
    }
    // mpv may move on meanwhile, so each removal reads the playlist afresh
    // and never takes out the entry that is on screen by then.
    let onScreen = entries[current].filename;
    for (;;) {
      const now = (await mpv.getProperty('playlist')) || [];
      const at = now.findIndex((e) => e.current);
      if (at === -1) return; // mpv went idle meanwhile: the next tick starts afresh
      onScreen = now[at].filename; // what is on screen by now
      if (at >= now.length - 1) break;
      await mpv.command('playlist-remove', now.length - 1);
    }
    const item = { name: onScreen.split('/').pop(), path: onScreen };
    const items = logic.playlistItems(active).items;
    if (items.some((v) => v.path === onScreen)) {
      active.lastQueued = item;
      idle = !(await logic.keepPlaying(active, mpv));
      return;
    }
    // The next item after it in name order (or the first).
    active.resumeAt = items.find((v) => logic.compareVideos(v, item) > 0) || null;
    active.lastQueued = null;
    await logic.keepPlaying(active, mpv); // queues behind the item on screen
    const now = (await mpv.getProperty('playlist')) || [];
    const at = now.findIndex((e) => e.current && e.filename === onScreen);
    if (at !== -1) await mpv.command('playlist-remove', at);
    idle = !(await logic.keepPlaying(active, mpv));
  }

  return {
    tick: () => serially(tickNow),
    dropFile: (file) => serially(() => dropFileNow(file)),
    // Several saves in a row (tagging one item after another) need one
    // rebuild, not one each: a rebuild still waiting to start covers them all.
    refilter: () => {
      if (refilterWaiting) return refilterWaiting;
      refilterWaiting = serially(() => { refilterWaiting = null; return refilterNow(); });
      return refilterWaiting;
    },
    snapshot,
    logic,
  };
}

// When mpv exits, the box exits too, so systemd starts both again fresh.
function watchMpv(child, { log, exit }) {
  child.on('exit', (code, signal) => {
    const how = code !== null && code !== undefined ? 'exit code ' + code : 'signal ' + signal;
    log('ERROR: mpv stopped (' + how + '). Exiting so the box restarts.');
    exit(1);
  });
}

// ---------- On the box ----------

function realIo() {
  return {
    readText(p) {
      try { return fs.readFileSync(p, 'utf8'); } catch (e) { return null; }
    },
    readBytes(p) {
      try { return fs.readFileSync(p); } catch (e) { return null; }
    },
    writeText(p, text) {
      const tmp = p + '.tmp.' + process.pid;
      fs.writeFileSync(tmp, text);
      fs.renameSync(tmp, p);
    },
    removeFile(p) {
      fs.rmSync(p, { force: true });
    },
    listFolder(p) {
      try { return fs.readdirSync(p); } catch (e) { return null; }
    },
    // A file's size in bytes, or null.
    fileSize(p) {
      try { return fs.statSync(p).size; } catch (e) { return null; }
    },
    // The last `bytes` of a file (all of it if smaller), or null.
    readTail(p, bytes) {
      let fd;
      try {
        fd = fs.openSync(p, 'r');
        const size = fs.fstatSync(fd).size;
        const length = Math.min(size, bytes);
        const buffer = Buffer.alloc(length);
        fs.readSync(fd, buffer, 0, length, size - length);
        return buffer.toString('utf8');
      } catch (e) {
        return null;
      } finally {
        if (fd !== undefined) fs.closeSync(fd);
      }
    },
    log(message) {
      // systemd appends this to ~/video-scheduler/scheduler.log.
      console.log(new Date().toLocaleString('en-US') + '  ' + message);
    },
  };
}

async function main() {
  const config = require('./config.js');
  const { startMpv, connect } = require('./mpv.js');
  const { startWebsite } = require('./website.js');
  const { readMediaSize } = require('./media_size.js');
  const { readTiltSwitch } = require('./tilt.js');
  const { boxAddress, makeAddressCode } = require('./address_code.js');
  const { takePagePicture, clearLeftovers } = require('./webshot.js');
  const box = config.box;
  const io = realIo();
  const videoRoot = box.videoRoot || path.join(os.homedir(), 'video-scheduler');
  fs.mkdirSync(videoRoot, { recursive: true });

  const child = startMpv(box, config);
  watchMpv(child, { log: io.log, exit: (code) => process.exit(code) });
  const mpv = await connect(box.mpvSocket);

  clearLeftovers(); // Chromium profiles from a run cut short by a restart
  const player = createPlayer(Object.assign({}, io, {
    config,
    videoRoot,
    mpv,
    now: () => new Date(),
    clockIsSet: () => fs.existsSync(box.clockFile),
    mediaSize: readMediaSize,
    readTilt: readTiltSwitch,
    readAddress: () => boxAddress(),
    makeAddressCode,
    // A picture of the page, or a note when the site won't let the box in.
    webshot: (url, width, height, signal, filterName) =>
      takePagePicture(url, width, height, { dir: path.dirname(box.mpvSocket) + '/web', signal, filterName }),
  }));
  io.log('Started. Videos: ' + videoRoot);
  const filters = player.logic.readFilters();
  if (filters.length) io.log('Filters: ' + filters.map((f) => f.name).join(', '));

  startWebsite(Object.assign({}, io, {
    config,
    videoRoot,
    mediaSize: readMediaSize, // to say each upload's measured shape
    readAddress: () => boxAddress(), // for the address code switch
    now: () => new Date(),
    beforeRemove: player.dropFile,
    filtersChanged: player.refilter,
    snapshot: player.snapshot, // a picture of the TV for See the TV
  }), box.webPort);

  for (;;) {
    try {
      await player.tick();
    } catch (e) {
      io.log('ERROR: ' + e.message);
    }
    await new Promise((r) => setTimeout(r, config.checkSeconds * 1000));
  }
}

module.exports = { createPlayer, watchMpv, realIo };

if (require.main === module) {
  main().catch((e) => {
    console.log(new Date().toLocaleString('en-US') + '  ERROR: ' + (e.stack || e));
    process.exit(1);
  });
}
