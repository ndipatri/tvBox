// A Chromium of the box's own, on the TV, driven through a pipe: DevTools
// messages on two file descriptors, so nothing on the network can reach it.
// https://chromedevtools.github.io/devtools-protocol/
'use strict';
const fs = require('fs');
const path = require('path');

const DECLINE = path.join(__dirname, 'decline_cookies'); // an extension that turns down cookie notices
const START_MS = 30 * 1000;
const ANSWER_MS = 10 * 1000;

const FLAGS = [
  // A window of its own for one page. Without --app its toolbar can come back,
  // and with about:blank there it opens its new tab page, which asks Google
  // for things.
  '--kiosk', '--app=data:text/html,',
  '--ozone-platform=wayland',
  '--remote-debugging-pipe',
  '--no-first-run', '--no-default-browser-check', '--noerrdialogs', '--password-store=basic',
  '--autoplay-policy=no-user-gesture-required', '--mute-audio', '--hide-scrollbars',
  // A page that isn't on the TV has to load all the same.
  '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding',
  '--block-new-web-contents', '--deny-permission-prompts',
  '--disable-features=Translate',
  '--disable-sync', '--disable-background-networking', '--disable-component-update', '--disable-component-extensions-with-background-pages',
  '--load-extension=' + DECLINE, '--disable-extensions-except=' + DECLINE,
  '--disk-cache-size=50000000', // its profile is in memory
];

class Browser {
  constructor(child, profile) {
    this.child = child;
    this.profile = profile;
    this.startedAt = Date.now();
    this.ended = null; // why it stopped, once it has
    this.onEvent = null; // (method, params, sessionId)
    this.onEnd = null; // (why)
    this.nextId = 1;
    this.waiting = new Map();
    const [, , , input, output] = child.stdio;
    this.input = input;
    input.on('error', () => {});
    output.on('error', () => {});
    let parts = [];
    output.on('data', (chunk) => {
      let from = 0;
      for (let at; (at = chunk.indexOf(0, from)) !== -1; from = at + 1) {
        parts.push(chunk.subarray(from, at));
        const text = Buffer.concat(parts).toString('utf8');
        parts = [];
        this.receive(text);
      }
      if (from < chunk.length) parts.push(chunk.subarray(from));
    });
    child.on('error', (e) => this.finish(e.message));
    child.on('exit', (code, signal) => this.finish('its browser stopped, ' + (signal ? 'signal ' + signal : 'exit code ' + code)));
  }

  receive(text) {
    let message;
    try { message = JSON.parse(text); } catch (e) { return; }
    const asked = this.waiting.get(message.id);
    if (asked) {
      this.waiting.delete(message.id);
      clearTimeout(asked.timer);
      if (message.error) asked.reject(new Error(message.error.message));
      else asked.resolve(message.result);
    } else if (message.method && this.onEvent) {
      this.onEvent(message.method, message.params || {}, message.sessionId);
    }
  }

  send(method, params = {}, sessionId = undefined, timeout = ANSWER_MS) {
    if (this.ended) return Promise.reject(new Error(this.ended));
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.waiting.delete(id);
        reject(Object.assign(new Error('it stopped answering'), { silent: true }));
      }, timeout);
      this.waiting.set(id, { resolve, reject, timer });
      this.input.write(JSON.stringify({ id, method, params, sessionId }) + '\0');
    });
  }

  finish(why) {
    if (this.ended) return;
    this.ended = why;
    this.kill(); // what it started goes too
    for (const { reject, timer } of this.waiting.values()) { clearTimeout(timer); reject(new Error(why)); }
    this.waiting.clear();
    // Its last files may still be on their way out.
    fs.rm(this.profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }, () => {});
    if (this.onEnd) this.onEnd(why);
  }

  kill() {
    try { process.kill(-this.child.pid, 'SIGKILL'); } catch (e) { /* gone already */ }
  }

  // On purpose: nobody is told.
  stop() {
    this.onEnd = null;
    this.kill();
    this.finish('it was stopped');
  }
}

// Starts one, and gives it once it answers. `start(args, options)` runs
// Chromium on the TV and gives its process (screen.js); `profile` is a new
// folder for all it keeps, which goes when it stops.
async function startBrowser({ start, profile, timeout = START_MS }) {
  fs.mkdirSync(profile, { recursive: true, mode: 0o700 });
  const child = start([...FLAGS, '--user-data-dir=' + profile], { detached: true, stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
  const browser = new Browser(child, profile);
  try {
    const { userAgent } = await browser.send('Browser.getVersion', {}, undefined, timeout);
    browser.userAgent = userAgent;
    await browser.send('Browser.setDownloadBehavior', { behavior: 'deny' });
    return browser;
  } catch (e) {
    browser.stop();
    throw new Error("the browser didn't start: " + e.message);
  }
}

module.exports = { startBrowser, Browser };
