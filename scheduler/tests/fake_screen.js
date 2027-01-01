// A fake screen for the tests: what screen.js gives the player, without sway.
// Not a test file itself.
'use strict';

class FakeScreen {
  constructor(turned, panel = { width: 1920, height: 1080 }) {
    this.panel = panel; // the TV's own pixels, before it is turned
    this.turned = turned;
    this.inFront = 1; // the workspace in front: 1 is the player's
    this.frontErrors = 0; // how many of the next changes of it fail
    this.there = true; // the TV is on the HDMI port
    this.on = true; // its picture signal
    this.shown = true; // the player is on it
    this.turns = []; // every turn asked for
    this.signals = []; // 'off' or 'on', each time the signal changed
    this.pictures = 0;
    this.powerError = null; // why the signal can't be turned off
    this.powerLate = false; // it goes off all the same, after that was said
    this.pictureError = null;
    this.lookError = null;
  }

  size() {
    const { width, height } = this.panel;
    return this.turned % 180 ? { width: height, height: width } : { width, height };
  }

  async look() {
    if (this.lookError) throw new Error(this.lookError);
    return { there: this.there, on: this.there && this.on, size: this.there ? this.size() : null, shown: this.there && this.shown };
  }

  async turn(degrees) {
    this.turns.push(degrees);
    this.turned = degrees;
  }

  async front(workspace = 1) {
    if (this.frontErrors > 0) { this.frontErrors--; throw new Error("sway didn't answer"); }
    this.inFront = workspace;
  }

  async power(on) {
    if (!on && this.powerError) {
      if (this.powerLate) this.on = false;
      throw new Error(this.powerError);
    }
    if (on !== this.on) this.signals.push(on ? 'on' : 'off');
    this.on = on;
    return this.there;
  }

  async picture() {
    this.pictures++;
    if (this.pictureError) throw new Error(this.pictureError);
    const { width, height } = this.size();
    return Buffer.from('the TV ' + width + 'x' + height);
  }
}

module.exports = { FakeScreen };
