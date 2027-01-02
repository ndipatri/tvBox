// The box's player: every second, works out what should be on the TV and
// has mpv show it. Also serves the website. Run by systemd (tvbox.service):
//   node /opt/tvbox/player.js
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createScheduler } = require('./logic.js');
const { chatUrl, codeCorner } = require('./address_code.js');
const overlay = require('./overlay.js');
const { uprightSize, howEnded } = require('./screen.js');
const { PICTURE_SIZE } = require('./webshot.js');
const { createPageSlots } = require('./page_slots.js');

const CLOCK_NOT_SET = 'black (waiting for the clock to be set)';

// `options`: { config, videoRoot, mpv, now() -> Date, clockIsSet() -> bool,
//              readText, writeText, removeFile, listFolder, log,
//              mediaSize(path) -> { width, height } or null,
//              readTilt(gpio) -> promise of 'closed' | 'open' (only while the tilt switch is on),
//              hostname (the box's name; default os.hostname()),
//              readAddress() -> the box's IPv4 address or null, and
//              makeAddressCode(url, maxSize) -> promise of { size, stride, pixels }
//              (both for the address code; without them it isn't shown), and
//              fetchWeather(place) -> promise of { temp, code, high, low }
//              (for the time and weather strip), and
//              wakeTv() -> promise of { device, address }, or null with no
//              HDMI-CEC (asks the TV to show the box; without it, never asked),
//              sleepTv() -> the same, asking the TV to go to standby (without
//              it, the TV is never turned off),
//              tvPower() -> the same with `power`, whether the TV is on (see
//              cec.js; without it, never looked at after an ask), and
//              showBox(tv) -> promise (that TV to the box's input), and
//              screen (screen.js: look, turn, power, picture and front), and
//              pages (two live_page.js's, for websites; without them a
//              website is only a picture), and
//              restart(why) (starts the box again, when the player stays off
//              the screen), and
//              wait(ms) -> promise (for the tests; otherwise a timer), and
//              readPowerSensor() -> roboPower's latest reading, { power, at },
//              or null, and steady() -> milliseconds that only go forward,
//              which `at` is in (both for roboPower; without them the TV
//              never follows it; tvPower needs steady too) }
function createPlayer(options) {
  const { mpv, now, clockIsSet, writeText, log } = options;
  const logic = createScheduler(options);

  const playlists = {};
  const overrideState = { warnedText: null };

  // Whether the box goes by its clock: once the network has set it, or, with
  // no network, 2 minutes after the box starts. The Pi starts from the time it
  // last saved, so it is then behind by as long as the power was out.
  const CLOCK_WAIT_MS = 2 * 60 * 1000;
  const clock = { known: false, own: false, since: options.steady ? options.steady() : null };
  function followClock() {
    if (clockIsSet()) {
      if (clock.own) log('The clock is set from the network.');
      Object.assign(clock, { known: true, own: false });
      return;
    }
    if (clock.known) return; // once known, it doesn't go back to black waiting
    clock.known = clock.own = clock.since !== null && options.steady() - clock.since >= CLOCK_WAIT_MS;
    if (clock.own) log("WARNING: No time from the network: going by the box's own clock, which may be behind.");
  }
  let activeName; // undefined until the first tick, then a key or null
  let active = null;
  let status = null;
  let idle = false; // mpv stopped with nothing queued
  let facing; // which way the picture is turned for: undefined until the first tick
  let turned = options.config.box.rotate; // how far the screen is turned: it starts at `rotate` (startAll)
  const wait = options.wait || ((ms) => new Promise((r) => setTimeout(r, ms)));

  // A picture of the TV: all that is on it, upright. The answer is { jpeg,
  // turned } (0: nothing is left to turn back), { black: why } when the TV is
  // dark because there is nothing to show, or null when it can't tell. One at
  // a time, so two askers don't overwrite each other's file.
  let snapping = Promise.resolve();
  function whyBlack() {
    if (signal.closed) return signal.lost ? null : 'The TV is asleep: the device it follows is off.';
    if (status === null) return null; // just started
    const { known, items, none } = active ? logic.playlistItems(active) : { known: true, items: [], none: 'nothing is on now.' };
    if (!known || items.length) return null;
    return 'The TV is black' + (code.shownAt !== null ? ' except for its QR code: ' : ': ') + (none || 'its website has no picture yet.');
  }
  function snapshot() {
    const run = snapping.then(async () => {
      const black = whyBlack();
      if (black) return { black };
      if (signal.closed) return null; // the screen isn't there
      try {
        return { jpeg: await options.screen.picture(), turned: 0 };
      } catch (e) {
        if (signal.closed) return null; // it went to sleep meanwhile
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

  // ---------- The TV's power and input (HDMI-CEC) ----------

  // Whenever something starts playing (at start-up, or a schedule, an
  // override or Play moving from black or another filter), the TV is asked
  // over the HDMI cable to turn on and show the box, so a TV left asleep or
  // on another input shows the window. Not again during the same show once
  // the TV has been seen on (below; someone may have switched it on
  // purpose). Whenever the screen goes
  // black with the clock set (start-up included), the TV is asked once to go
  // to standby, whatever input it is on: the box has the TV to itself.
  // While roboPower is switched on, the TV follows that instead (below).
  // Asks run one at a time, in the order wanted, not awaited: a TV that
  // doesn't answer keeps cec-ctl waiting a few seconds. An ask the same way
  // as the one running is covered by it; another waits for it to end.
  // `way` is 'on' or 'off'; `said` is what to log once the TV has done it.
  const tvAsk = { running: null, next: null, warned: { on: null, off: null }, noCec: false, offAsked: false };
  const TV_FAILED = { on: "Couldn't ask the TV to show the box", off: "Couldn't turn the TV off" };
  function tvWant(way, said) {
    const ask = way === 'on' ? options.wakeTv : options.sleepTv;
    if (!ask) return;
    if (tvAsk.noCec) {
      if (way === 'off') standbyFailed();
      return;
    }
    if (tvAsk.running) {
      tvAsk.next = tvAsk.running === way ? null : { way, said };
      return;
    }
    tvAsk.running = way;
    Promise.resolve().then(() => ask()).then((answer) => {
      if (answer === null) {
        tvAsk.noCec = true;
        tvLook = null;
        tvKeep = null;
        log("TV: no HDMI-CEC here, so the TV isn't asked to show the box.");
        if (way === 'off') standbyFailed();
        return;
      }
      tvAsk.warned[way] = null;
      if (said) log('TV: ' + said + ' (HDMI-CEC on ' + answer.device + ').');
    }, (e) => {
      if (tvAsk.warned[way] !== e.message) log('WARNING: ' + TV_FAILED[way] + ': ' + e.message);
      tvAsk.warned[way] = e.message;
      if (way === 'off') standbyFailed();
    }).finally(tvAskDone);
  }
  function tvAskDone() {
    tvAsk.running = null;
    const next = tvAsk.next;
    tvAsk.next = null;
    if (next) tvWant(next.way, next.said);
  }
  function askTvToShow() {
    if (following) return;
    tvAsk.offAsked = false;
    tvKeep = null;
    if (options.tvPower && !tvAsk.noCec) tvLook = { at: options.steady() + LOOK_MS, looks: 0, asks: 1, said: false };
    tvWant('on', 'asked it to turn on and show the box');
  }

  // A TV can miss the ask, or the input while it is still starting up. So
  // after asking for a show, the TV is looked at every LOOK_MS until it says
  // it is on, LOOKS times at most; then it is told once more to show the box,
  // and is kept on (below). At every second look (TVs take up to
  // half a minute to start) one that isn't on is asked again.
  // `tvLook` while looking: { at (when the next look is due), looks (had),
  // asks (made), said (whether the TV has ever said if it is on) }. Null
  // when the TV isn't wanted on for a show, or is settled.
  const LOOK_MS = 30 * 1000;
  const LOOKS = 8;
  let tvLook = null;
  function lookAtTv() {
    if (!tvLook || tvAsk.running || options.steady() < tvLook.at) return;
    const look = tvLook;
    look.at += LOOK_MS;
    look.looks++;
    tvAsk.running = 'look'; // an ask wanted meanwhile waits
    let again = null; // why to ask again
    let silent = false; // it answers, but has never said whether it is on
    Promise.resolve().then(() => options.tvPower()).then((tv) => {
      if (tvLook !== look) return undefined; // black, roboPower or another show came first
      const power = tv && tv.power;
      if (power === 'on') {
        keepTvOn('on');
        if (look.asks > 1) log("TV: it's on now, after being asked " + look.asks + ' times.');
        return options.showBox(tv);
      }
      if (power) look.said = true;
      if (power === 'standby' || power === 'to-standby') {
        again = 'it was still off';
        if (look.looks === LOOKS) {
          log("WARNING: The TV still says it's off, after being asked " + look.asks + (look.asks === 1 ? ' time' : ' times') + ' to turn on.');
        }
      } else if (!look.said) {
        again = "it doesn't say whether it's on";
        silent = true;
      }
      return undefined;
    }, () => { again = "it hadn't answered"; }).catch(() => { /* on, and told once already */ }).then(() => {
      const ask = tvLook === look && again && look.looks % 2 === 0 && look.looks < LOOKS;
      if (tvLook === look && (look.looks === LOOKS || (ask && silent))) keepTvOn(silent ? 'silent' : again === "it hadn't answered" ? 'unanswered' : again ? 'off' : 'to-on');
      tvAskDone();
      if (!ask) return;
      look.asks++;
      tvWant('on', again + ', so asked it again to turn on and show the box');
    });
  }

  // Once the looks above are done, the TV is looked at every KEEP_MS for as
  // long as the show plays, as it can turn itself off, go to another input,
  // or say it is on with nothing on the screen (tvbox2's did). Said to be on,
  // it is told again to show the box; off, turning off, silent or not
  // answering, it is asked again to turn on and show the box. Logged only
  // when that changes. `tvKeep` while keeping: { at (when the next look is
  // due), was ('on', 'to-on', 'off', 'silent' or 'unanswered': the last
  // look), changed (the trouble last logged) }. Null when the TV isn't
  // wanted on for a show.
  const KEEP_MS = 2 * 60 * 1000;
  const KEEP_WHY = { off: 'it was off', silent: "it doesn't say whether it's on", unanswered: "it hadn't answered" };
  let tvKeep = null;
  function keepTvOn(was) {
    tvLook = null;
    tvKeep = { at: options.steady() + KEEP_MS, was, changed: KEEP_WHY[was] ? was : null }; // already logged
  }
  function lookAgainAtTv() {
    if (!tvKeep || tvLook || tvAsk.running || options.steady() < tvKeep.at) return;
    const keep = tvKeep;
    keep.at += KEEP_MS;
    tvAsk.running = 'look';
    let now = null;
    let seen = null;
    Promise.resolve().then(() => options.tvPower()).then((tv) => {
      if (tvKeep !== keep) return undefined;
      const power = tv && tv.power;
      now = power === 'on' || power === 'to-on' ? power : power ? 'off' : 'silent';
      if (power === 'on') seen = tv;
      return undefined;
    }, () => { now = 'unanswered'; }).then(() => {
      if (tvKeep !== keep || !now) return undefined;
      const was = keep.was;
      keep.was = now;
      if (now === 'on' && KEEP_WHY[was]) log("TV: it's on again.");
      if (now === 'on') keep.changed = null;
      if (seen) return Promise.resolve().then(() => options.showBox(seen)).catch(() => { /* asked again next time */ });
      return undefined;
    }).then(() => {
      tvAskDone();
      if (tvKeep !== keep || !KEEP_WHY[now]) return;
      tvWant('on', keep.changed === now ? null : KEEP_WHY[now] + ' during the show, so asked it again to turn on and show the box');
      keep.changed = now;
    });
  }

  function askTvOffForBlack() {
    if (!following) { tvLook = null; tvKeep = null; }
    if (following || tvAsk.offAsked || !clock.known) return;
    tvAsk.offAsked = true;
    tvWant('off', 'turned it off for black');
  }

  // ---------- The TV's power from a device's (roboPower) ----------

  // While roboPower is switched on for this box on the website, the TV is on
  // while the device plugged into it draws more than the threshold, and off
  // once it has drawn no more than that for DEVICE_OFF_MS, whatever is
  // playing. The first reading after switching it on (or starting) is acted
  // on at once. With no reading for NO_READING_MS the TV is left as it is;
  // when they come back, DEVICE_OFF_MS starts again.
  const DEVICE_OFF_MS = 5 * 1000; // a flicker doesn't turn the TV off
  const NO_READING_MS = 10 * 1000;
  // While following: { since (it started), tv (what it last asked: null,
  // 'on' or 'off'), drewAt (when the last reading above arrived), warned (no
  // readings) }. Times are the readings' own, so one that is the last for a
  // while doesn't go on counting.
  let following = null;
  const isFresh = (reading) => Boolean(reading) && options.steady() - reading.at < NO_READING_MS;

  function followDevice(threshold) {
    if (!following) {
      following = { since: options.steady(), tv: null, drewAt: null, warned: false };
      tvLook = null; // the TV is the device's now
      tvKeep = null;
    }
    const reading = options.readPowerSensor();
    if (!isFresh(reading)) {
      if (!following.warned && options.steady() - following.since >= NO_READING_MS) {
        log('WARNING: No reading from roboPower for ' + NO_READING_MS / 1000 + ' seconds: leaving the TV as it is.');
        following.warned = true;
      }
      return;
    }
    if (following.warned) {
      log('roboPower: reading again.');
      following.warned = false;
      following.drewAt = reading.at;
    }
    if (reading.power > threshold) {
      following.drewAt = reading.at;
      signal.off = false;
      const was = following.tv;
      following.tv = 'on';
      if (was !== 'on') tvWant('on', 'turned it on, the device is drawing power (' + reading.power + ')');
    } else if (following.tv === null || (following.tv === 'on' && reading.at - following.drewAt >= DEVICE_OFF_MS)) {
      following.tv = 'off'; // before asking: standbyFailed looks at it
      tvWant('off', 'turned it off, the device stopped drawing power');
    }
  }

  // Switched off: the shows have the TV again. One that is playing turns it
  // on, even if the device had (it may not have answered); black turns it
  // off on this same tick (askTvOffForBlack).
  function stopFollowing() {
    if (!following) return;
    following = null;
    signal.off = false;
    tvAsk.offAsked = false;
    if (active) askTvToShow();
  }

  // ---------- A screen without HDMI-CEC (a computer monitor) ----------

  // When the screen doesn't answer the ask to go to standby for roboPower's
  // device, the box turns its picture signal off instead, and the monitor
  // goes to sleep. What plays is set aside first, as for black. `off` is
  // whether the signal should be off, set at any time; the tick acts on it.
  // `closed` is whether it has been turned off and isn't back yet. `lost` is
  // whether it couldn't be turned back on (a monitor that dropped off the
  // HDMI port while asleep). `dark` is whether nothing may play on this tick.
  const signal = { off: false, closed: false, lost: false, dark: false, warned: null };

  // Looks at what the device wants now, not when the TV was asked.
  function standbyFailed() {
    if (following && following.tv === 'off') signal.off = true;
  }

  async function turnSignalOff() {
    try {
      await options.screen.power(false);
      Object.assign(signal, { closed: true, lost: false, warned: null });
      log('TV: turned its picture signal off, the device stopped drawing power.');
    } catch (e) {
      if (signal.warned !== e.message) log("WARNING: Couldn't turn the picture signal off: " + e.message);
      signal.warned = e.message;
      signal.off = false; // plays on, and is tried again when the device next stops
      // It may still go off, a moment after it was given up on.
      signal.closed = !(await options.screen.power(true).catch(() => false));
    }
  }

  // Each tick, before anything is shown: the signal is turned back on when
  // it should be. One that came back by itself is used.
  async function followSignal() {
    if (!signal.closed) return;
    if (signal.off) {
      if (signal.lost || !seen || !seen.on) return;
      log("WARNING: Couldn't keep the picture signal off.");
      Object.assign(signal, { off: false, closed: false });
      return;
    }
    let back = false;
    try { back = await options.screen.power(true); } catch (e) { /* tried again next tick */ }
    if (!back && !signal.lost) log("WARNING: The screen isn't there to turn back on. Trying until it is.");
    Object.assign(signal, { closed: !back, lost: !back });
    if (back) log('TV: turned its picture signal back on.');
  }

  // ---------- The player on the screen ----------

  // mpv needs a TV there to open its window. One it has open comes back with
  // a TV that was off, and it plays on meanwhile; but started with no TV, mpv
  // gives up, so nothing is queued until there is one (it would all be skipped
  // as broken). An idle mpv looks at force-window only when something has
  // played, so it plays this: a tenth of a second of black.
  const BLACK_CLIP = 'av://lavfi:color=c=black:s=64x64:d=0.1';
  const WINDOW_WAIT_MS = 1000; // it takes well under a tenth of that
  const OFF_SCREEN_MS = 30 * 1000;
  const PANEL = { width: 1920, height: 1080 }; // a TV's, when it can't say
  const steady = options.steady || (() => now().getTime());
  let seen = null; // the screen, as last looked at; null when it didn't answer
  let size = uprightSize(PANEL, turned); // as people see it
  let ready = false; // mpv has a window to play in
  let noTvSaid = false;
  let offScreenSince = null; // a TV is there, and the player isn't on it

  const hasWindow = async () => Boolean(await mpv.getProperty('vo-configured'));

  async function openWindow() {
    await mpv.command('set_property', 'force-window', true);
    await mpv.command('loadfile', BLACK_CLIP, 'replace');
    for (let ms = 0; ms < WINDOW_WAIT_MS && !(await hasWindow()); ms += 50) await wait(50);
    await mpv.command('stop');
    mpv.takeEvents(); // the clip's are nobody's
    return hasWindow();
  }

  // Each tick, before anything is shown.
  async function lookAtScreen() {
    try { seen = await options.screen.look(); } catch (e) { seen = null; }
    if (seen && seen.size) size = seen.size;
  }

  async function followWindow() {
    ready = await hasWindow();
    if (!ready && seen && seen.on && !((await mpv.getProperty('playlist')) || []).some((e) => e.current)) ready = await openWindow();
    if (!ready && seen && !seen.there && !noTvSaid) {
      noTvSaid = true;
      log('WARNING: There is no TV on the HDMI port. Nothing plays until there is.');
    }
    if (ready) noTvSaid = false;
    if (signal.off || signal.closed || (seen && (!seen.there || (ready && seen.shown)))) {
      offScreenSince = null;
      return;
    }
    if (offScreenSince === null) offScreenSince = steady();
    if (steady() - offScreenSince < OFF_SCREEN_MS) return;
    offScreenSince = null;
    options.restart("the player hasn't been on it for " + OFF_SCREEN_MS / 1000 + ' seconds');
  }

  // roboPower's reading for the website: { power, secondsAgo }, or null.
  function powerReading() {
    const reading = options.readPowerSensor ? options.readPowerSensor() : null;
    if (!isFresh(reading)) return null;
    return { power: reading.power, secondsAgo: Math.floor((options.steady() - reading.at) / 1000) };
  }

  // ---------- The address code ----------

  // A QR code of the website's address, drawn by mpv on top of the picture
  // (overlay-add, from raw pixels in a file) the whole time something
  // plays, in the corner that is bottom-right for someone looking at the
  // TV. Its place is also written to address-code.json beside the file.
  const codeSettings = options.config.addressCode;
  const codeUsed = Boolean(codeSettings && options.readAddress && options.makeAddressCode);
  const RUN_DIR = path.dirname(options.config.box.mpvSocket);
  const CODE_FILE = RUN_DIR + '/address-code.bgra';
  const CODE_STATE = RUN_DIR + '/address-code.json';
  const CODE_OVERLAY = 1;
  const code = { size: null, entry: null, hiding: false, shownAt: null, lastShow: null, lastMade: null, url: null, made: null, warned: null };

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

  // Makes the code, unless it is the one there is. Answers whether there is one.
  async function makeCode(url) {
    if (url === code.url) return true;
    code.lastMade = now().getTime();
    try {
      code.made = await options.makeAddressCode(url, codeSettings.size);
    } catch (e) {
      warnCode("Couldn't make the address code: " + e.message);
      return false;
    }
    writeText(CODE_FILE, code.made.pixels);
    code.url = url;
    log('Address code: ' + url);
    return true;
  }

  async function showCode() {
    code.lastShow = now().getTime(); // tried now: the next try is CODE_RETRY_MS on
    if (!logic.addressCodeOn()) return;
    const url = chatUrl(options.readAddress(), options.config.box.webPort);
    if (!url) return;
    if (!(await makeCode(url))) return;
    const { width, height } = code.size = size;
    const { size: side, stride } = code.made;
    const { x, y } = codeCorner(width, height, side, codeSettings.margin);
    await mpv.command('overlay-add', CODE_OVERLAY, x, y, CODE_FILE, 0, 'bgra', side, side, stride);
    code.shownAt = now().getTime();
    writeText(CODE_STATE, JSON.stringify({ showing: true, x, y, size: side, width, height, url }) + '\n');
  }

  // Each tick: up whenever something plays and the switch is on, and left
  // up from item to item (not redrawn, so it never blinks); redrawn when an
  // item starts with a new address. Also up while the screen is black only
  // because nothing in what is playing is there or fits the TV, so a phone
  // can still find the page and add something; redrawn there as soon as the
  // address changes. Down when switched off, and on a black chosen on the
  // website or by the schedule (no filter playing), so the TV is dark then.
  // Between items (no current
  // entry for a moment) it is left as it is. Taken down while the picture
  // of a website that hides it is on screen (not its note), and drawn again
  // as soon as the next item that isn't one starts.
  const CODE_RETRY_MS = 3000; // with no address or no code, try again this often
  async function followCode() {
    if (signal.dark || !logic.addressCodeOn() || (!active && !logic.addressCodeOnDark())) {
      code.entry = null;
      return hideCode();
    }
    // Turned, or another TV: its corner is somewhere else now.
    if (code.shownAt !== null && (code.size.width !== size.width || code.size.height !== size.height)) await hideCode();
    // Black: nothing in what plays is there or fits, or (when switched so)
    // nothing plays at all. The code stays up, drawn only when needed.
    if (!active || !logic.playlistItems(active).items.length) {
      code.entry = null;
      const url = chatUrl(options.readAddress(), options.config.box.webPort);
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
      code.hiding = pageHidesCode(entries[at].filename);
      if (code.hiding) return hideCode();
      const url = chatUrl(options.readAddress(), options.config.box.webPort);
      if (code.shownAt !== null && url === code.url) return;
      return showCode();
    }
    if (code.hiding) return;
    if (code.shownAt === null && (code.lastShow === null || now().getTime() - code.lastShow >= CODE_RETRY_MS)) await showCode();
  }

  // Whether the file on screen is the picture of a website whose filter
  // (any of those playing it) hides the address code.
  function pageHidesCode(file) {
    const site = active.siteOfFile[file];
    return Boolean(site) && !site.note && siteHidesCode(site.url);
  }
  const siteHidesCode = (url) => logic.sitesOf(active).some((s) => s.url === url && s.hideAddressCode);

  // ---------- The time and weather strip ----------

  // Two lines of OSD text (osd-overlay, ASS) drawn by mpv on top of the
  // picture while an item is on screen and the strip is switched on with a
  // place: the time, and the weather (overlay.js). Redrawn only when what it
  // says or where it goes changes, so once a minute. Down whenever the
  // screen is black. Its state is in strip.json.
  const STRIP_OVERLAY = 1;
  const STRIP_STATE = RUN_DIR + '/strip.json';
  const WEATHER_EVERY_MS = 15 * 60 * 1000;
  const strip = { event: null };
  const weather = { key: null, got: null, lastTry: null, fetching: null, failing: false, wasOn: false };

  async function hideStrip() {
    if (strip.event === null) return;
    strip.event = null;
    writeText(STRIP_STATE, JSON.stringify({ showing: false }) + '\n');
    await mpv.command('osd-overlay', STRIP_OVERLAY, 'none', '', 0, 0, 0, 'no', 'no');
  }

  // The weather for the place, fetched in the background (never awaited by
  // the tick): when switched on, at start, for a new place, and 15 minutes
  // after each try. An answer for a place no longer set is thrown away.
  function followWeather(setting) {
    const on = setting.show && setting.place && Boolean(options.fetchWeather);
    const wasOn = weather.wasOn;
    weather.wasOn = Boolean(on);
    if (!on) return;
    const place = setting.place;
    const key = place.latitude + ',' + place.longitude;
    if (key !== weather.key) Object.assign(weather, { key, got: null, lastTry: null, fetching: null });
    if (weather.fetching) return;
    const t = now().getTime();
    if (wasOn && weather.lastTry !== null && t - weather.lastTry < WEATHER_EVERY_MS) return;
    weather.lastTry = t;
    const run = Promise.resolve()
      .then(() => options.fetchWeather(place))
      .then((w) => {
        if (weather.key !== key) return;
        weather.got = Object.assign({}, w, { fetchedAt: now().getTime() });
        if (weather.failing) log('Weather is back.');
        weather.failing = false;
      }, (e) => {
        if (weather.key !== key) return;
        if (!weather.failing) log("WARNING: Couldn't fetch the weather: " + e.message);
        weather.failing = true;
      })
      .then(() => { if (weather.fetching === run) weather.fetching = null; });
    weather.fetching = run;
  }

  async function followStrip() {
    const setting = logic.readOverlay();
    followWeather(setting);
    if (!setting.show || !setting.place || !active || !logic.playlistItems(active).items.length) return hideStrip();
    const entries = (await mpv.getProperty('playlist')) || [];
    if (!entries.some((e) => e.current)) return; // between items: left as it is
    const { width, height } = size;
    const placement = overlay.stripPlacement(width, height);
    const lines = overlay.stripLines(now(), weather.got);
    const event = overlay.stripEvent(lines, placement);
    if (event === strip.event) return;
    strip.event = event;
    await mpv.command('osd-overlay', STRIP_OVERLAY, 'ass-events', event, width, height, 0, 'no', 'no');
    writeText(STRIP_STATE, JSON.stringify(Object.assign({ showing: true, lines, width, height }, placement)) + '\n');
  }

  // ---------- The live page in front ----------

  // While mpv is on a website's picture, the page itself is in front of it
  // if it is ready (page_slots.js). mpv goes on behind it, and keeps the time.
  const slots = options.pages ? createPageSlots({ pages: options.pages, screen: options.screen, log, now: () => now().getTime() }) : null;
  const DRAWN_MS = 2000; // mpv draws an item's first frame well within this
  const drawing = { since: null }; // since when mpv has had an item it hasn't drawn yet

  // What goes over a page, as mpv has it over everything else. A page's
  // pixels are bigger than the TV's own on a 4K one.
  function overPage(url) {
    const k = Math.min(size.width, size.height) / PICTURE_SIZE.portrait[0];
    const coded = codeUsed && code.made && logic.addressCodeOn() && !(active && siteHidesCode(url));
    const setting = logic.readOverlay();
    const lines = setting.show && setting.place ? overlay.stripLines(now(), weather.got) : null;
    return {
      key: JSON.stringify([coded && code.url, lines, k, size]),
      code: coded ? { pixels: code.made.pixels.toString('base64'), size: code.made.size, side: code.made.size / k, margin: codeSettings.margin / k } : null,
      strip: lines && {
        lines: overlay.stripParts(lines),
        size: overlay.stripPlacement(size.width, size.height).size / k,
        margin: overlay.stripPlacement(size.width, size.height).x / k,
        outline: overlay.OUTLINE * size.height / k,
      },
    };
  }

  // Brings what mpv is on now to the front: a website's page at once, and
  // the player once it has drawn what it is on, or has nothing to play.
  async function frontNow(stopped) {
    if (seen && !seen.there) return;
    const entry = ((await mpv.getProperty('playlist')) || []).find((e) => e.current);
    if (!entry && active && !stopped && !idle) return; // between items
    const site = entry && active && !signal.dark ? active.siteOfFile[entry.filename] : null;
    const url = site && !site.note ? site.url : null;
    const undrawn = entry && drawing.since !== null && now().getTime() - drawing.since < DRAWN_MS;
    if (!(url && slots.live(url)) && undrawn && slots.inFront()) return;
    await slots.bring(url, overPage);
  }

  // Asked for again while it runs, it runs once more after.
  let fronting = null;
  let frontAgain = null;
  function followFront(stopped = false) {
    if (!slots) return Promise.resolve();
    if (fronting) {
      frontAgain = { stopped: stopped || Boolean(frontAgain && frontAgain.stopped) };
      return fronting;
    }
    fronting = (async () => {
      for (let next = { stopped }; next; next = frontAgain) {
        frontAgain = null;
        try { await frontNow(next.stopped); } catch (e) { /* mpv or the screen: tried again next tick */ }
      }
      fronting = null;
    })();
    return fronting;
  }
  if (slots) {
    mpv.onEvent = ({ event }) => {
      if (event === 'start-file') drawing.since = now().getTime();
      else if (event === 'playback-restart' || event === 'idle') drawing.since = null;
      else return;
      followFront(event === 'idle');
    };
  }

  // Each tick, last.
  async function followPages() {
    if (!slots) return;
    if (!active || signal.dark || !logic.sitesOf(active).length) {
      slots.stop().catch(() => {}); // not waited for either
      return;
    }
    slots.tick(overPage);
    followFront(); // not waited for: a page that hangs doesn't hold up the box
  }

  // ---------- Websites ----------

  // A filter's websites take turns with its items (logic.playlistItems):
  // each turn shows a picture of the site, which is kept here, taken at the
  // TV's size (options.webshot(url, width, height, signal, filterName) ->
  // promise of the picture's path, or of { file, refused } when it is a
  // note for a site that refused the box; signal stops it). Each site is
  // taken again every refreshMinutes, and as soon as Chromium is free for a
  // new address or when the TV is turned (until then its picture at the old
  // shape stays). One Chromium runs at a time, in the background (up to a
  // minute), and its picture is used from the tick after. A page that can't
  // be loaded keeps its last picture, and is tried again on the refresh; one
  // with no picture yet is tried again a minute after the failed try ended. A
  // replaced picture is deleted once mpv is past it.
  const MISSING_RETRY_MS = 60 * 1000; // a site with no picture yet, or a bad one, after that try
  // A half-loaded page, or a site's refusal, doesn't replace a good picture
  // until it has gone on this long (a site may really be like that now).
  const BAD_HOLD_MS = 60 * 60 * 1000;
  const SAVE_EVERY_MS = 60 * 60 * 1000; // a picture is kept on the card this often, to spare it
  const savedAt = {}; // website url + shape -> when its picture was last kept there
  const VIDEO_HOLD_MS = 60 * 60 * 1000; // a video on a page puts off loading it again for this long
  const SHORT_TURN = 60; // seconds: a page isn't changed in the middle of one
  let chromiumBusy = false; // Chromium is running

  // Pages the box hosts (pages.js): opened by the box's current IP, so links
  // a page makes from its own address (a QR code) work on any phone, and
  // taken again PAGE_QUIET_MS after the last change to their files, and at once
  // when the box has another IP. With none, a page stays as it was opened.
  const PAGE_QUIET_MS = 5 * 1000;
  const pageChangedAt = {}; // page name -> when its files last changed
  const NO_IP = '127.0.0.1'; // the box itself: what a page is opened at until there is a network
  const ownName = () => ((options.hostname || require('os').hostname()) + '.local').toLowerCase();
  const ownIp = () => (options.readAddress && options.readAddress()) || NO_IP;
  function ownAddress(url) {
    let u;
    try { u = new URL(url); } catch (e) { return url; }
    if (u.hostname.toLowerCase() !== ownName()) return url;
    u.hostname = ownIp();
    return u.href;
  }
  const hostedPage = (url) => logic.hostedPage(url, [ownName(), ownIp()]);
  function pageChanged(name) { pageChangedAt[name] = now().getTime(); }
  // When a website is due for a change to its page that no picture shows
  // yet; a minute after a try for it that failed.
  function changeDueAt(site, st) {
    const retryAt = () => (st.tried.ended || st.tried.at) + MISSING_RETRY_MS;
    const address = ownAddress(site.url);
    if (ownIp() !== NO_IP && st.picturedFrom && st.picturedFrom !== address) return st.tried.from === address ? retryAt() : 0;
    const page = hostedPage(site.url);
    const at = page && Object.prototype.hasOwnProperty.call(pageChangedAt, page) ? pageChangedAt[page] : null;
    if (at === null || (st.pictured !== null && at < st.pictured)) return Infinity;
    return at >= st.tried.at ? at + PAGE_QUIET_MS : retryAt();
  }

  function hostOf(url) {
    try { return new URL(url).host; } catch (e) { return url; }
  }

  function removeFile(file) {
    try { if (options.removeFile) options.removeFile(file); } catch (e) { /* gone already */ }
  }

  // The playlist's state for each site (logic.createPlaylist declares it).
  function siteState(playlist) {
    return playlist.sites;
  }

  // A picture no longer used: deleted once mpv no longer has it (cleanPictures).
  function retire(playlist, file) {
    if (file) playlist.oldPictures.push(file);
  }

  // A site has left what plays: its Chromium is stopped and its pictures go.
  function dropSite(playlist, url) {
    const st = playlist.sites[url];
    delete playlist.sites[url];
    st.dropped = true;
    if (st.stop) st.stop.abort(); // Chromium needn't finish
    if (st.done && st.done.slot) slots.release(st.done.slot);
    if (slots) slots.forget(url);
    if (st.done && st.done.file) removeFile(st.done.file);
    const pic = playlist.sitePictures[url];
    delete playlist.sitePictures[url];
    if (pic) retire(playlist, pic.file);
  }

  // The filter stopped (mpv is stopped next): every picture goes.
  function dropSites(playlist) {
    siteState(playlist);
    for (const url of Object.keys(playlist.sites)) dropSite(playlist, url);
    for (const file of playlist.oldPictures) { removeFile(file); delete playlist.siteOfFile[file]; }
    playlist.oldPictures = [];
  }

  // Deletes the replaced pictures mpv no longer has.
  async function cleanPictures(playlist) {
    if (!playlist.oldPictures.length) return;
    const queued = new Set(((await mpv.getProperty('playlist')) || []).map((e) => e.filename));
    playlist.oldPictures = playlist.oldPictures.filter((file) => {
      if (queued.has(file)) return true;
      removeFile(file);
      delete playlist.siteOfFile[file];
      return false;
    });
  }

  // A picture that has arrived for a site: used from now on (in place of its
  // last one) if it is for the TV's shape, otherwise deleted; a failure is
  // warned about once until a load works again. Answers whether it is the
  // site's first picture.
  function usePicture(playlist, st, site, shape) {
    const { file, error, refused, incomplete, video, shape: takenFor, slot } = st.done;
    st.done = null;
    const first = usePictureOnly(playlist, st, site, shape, { file, error, refused, incomplete, video, takenFor });
    if (slot) {
      // The page is shown only if its own picture is.
      const used = playlist.sitePictures[site.url];
      if (refused && used && used.note) slots.forget(site.url);
      if (!refused && file && used && used.file === file) slots.keep(slot, site.url);
      else slots.release(slot);
    }
    return first;
  }

  function usePictureOnly(playlist, st, site, shape, { file, error, refused, incomplete, video, takenFor }) {
    if (takenFor !== shape) {
      if (file) removeFile(file); // for a shape gone meanwhile: neither used nor warned about
      return false;
    }
    const url = site.url;
    let last = playlist.sitePictures[url];
    let first = false;
    if ((error || refused || incomplete) && !last) {
      // Nothing to show yet: the last good picture from before, if one was kept.
      const kept = keptPicture(url, shape);
      if (kept) {
        last = playlist.sitePictures[url] = { file: kept, shape, note: false, good: true, saved: true };
        playlist.siteOfFile[kept] = { url, note: false };
        first = true;
      }
    }
    if (error) {
      if (!st.failing) log("WARNING: Couldn't load " + url + ' for ' + site.filter + ': ' + error);
      st.failing = true;
      st.badSince = null;
      return first;
    }
    if (refused || incomplete) {
      const at = now().getTime();
      if (st.badSince === null) st.badSince = at;
      if (last && last.good && last.shape === shape && at - st.badSince < BAD_HOLD_MS) {
        removeFile(file);
        if (!st.failing) {
          log('WARNING: ' + (refused ? hostOf(url) + " won't let the box show it (" + refused + ')'
            : 'Only part of ' + url + ' loaded for ' + site.filter + ' (' + incomplete + ')') + '; keeping its last picture.');
        }
        st.failing = true;
        return first;
      }
    } else {
      st.badSince = null;
    }
    if (refused) {
      // A note in place of the site, which won't let the box in.
      if (st.refusedUrl !== url) {
        log('WARNING: ' + hostOf(url) + " won't let the box show it (" + refused + '); showing a note on the TV instead.');
      }
      st.refusedUrl = url;
    } else if (incomplete) {
      if (!st.failing) log('WARNING: Only part of ' + url + ' loaded for ' + site.filter + ' (' + incomplete + '); showing it until it loads whole.');
    } else {
      if (st.failing || st.refusedUrl === url) log('Loaded ' + url + ' for ' + site.filter + ' again.');
      st.refusedUrl = null;
    }
    st.failing = Boolean(incomplete);
    const good = !refused && !incomplete;
    if (last) retire(playlist, last.file);
    playlist.sitePictures[url] = { file, shape, note: Boolean(refused), good, video }; // video: how long the longest on the page is
    playlist.siteOfFile[file] = { url, note: Boolean(refused) };
    if (good) keepPicture(url, shape, file);
    return !last;
  }

  // A site's good picture is kept on the card, so that a box started with no
  // network, or a filter starting in an outage, still has one to show.
  function keepPicture(url, shape, file) {
    const key = url + ' ' + shape;
    const at = now().getTime();
    if (!options.savePicture || (savedAt[key] !== undefined && Math.abs(at - savedAt[key]) < SAVE_EVERY_MS)) return;
    savedAt[key] = at;
    try { options.savePicture(url, shape, file); } catch (e) { log("WARNING: Couldn't keep the picture of " + url + ': ' + e.message); }
  }

  function keptPicture(url, shape) {
    try { return options.savedPicture ? options.savedPicture(url, shape) : null; } catch (e) { return null; }
  }

  // Whether the videos on a site's page start again at each turn, as what
  // plays has it now.
  function wholeVideoOf(url) {
    return Boolean(active && logic.sitesOf(active).some((site) => site.url === url && site.wholeVideo));
  }

  // Starts Chromium on a site at the TV's shape; what it gives is kept in
  // st.done for the next tick.
  function takePicture(st, site, shape, at, slot) {
    chromiumBusy = true;
    const from = ownAddress(site.url);
    st.tried = { shape, at, from, ended: null }; // from: the address it was given; ended: when Chromium finished
    const [width, height] = PICTURE_SIZE[shape] || PICTURE_SIZE.portrait;
    st.stop = new AbortController();
    const finish = (result) => {
      chromiumBusy = false;
      st.tried.ended = now().getTime();
      if (result.file) Object.assign(st, { pictured: st.tried.at, picturedFrom: from });
      st.tried.bad = Boolean(result.error || result.refused || result.incomplete);
      st.stop = null;
      if (st.dropped) {
        if (result.slot) slots.release(result.slot);
        if (result.file) removeFile(result.file);
        return;
      }
      st.done = Object.assign(result, { shape });
    };
    Promise.resolve()
      .then(() => (slot
        ? slots.load(slot, from, width, height, { signal: st.stop.signal, filterName: site.filter, over: overPage(site.url), whole: () => wholeVideoOf(site.url) })
        : options.webshot(from, width, height, st.stop.signal, site.filter)))
      .then((got) => finish(typeof got === 'string' ? { file: got } : got), (e) => finish({ error: e.message }));
  }

  // Keeps the pictures of what plays up to date: sites gone are dropped,
  // pictures that arrived are used, and Chromium is started on the site
  // most in need: one with no picture at the TV's shape first, then the one due
  // that comes up soonest, once it is among the next things mpv plays. A site
  // is due on its refresh, when its page is gone, or, with no picture yet, a minute
  // after its last try ended (so is one that half loaded, or that shows a
  // picture kept from before). Answers whether a site got its first picture.
  async function keepSitePictures(playlist) {
    const states = siteState(playlist);
    const sites = options.webshot || slots ? logic.sitesOf(playlist) : [];
    const wanted = new Set(sites.map((site) => site.url));
    for (const url of Object.keys(states)) if (!wanted.has(url)) dropSite(playlist, url);
    const shape = logic.readScreen();
    const at = now().getTime();
    let first = false;
    for (const site of sites) {
      const st = states[site.url] || (states[site.url] = { tried: null, pictured: null, picturedFrom: null, done: null, stop: null, failing: false, refusedUrl: null, badSince: null, dropped: false });
      if (st.done && usePicture(playlist, st, site, shape)) first = true;
    }
    if (chromiumBusy || (slots && seen && !seen.there)) return first; // with no TV a page has no window
    const waiting = sites.filter((site) => !states[site.url].done);
    // No picture at the TV's shape, and not yet tried at it.
    const unshaped = waiting.find((site) => {
      const pic = playlist.sitePictures[site.url];
      const t = states[site.url].tried;
      return (!pic || pic.shape !== shape) && (!t || t.shape !== shape);
    });
    // Where each is in what mpv plays next: 0 for the one on the TV, by itself.
    const entries = (await mpv.getProperty('playlist')) || [];
    const from = entries.findIndex((e) => e.current);
    const urlOf = (e) => (playlist.siteOfFile[e.filename] || { url: null }).url;
    const onTv = from === -1 ? null : urlOf(entries[from]);
    const order = from === -1 ? [] : entries.slice(from + 1).map(urlOf);
    const alone = onTv !== null && logic.playlistItems(playlist).items.length === 1;
    if (alone) order.unshift(onTv);
    const turn = (site) => (order.includes(site.url) ? order.indexOf(site.url) : Infinity);
    // When a site is due. Every try has ended here (Chromium isn't busy); t.at
    // is only a fallback. A page that only half loaded is tried again as soon
    // as one with no picture.
    const dueAt = (site) => {
      const st = states[site.url];
      const t = st.tried;
      const pic = playlist.sitePictures[site.url];
      if (!pic || pic.saved || (st.badSince !== null && !pic.note)) return (t.ended || t.at) + MISSING_RETRY_MS;
      const due = t.at + site.refreshMinutes * 60 * 1000;
      if (!slots || pic.note || slots.live(site.url)) return due;
      // Its page isn't ready, as another needed the place, or it stopped.
      if (t.bad) return Math.min(due, (t.ended || t.at) + MISSING_RETRY_MS);
      return Math.min(due, slots.stoppedAt(site.url) !== undefined ? t.at + MISSING_RETRY_MS : t.at);
    };
    // One that isn't about to be shown can wait, and one on the TV isn't
    // loaded again while a video on it plays, or in the middle of a short turn.
    const ready = (site) => {
      if (at >= changeDueAt(site, states[site.url])) return true;
      const due = dueAt(site);
      if (at < due) return false;
      if (!playlist.sitePictures[site.url]) return true;
      if (turn(site) === Infinity) return false;
      const front = slots && slots.inFront();
      if (!front || front.url !== site.url || front.old) return true;
      if (!alone && site.showSeconds < SHORT_TURN) return false;
      return front.plays === false || at >= due + VIDEO_HOLD_MS;
    };
    // Those with nothing to show first, the one that has waited longest before
    // the others, so none is starved; then the one that comes up soonest.
    const missing = (site) => !playlist.sitePictures[site.url];
    const due = (unshaped ? [unshaped] : waiting.filter(ready).sort((x, y) => missing(y) - missing(x) ||
      (missing(x) ? dueAt(x) - dueAt(y) : (turn(x) === turn(y) ? dueAt(x) - dueAt(y) : turn(x) - turn(y)))));
    for (const site of due) {
      const slot = slots && slots.pick(site.url, order, unshaped === site || missing(site), onTv);
      if (slots && !slot) continue;
      takePicture(states[site.url], site, shape, at, slot);
      break;
    }
    return first;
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
    await options.screen.turn(degrees);
    turned = degrees;
    size = uprightSize(PANEL, degrees);
    await lookAtScreen();
    const over = logic.readFlip()[orientation] ? ', turned over' : '';
    log('Screen: ' + orientation + over + ' (the picture turned ' + degrees + ' degrees).');
    if (!turning) return; // the same shape: nothing to refit
    const entries = (await mpv.getProperty('playlist')) || [];
    const onScreen = entries.find((e) => e.current);
    if (onScreen && !(active && active.siteOfFile[onScreen.filename])) {
      const fills = logic.isPhotoFile(onScreen.filename) && logic.photoFills(onScreen.filename, orientation);
      await mpv.command('set_property', 'panscan', fills ? 1 : 0);
    }
    await refilterNow();
  }

  async function tickNow() {
    const tilt = logic.readTilt();
    if (tilt.on) await followTilt(tilt);
    else Object.assign(switchState, { seen: null, since: 0, acted: null, warned: false, closed: null });
    const power = logic.readPower();
    if (power.on && options.readPowerSensor) followDevice(power.threshold);
    else stopFollowing();
    await lookAtScreen();
    await followSignal();
    await followWindow();
    const orientation = logic.readScreen();
    if (orientation !== facing || logic.rotationFor(orientation) !== turned) await turnFor(orientation);

    followClock();
    const choice = clock.known
      ? logic.whatToShow(logic.readFilters(), now(), overrideState)
      : logic.whatToShowWithoutClock(logic.readFilters(), now(), overrideState) || { filter: null, status: CLOCK_NOT_SET };

    if (choice.status !== status) {
      status = choice.status;
      log('Now showing: ' + status);
      writeText(logic.STATUS_PATH, status + '\n');
    }

    // Nothing plays while the picture signal is off, or about to be.
    // Looked at once: an ask can fail at any time, and what plays is set
    // aside first.
    signal.dark = signal.off || signal.closed;
    const name = signal.dark ? null : choice.filter;
    if (name !== activeName) {
      const leaving = active;
      if (leaving) logic.setAside(leaving);
      idle = false;
      await blank();
      if (leaving) dropSites(leaving); // its pictures go once mpv has let go of them
      activeName = name;
      if (name) {
        if (!playlists[name]) playlists[name] = logic.createPlaylist(name);
        active = playlists[name];
        askTvToShow();
      } else {
        active = null;
      }
    }

    if (active) {
      // A site's first picture takes its place in the round at once, not
      // after what was queued while it was being taken (a lone video, three
      // times over).
      if (await keepSitePictures(active)) await refilterNow();
      if (ready) {
        idle = !(await logic.keepPlaying(active, mpv));
        await cleanPictures(active);
      }
    } else {
      mpv.takeEvents(); // nothing to report while black
      askTvOffForBlack();
    }
    if (codeUsed) await followCode();
    if (codeUsed && slots && active && logic.addressCodeOn()) {
      // Ready before the first page that has it comes up.
      const url = chatUrl(options.readAddress(), options.config.box.webPort);
      if (url && url !== code.url && (code.lastMade === null || now().getTime() - code.lastMade >= CODE_RETRY_MS)) await makeCode(url);
    }
    await followStrip();
    await followPages();
    if (signal.dark && signal.off && (!signal.closed || signal.lost)) await turnSignalOff();
    lookAtTv();
    lookAgainAtTv();
  }

  // An upload is about to be deleted: take it out of mpv's playlist first,
  // so mpv moves on cleanly instead of failing on a missing file.
  async function dropFileNow(file) {
    const entries = (await mpv.getProperty('playlist')) || [];
    for (let i = entries.length - 1; i >= 0; i--) {
      if (entries[i].filename === file) await mpv.command('playlist-remove', i);
    }
  }

  // Filters have new names (a Map of old to new): what is on goes on under the
  // new one, rather than starting over. Done at once, before the next tick.
  function renamed(names) {
    const now = (name) => name.split(' + ').map((part) => names.get(part) || part).join(' + ');
    for (const [name, playlist] of Object.entries(playlists)) {
      if (now(name) === name) continue;
      delete playlists[name];
      playlist.name = now(name);
      playlists[playlist.name] = playlist;
    }
    if (activeName) activeName = now(activeName);
  }

  // Filters were saved on the website (or an upload removed). While
  // a filter plays, the queue behind the item on screen is rebuilt from its
  // items as they are now; an item on screen that no longer belongs gives
  // way to the next one after it, queued first so mpv moves straight on to
  // it rather than going black.
  let refilterWaiting = null;
  async function refilterNow() {
    if (!active || !ready) return;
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
    // Where the entry on screen was in the round: the last one queued, less
    // those queued behind it.
    const onScreenIndex = active.lastQueued ? Math.max(0, active.lastQueued.index - (entries.length - 1 - current)) : 0;
    for (;;) {
      const now = (await mpv.getProperty('playlist')) || [];
      const at = now.findIndex((e) => e.current);
      if (at === -1) return; // mpv went idle meanwhile: the next tick starts afresh
      onScreen = now[at].filename; // what is on screen by now
      if (at >= now.length - 1) break;
      await mpv.command('playlist-remove', now.length - 1);
    }
    // What is on screen, by its place in the round (a website's picture by
    // its site, so a refreshed one still belongs).
    const key = logic.keyOf(active, onScreen);
    const items = logic.playlistItems(active).items;
    const place = items.findIndex((v) => v.key === key);
    if (place !== -1) {
      active.lastQueued = { name: items[place].name, path: items[place].path, key, index: place };
      idle = !(await logic.keepPlaying(active, mpv));
      return;
    }
    // It no longer belongs: the entry after it (or the first).
    const gone = { name: onScreen.split('/').pop(), path: onScreen, key, index: onScreenIndex };
    active.resumeAt = items.length ? logic.nextVideo(items, gone) : null;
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
    pageChanged, // a page the box hosts was changed (pages.js)
    // Several saves in a row (tagging one item after another) need one
    // rebuild, not one each: a rebuild still waiting to start covers them all.
    renamed,
    refilter: () => {
      if (refilterWaiting) return refilterWaiting;
      refilterWaiting = serially(() => { refilterWaiting = null; return refilterNow(); });
      return refilterWaiting;
    },
    snapshot,
    fronted: () => (fronting || Promise.resolve()).then(() => slots && slots.settled()), // for the tests
    powerReading,
    logic,
  };
}

// When mpv or what holds the screen exits, the box exits too, so systemd
// starts all of it again fresh.
function watchMpv(child, { log, exit }) {
  child.on('exit', (code, signal) => {
    log('ERROR: mpv stopped (' + howEnded(code, signal) + '). Exiting so the box restarts.');
    exit(1);
  });
}

function restartScreen(why, { log, exit }) {
  log('ERROR: The screen stopped (' + why + '). Exiting so the box restarts.');
  exit(1);
}

function watchScreen(screen, { log, exit }) {
  screen.child.on('exit', (code, signal) => {
    restartScreen(howEnded(code, signal), { log, exit: () => {} });
    const words = screen.lastWords();
    if (words.length) log('Its last words: ' + words.join(' | '));
    exit(1);
  });
}

// The screen, then mpv on it. `write` takes what mpv says, for the log.
async function startAll(config, { startScreen, connect, log, exit, write }) {
  const { mpvArgs, watchDrawing } = require('./mpv.js');
  const { box } = config;
  const screen = await startScreen({ rotate: box.rotate, dir: path.dirname(box.mpvSocket), log });
  watchScreen(screen, { log, exit });
  try { fs.rmSync(box.mpvSocket, { force: true }); } catch (e) { /* not there */ }
  const child = screen.start('mpv', mpvArgs(box, config));
  watchMpv(child, { log, exit });
  if (child.stdout) watchDrawing(child, { log, write });
  return { screen, mpv: await connect(box.mpvSocket) };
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
    // With `sure`, it is on the card, and not only in memory, once this returns.
    writeText(p, text, sure = false) {
      const tmp = p + '.tmp.' + process.pid;
      fs.writeFileSync(tmp, text, { flush: sure });
      fs.renameSync(tmp, p);
      if (!sure) return;
      const folder = fs.openSync(p.slice(0, p.lastIndexOf('/')), 'r');
      try { fs.fsyncSync(folder); } finally { fs.closeSync(folder); }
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
  const { connect } = require('./mpv.js');
  const { startScreen } = require('./screen.js');
  const { startWebsite } = require('./website.js');
  const { readMediaSize } = require('./media_size.js');
  const { readTiltSwitch } = require('./tilt.js');
  const { boxAddress, makeAddressCode } = require('./address_code.js');
  const { takePagePicture, clearLeftovers, savePicture, savedPicture } = require('./webshot.js');
  const { LivePage } = require('./live_page.js');
  const { createSmallPictures } = require('./small_picture.js');
  const { wakeTv, sleepTv, tvPower, showBox } = require('./cec.js');
  const { createPowerReader, openPort } = require('./power_sensor.js');
  const box = config.box;
  const io = realIo();
  const videoRoot = box.videoRoot || path.join(os.homedir(), 'video-scheduler');
  fs.mkdirSync(videoRoot, { recursive: true });

  const ending = { log: io.log, exit: (code) => process.exit(code) };
  const { screen, mpv } = await startAll(config, Object.assign({ startScreen, connect, write: (text) => process.stdout.write(text) }, ending));

  clearLeftovers(); // from a run cut short by a restart
  // and pages' browsers and pictures from before it (on /run, which a reboot clears anyway)
  for (const n of io.listFolder(path.dirname(box.mpvSocket)) || []) if (/^browser-\d/.test(n)) fs.rmSync(path.join(path.dirname(box.mpvSocket), n), { recursive: true, force: true });
  const webDir = path.dirname(box.mpvSocket) + '/web';
  try { for (const n of fs.readdirSync(webDir)) fs.rmSync(path.join(webDir, n), { force: true }); } catch (e) { /* none yet */ }
  // roboPower's readings are timed by a clock that only goes forward: the
  // Pi's own jumps when the network sets it.
  const steady = () => performance.now();
  const powerReader = createPowerReader({
    listDir: io.listFolder,
    open: openPort,
    steady,
    log: io.log,
    quiet: () => !player.logic.readPower().on, // a box without one never hears of it
    later: setTimeout,
  });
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
    fetchWeather: (place) => overlay.fetchWeather(place), // Open-Meteo, for the time and weather strip
    wakeTv: () => wakeTv(), // HDMI-CEC: turn the TV on and to the box, for a show or roboPower's device
    tvPower: () => tvPower(), // HDMI-CEC: whether the TV is on, after asking it for a show
    showBox: (tv) => showBox(tv), // HDMI-CEC: to the box's input, once the TV is on
    sleepTv: () => sleepTv(), // HDMI-CEC: turn the TV off, for black or roboPower's device
    screen,
    restart: (why) => restartScreen(why, ending),
    readPowerSensor: powerReader.latest, // roboPower, for a TV that follows a device
    steady,
    // Websites run in these, on the screen's workspaces after the player's.
    pages: [2, 3].map((workspace) => new LivePage({ screen, workspace, dir: path.dirname(box.mpvSocket), pictures: webDir })),
    // Its last good pictures, kept on the card for a start with no network.
    savePicture: (url, shape, file) => savePicture(videoRoot + '/.web-pictures', url, shape, file),
    savedPicture: (url, shape) => savedPicture(videoRoot + '/.web-pictures', url, shape, webDir),
  }));
  io.log('Started. Videos: ' + videoRoot);
  powerReader.start();
  const filters = player.logic.readFilters();
  if (filters.length) io.log('Playlists: ' + filters.map((f) => f.name).join(', '));

  startWebsite(Object.assign({}, io, {
    config,
    videoRoot,
    mediaSize: readMediaSize, // to say each upload's measured shape
    readAddress: () => boxAddress(), // for the address code switch
    now: () => new Date(),
    clockIsSet: () => fs.existsSync(box.clockFile), // the chat's daily limit needs the date
    beforeRemove: player.dropFile,
    filtersChanged: player.refilter,
    renamed: player.renamed,
    snapshot: player.snapshot, // a picture of the TV, for GET /api/tv
    smallPicture: createSmallPictures(), // of an upload, for an agent
    pagePicture: createSmallPictures({ size: 1600, shrinkOnly: true, timeout: 30 * 1000 }), // for a page, or of one
    // A page the box hosts, without the TV. Its file is the website's to clear.
    pageShot: (url, width, height) => takePagePicture(url, width, height, { dir: webDir }),
    softwareVersion: () => io.readText(require('path').join(__dirname, 'version')), // noted by setup
    powerReading: player.powerReading, // roboPower's reading, beside its switch
    pageChanged: player.pageChanged, // a hosted page's website is taken again soon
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

module.exports = { createPlayer, watchMpv, watchScreen, restartScreen, startAll, realIo };

if (require.main === module) {
  main().catch((e) => {
    console.log(new Date().toLocaleString('en-US') + '  ERROR: ' + (e.stack || e));
    process.exit(1);
  });
}
