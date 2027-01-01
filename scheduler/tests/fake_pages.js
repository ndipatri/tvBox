// Fake live pages for the tests: what live_page.js gives the player, without
// Chromium. Not a test file itself.
'use strict';

class FakePage {
  constructor(box, workspace) {
    Object.assign(this, { box, workspace, running: false, at: null, held: true, over: null, startedAt: null, onStop: null });
    this.video = null; // ms a video on it still has to play; null without one
    this.hung = false;
  }

  get age() { return this.running ? +this.box.now - this.startedAt : 0; }

  // `box.result`: { error, incomplete, refused } for what loads next;
  // `box.length`: the seconds of the longest video on it, as the page says;
  // `box.video`: how long the video on it is; `box.loadSeconds`: how long it takes.
  async load(url, width, height, { signal, whole = () => false }) {
    const { box } = this;
    box.loads.push({ url, at: box.seconds, workspace: this.workspace, front: box.screen.inFront });
    const result = Object.assign({}, box.result);
    const video = box.video;
    const says = box.length ? { video: box.length } : {};
    if (box.wontStart) throw new Error("the browser didn't start: exit code 1");
    if (!this.running) Object.assign(this, { running: true, startedAt: +box.now, hung: false });
    box.most = Math.max(box.most, box.pages.filter((p) => p.running).length);
    this.at = null;
    const end = box.seconds + box.loadSeconds;
    while (box.seconds < end) {
      await new Promise((r) => box.waiting.push(r));
      if (signal.aborted) throw new Error('it was stopped');
      if (!this.running) throw new Error('its browser stopped');
    }
    if (result.error) throw new Error(result.error);
    Object.assign(this, { at: url, held: true, video, over: null, whole });
    const file = '/run/tvbox/web/page-' + box.loads.length + '.png';
    box.files[file] = 'png';
    return Object.assign({ file }, says, result);
  }

  answer(value) { return this.hung ? new Promise(() => {}) : Promise.resolve(value); }
  // As the real one: a page that hangs is given up after the time it has.
  soon(value) { return this.hung ? Promise.reject(Object.assign(new Error('it stopped answering'), { silent: true })) : Promise.resolve(value); }
  blank() { this.at = null; }
  hold() { this.held = true; return this.soon(); }
  go() { if (!this.hung) this.held = false; return this.soon(); }
  plays() { return this.answer(!this.held && this.video !== null && this.video > 0); }
  draw(over) { if (!this.hung) this.over = over; return this.soon(); }
  show() { return this.box.screen.front(this.workspace); }
  stop() { Object.assign(this, { running: false, at: null }); }
  crash(why = 'its browser stopped, signal SIGKILL') { this.stop(); this.onStop(why); }
}

module.exports = { FakePage };
