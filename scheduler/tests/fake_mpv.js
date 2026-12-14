// A fake mpv for the tests: an in-memory playlist that behaves like mpv's
// for the commands the box uses. Not a test file itself.
'use strict';
const { EventEmitter } = require('events');

class FakeMpv {
  constructor() {
    this.entries = []; // { id, filename }
    this.pos = -1; // index of the playing entry; -1 when idle
    this.nextId = 1;
    this.events = [];
    this.commands = [];
    this.props = {}; // properties set with set_property
    this.overlays = {}; // id -> the overlay-add arguments after the id
    this.osd = { width: 1920, height: 1080 }; // the panel, as mpv's OSD has it
    this.output = true; // mpv has the screen open
    this.outputSoon = null; // what it will be once it has been looked at (vo-configured) again: mpv takes a moment
    this.osdOverlays = {}; // id -> { format, data, resX, resY } for osd-overlay
  }

  async command(...args) {
    this.commands.push(args);
    const [name, ...rest] = args;
    if (name === 'loadfile') {
      const [filename, mode, index, options] = rest;
      if (mode === 'replace' && filename.startsWith('av://lavfi:color=c=black')) {
        // The box's black clip: over at once here. Only then does an idle
        // mpv look at force-window; one that should keep the screen has it
        // from the moment the clip plays.
        if (this.stuckOutput) return null;
        this.entries = [{ id: this.nextId++, filename, options: '' }];
        this.pos = -1;
        // With no screen there, opening it fails, and mpv gives up on
        // force-window until told again.
        if (this.noScreen) this.props['force-window'] = false;
        this.outputSoon = this.props['force-window'] !== false;
        this.events.push({ event: 'end-file', reason: 'error', file_error: 'the clip', playlist_entry_id: this.entries[0].id });
        return null;
      }
      if (mode !== 'append-play') throw new Error('fake mpv only supports append-play');
      if (index !== undefined && index !== -1) throw new Error('fake mpv only appends at the end');
      this.entries.push({ id: this.nextId++, filename, options: options || '' });
      if (this.pos === -1) this.pos = this.entries.length - 1;
      if (this.noScreen && !this.output) throw new Error('an item was queued with no screen to show it on');
      this.output = true;
    } else if (name === 'playlist-remove') {
      const i = rest[0];
      if (i < 0 || i >= this.entries.length) throw new Error('error running command');
      this.entries.splice(i, 1);
      if (this.pos > i) this.pos--;
      // Like mpv: removing the playing entry plays the next one, if any.
      else if (this.pos === i && i >= this.entries.length) this.pos = -1;
    } else if (name === 'set_property') {
      this.props[rest[0]] = rest[1];
    } else if (name === 'overlay-add') {
      this.overlays[rest[0]] = rest.slice(1);
    } else if (name === 'osd-overlay') {
      // Positional, as the box sends it: id, format, data, res_x, res_y, z, hidden, compute_bounds.
      const [id, format, data, resX, resY] = rest;
      if (format === 'none') delete this.osdOverlays[id];
      else if (format === 'ass-events') this.osdOverlays[id] = { format, data, resX, resY };
      else throw new Error('fake mpv only knows ass-events and none');
    } else if (name === 'overlay-remove') {
      delete this.overlays[rest[0]];
    } else if (name === 'screenshot-to-file') {
      // Like mpv: saves what's drawn to the file (through onScreenshot), or
      // fails when told to (screenshotError).
      if (this.screenshotError) throw new Error(this.screenshotError);
      if (this.onScreenshot) this.onScreenshot(rest[0], rest[1]);
    } else if (name === 'stop') {
      this.entries = [];
      this.pos = -1;
    } else {
      throw new Error('fake mpv does not know ' + name);
    }
    return null;
  }

  async getProperty(name) {
    if (name === 'osd-width') return this.osd.width;
    if (name === 'osd-height') return this.osd.height;
    if (name === 'vo-configured') {
      const was = this.output;
      if (this.outputSoon !== null) this.output = this.outputSoon;
      this.outputSoon = null;
      return was;
    }
    if (name !== 'playlist') throw new Error('fake mpv does not know property ' + name);
    return this.entries.map((e, i) => Object.assign({}, e, i === this.pos ? { current: true, playing: true } : {}));
  }

  takeEvents() {
    const e = this.events;
    this.events = [];
    return e;
  }

  // ---- Test controls ----

  // The paths in mpv's playlist, in order.
  files() { return this.entries.map((e) => e.filename); }

  // The playing path, or null when idle.
  playing() { return this.pos === -1 ? null : this.entries[this.pos].filename; }

  // The playing video ends normally; mpv moves on (idle after the last one).
  finish() { this.advance('eof'); }

  // mpv can't play the current video: it reports an error and moves on.
  fail() { this.advance('error'); }

  advance(reason) {
    if (this.pos === -1) throw new Error('nothing is playing');
    const e = this.entries[this.pos];
    this.events.push(Object.assign({ event: 'end-file', reason, playlist_entry_id: e.id },
      reason === 'error' ? { file_error: 'unrecognized file format' } : {}));
    this.pos = this.pos + 1 < this.entries.length ? this.pos + 1 : -1;
  }
}

// A fake child process for mpv: call exit(code) to make it stop.
class FakeChild extends EventEmitter {
  exit(code, signal = null) { this.emit('exit', code, signal); }
}

module.exports = { FakeMpv, FakeChild };
