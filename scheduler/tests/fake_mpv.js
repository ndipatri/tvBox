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
    this.screen = null; // the FakeScreen it draws on, when a test has one
    this.window = true; // it has its window open
    this.windowSoon = null; // what it will be once it has been looked at (vo-configured) again: mpv takes a moment
    this.onEvent = null; // told when an entry starts, is drawn, or there are none left
    this.draws = true; // an entry is drawn as soon as it starts
    this.on = null; // the id of the entry it last said had started
    this.osdOverlays = {}; // id -> { format, data, resX, resY } for osd-overlay
  }

  // Says what has changed since it last did.
  tell() {
    const id = this.pos === -1 ? null : this.entries[this.pos].id;
    if (id === this.on) return;
    this.on = id;
    if (!this.onEvent) return;
    this.onEvent({ event: id === null ? 'idle' : 'start-file' });
    if (id !== null && this.draws) this.drawn();
  }

  drawn() { if (this.onEvent) this.onEvent({ event: 'playback-restart' }); }

  async command(...args) {
    try { return await this.run(...args); } finally { this.tell(); }
  }

  async run(...args) {
    this.commands.push(args);
    const [name, ...rest] = args;
    if (name === 'loadfile') {
      const [filename, mode, index, options] = rest;
      if (mode === 'replace' && filename.startsWith('av://lavfi:color=c=black')) {
        // The box's black clip, over at once here: with a TV there, the
        // window opens as it plays. Like the real one, it takes the place of
        // everything that was queued.
        this.entries = [{ id: this.nextId++, filename, options: '' }];
        this.pos = -1;
        this.windowSoon = !this.stuck && (!this.screen || this.screen.there);
        this.events.push({ event: 'end-file', reason: 'error', file_error: 'the clip', playlist_entry_id: this.entries[0].id });
        return null;
      }
      if (mode !== 'append-play') throw new Error('fake mpv only supports append-play');
      if (index !== undefined && index !== -1) throw new Error('fake mpv only appends at the end');
      this.entries.push({ id: this.nextId++, filename, options: options || '' });
      if (this.pos === -1) this.pos = this.entries.length - 1;
      if (!this.window || (this.screen && !this.screen.on)) throw new Error('an item was queued with no screen to show it on');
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
    } else if (name === 'stop') {
      this.entries = [];
      this.pos = -1;
    } else {
      throw new Error('fake mpv does not know ' + name);
    }
    return null;
  }

  async getProperty(name) {
    if (name === 'vo-configured') {
      const was = this.window;
      if (this.windowSoon !== null) this.window = this.windowSoon;
      this.windowSoon = null;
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
    this.tell();
  }
}

// A fake child process for mpv: call exit(code) to make it stop.
class FakeChild extends EventEmitter {
  exit(code, signal = null) { this.emit('exit', code, signal); }
}

module.exports = { FakeMpv, FakeChild };
