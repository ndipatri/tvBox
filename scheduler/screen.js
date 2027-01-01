// What holds the TV: sway, a small program that shows others' windows. It
// has the screen to itself, with mpv as a window that fills it. The player
// turns the screen, and its picture signal on and off, here, and has
// pictures of it taken.
// https://man.archlinux.org/man/sway.5 and https://man.archlinux.org/man/sway-ipc.7
'use strict';
const fs = require('fs');
const net = require('net');
const path = require('path');
const { startTied } = require('./tied.js');
const { run } = require('./webshot.js');

const START_MS = 20 * 1000;
const ANSWER_MS = 2000; // for sway to answer
const POWER_MS = 2000; // for it to say that the signal is off, or on
const PICTURE_MS = 5000;
const WINDOW_MS = 10 * 1000; // for a browser that has started to have its window
const PLAYER = 1; // its workspace
const LOADING = 'loading-'; // and a page's own: the one it loads on, on a screen that isn't there
const PAGE_WIDTH = 1080; // the shorter side of a page on the TV, whatever the TV's own

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// The size of a screen as people see it, once turned.
function uprightSize({ width, height }, degrees) {
  return degrees % 180 ? { width: height, height: width } : { width, height };
}

// For every output, as one that comes back can have another name. No key or
// button does anything, and nothing is there but the windows.
function swayConfig(rotate) {
  return [
    'output * transform ' + rotate + ' bg #000000 solid_color',
    'input * events disabled',
    'xwayland disable',
    'default_border none',
    'seat * hide_cursor 1',
    'focus_on_window_activation none',
    'workspace ' + PLAYER,
  ].join('\n') + '\n';
}

// The graphics chip's own device: the Pi has another for the HDMI ports, and
// with that one mpv draws in software. Null when there is none.
function graphicsChip({ dev = '/dev/dri', sys = '/sys/class/drm' } = {}) {
  let names = [];
  try { names = fs.readdirSync(dev).filter((n) => /^renderD\d+$/.test(n)).sort(); } catch (e) { /* none */ }
  const driver = (name) => {
    try { return path.basename(fs.realpathSync(path.join(sys, name, 'device', 'driver'))); } catch (e) { return null; }
  };
  const found = names.find((name) => driver(name) === 'v3d');
  return found ? path.join(dev, found) : null;
}

// ---------- sway's socket ----------

const MAGIC = 'i3-ipc';
const HEAD = MAGIC.length + 8;
const ASK = { command: 0, tree: 4, outputs: 3 };

// Asks sway one thing, and gives its answer.
function ask(socketPath, type, text = '', timeoutMs = ANSWER_MS) {
  return new Promise((resolve, reject) => {
    const socket = net.createConnection(socketPath);
    const end = (fn, value) => { clearTimeout(timer); socket.destroy(); fn(value); };
    const timer = setTimeout(() => end(reject, new Error("sway didn't answer")), timeoutMs);
    let got = Buffer.alloc(0);
    socket.on('connect', () => {
      const body = Buffer.from(text);
      const head = Buffer.alloc(HEAD);
      head.write(MAGIC);
      head.writeUInt32LE(body.length, MAGIC.length);
      head.writeUInt32LE(type, MAGIC.length + 4);
      socket.write(Buffer.concat([head, body]));
    });
    socket.on('data', (chunk) => {
      got = Buffer.concat([got, chunk]);
      if (got.length < HEAD) return;
      const length = got.readUInt32LE(MAGIC.length);
      if (got.length < HEAD + length) return;
      try { end(resolve, JSON.parse(got.toString('utf8', HEAD, HEAD + length))); } catch (e) { end(reject, e); }
    });
    socket.on('error', (e) => end(reject, e));
    socket.on('close', () => end(reject, new Error('sway closed its socket')));
  });
}

// ---------- The screen ----------

class Screen {
  constructor({ child, socket, env, dir, rotate, words }) {
    this.child = child;
    this.socket = socket;
    this.env = env;
    this.dir = dir;
    this.turned = rotate;
    this.words = words;
    this.player = null; // the pid of what start() started
    this.pages = new Set(); // the pids of the pages' browsers
    this.twins = new Set(); // the names of the screens that aren't there (aside)
    this.before = null; // the names of all there were, while one more is made
    this.making = Promise.resolve();
  }

  lastWords() { return this.words.slice(); }

  async command(text) {
    const failed = (await ask(this.socket, ASK.command, text)).find((answer) => !answer.success);
    if (failed) throw new Error('sway ' + text + ': ' + failed.error);
  }

  // The TVs there are: one, or none.
  async outputs() {
    return (await ask(this.socket, ASK.outputs)).filter((o) => o.active && o.current_mode && !this.twins.has(o.name) && (!this.before || this.before.includes(o.name)));
  }

  // Starts the player, which is to ask for the whole screen itself (--fullscreen).
  start(command, args) {
    const child = startTied(command, args, { stdio: ['ignore', 'pipe', 'pipe'], env: this.env });
    this.player = child.pid;
    return child;
  }

  // Starts a page's browser, whose windows go on a workspace of their own, out
  // of sight until front(). The player's is 1.
  startPage(command, args, workspace, options) {
    const child = startTied(command, args, Object.assign({ env: this.env }, options));
    const { pid } = child;
    if (!pid) return child; // it didn't start, which its `error` says
    this.pages.add(pid);
    child.on('exit', () => this.pages.delete(pid));
    // `assign`, as `for_window` moves a window only once it is there: until
    // then it is in front of the player, and ends the player's full screen.
    this.command('assign [pid=' + pid + '] workspace ' + workspace).catch(() => child.kill('SIGKILL'));
    return child;
  }

  // Puts a page's window on a screen that isn't there, the TV's twin, while the
  // page loads: a browser draws nothing that no screen shows, so behind the
  // player there would be no picture of it, and a flash of white as it comes
  // to the front. Answers what puts it back behind the player.
  async aside(workspace, pid) {
    const [tv] = await this.outputs();
    if (!tv) throw new Error('there is no TV');
    const has = (node) => node.pid === pid || [...(node.nodes || []), ...(node.floating_nodes || [])].some(has);
    for (const end = Date.now() + WINDOW_MS; !has(await ask(this.socket, ASK.tree)); await sleep(50)) {
      if (Date.now() >= end) throw new Error('its window never came');
    }
    const twin = await this.makeTwin(tv);
    const there = LOADING + workspace;
    const back = async () => {
      try {
        const [now] = await this.outputs(); // it can have gone, or have another name
        if (now) await this.command('workspace ' + workspace + ' output ' + now.name);
        if (this.pages.has(pid)) await this.command('[pid=' + pid + '] move container to workspace ' + workspace);
      } finally {
        await this.command('output ' + twin + ' unplug');
        this.twins.delete(twin);
      }
    };
    try {
      await this.command('focus output ' + twin);
      await this.command('workspace ' + there);
      await this.command('focus output ' + tv.name);
      await this.command('[pid=' + pid + '] move container to workspace ' + there);
    } catch (e) {
      await back().catch(() => {});
      throw e;
    }
    return back;
  }

  // Makes a screen that isn't there, like the TV's, and answers its name. One
  // at a time, as sway doesn't say which one it made.
  makeTwin(tv) {
    const made = this.making.then(async () => {
      const names = async () => (await ask(this.socket, ASK.outputs)).map((o) => o.name);
      this.before = await names();
      try {
        await this.command('create_output');
        const twin = (await names()).find((name) => !this.before.includes(name));
        if (!twin) throw new Error('sway made no screen');
        this.twins.add(twin);
        const { width, height } = tv.current_mode;
        await this.command('output ' + twin + ' mode --custom ' + width + 'x' + height + ' scale ' + tv.scale + ' transform ' + this.turned);
        return twin;
      } finally {
        this.before = null;
      }
    });
    this.making = made.catch(() => {});
    return made;
  }

  // Brings what is on a workspace to the front: the player's, or a page's,
  // which has to have the window of `pid` filling the screen.
  async front(workspace = PLAYER, pid = null) {
    await this.command('workspace ' + workspace);
    if (pid !== null && !(await this.fills((p) => p === pid))) throw new Error('its window is gone');
  }

  async fills(isIt) {
    const filling = (node) => !String(node.name).startsWith(LOADING) && ((isIt(node.pid) && node.visible && node.fullscreen_mode > 0) ||
      [...(node.nodes || []), ...(node.floating_nodes || [])].some(filling));
    return filling(await ask(this.socket, ASK.tree));
  }

  // Whether the TV is there and its signal on, its size as people see it, and
  // whether the player, or a page in front of it, fills it. A TV that is new
  // here gets its scale, which is for pages: mpv draws at the TV's own
  // resolution whatever it is.
  async look() {
    const outputs = await this.outputs();
    if (!outputs.length) return { there: false, on: false, size: null, shown: false };
    for (const o of outputs) {
      const scale = Math.min(o.current_mode.width, o.current_mode.height) / PAGE_WIDTH;
      if (Math.abs(o.scale - scale) > 0.01) await this.command('output ' + o.name + ' scale ' + scale);
    }
    return {
      there: true,
      on: outputs.some((o) => o.power),
      size: uprightSize(outputs[0].current_mode, this.turned),
      shown: await this.fills((pid) => pid === this.player || this.pages.has(pid)),
    };
  }

  // Turns all that is on the TV: sway's degrees are clockwise, as mpv's are.
  async turn(degrees) {
    await this.command('output * transform ' + degrees);
    this.turned = degrees;
  }

  // Turns the picture signal on or off, and answers whether a TV is there.
  // It has worked once sway says so.
  async power(on) {
    await this.command('output * power ' + (on ? 'on' : 'off'));
    const end = Date.now() + POWER_MS;
    for (;;) {
      const outputs = await this.outputs();
      if (outputs.every((o) => o.power === on)) return outputs.length > 0;
      if (Date.now() >= end) throw new Error('the screen still says it is ' + (on ? 'off' : 'on'));
      await sleep(50);
    }
  }

  // All that is on the TV, upright, as a JPEG's bytes. Debian's grim can't
  // write one, so mpv makes it from grim's. One at a time.
  async picture() {
    const shot = path.join(this.dir, 'tv.ppm');
    const out = path.join(this.dir, 'picture');
    const tool = async (name, args) => {
      try {
        await run('env', ['XDG_RUNTIME_DIR=' + this.env.XDG_RUNTIME_DIR, 'WAYLAND_DISPLAY=' + this.env.WAYLAND_DISPLAY, name, ...args], { timeout: PICTURE_MS, stdout: true });
      } catch (e) {
        throw /^it took over/.test(e.message) ? new Error(name + " didn't finish in " + PICTURE_MS / 1000 + ' seconds') : e;
      }
    };
    try {
      const [tv] = await this.outputs();
      await tool('grim', [...(tv ? ['-o', tv.name] : []), '-s', '1', '-t', 'ppm', shot]);
      await tool('mpv', ['--no-config', '--msg-level=all=error', '--hwdec=no', '--frames=1', '--vo=image', '--vo-image-format=jpg', '--vo-image-outdir=' + out, '--', shot]);
      const [made] = fs.readdirSync(out);
      if (!made) throw new Error('mpv saved nothing');
      return fs.readFileSync(path.join(out, made));
    } finally {
      fs.rmSync(shot, { force: true });
      fs.rmSync(out, { recursive: true, force: true });
    }
  }
}

const howEnded = (code, signal) => (code !== null && code !== undefined ? 'exit code ' + code : 'signal ' + signal);

// Starts sway, and gives the screen once it answers. `dir` is the service's
// own folder in memory; `chip` is for the tests.
async function startScreen({ rotate, dir, log, chip = graphicsChip() }) {
  // A new folder each time: a sway that was killed leaves its sockets behind,
  // and the next one takes the same names.
  const sockets = path.join(dir, 'screen');
  fs.rmSync(sockets, { recursive: true, force: true });
  fs.mkdirSync(sockets, { recursive: true, mode: 0o700 });
  const config = path.join(dir, 'sway.conf');
  fs.writeFileSync(config, swayConfig(rotate));
  if (!chip) log("WARNING: Couldn't find the graphics chip. Going on without it.");
  const env = Object.assign({}, process.env, {
    XDG_RUNTIME_DIR: sockets,
    XDG_SESSION_TYPE: 'wayland',
    XDG_SEAT: process.env.XDG_SEAT || 'seat0',
    WLR_LIBINPUT_NO_DEVICES: '1', // it starts with no keyboard plugged in
  }, chip ? { WLR_RENDER_DRM_DEVICE: chip } : {});

  const child = startTied('sway', ['-c', config], { stdio: ['ignore', 'pipe', 'pipe'], env });
  const words = [];
  const hear = (chunk) => {
    words.push(...String(chunk).split('\n').filter((l) => l.trim()));
    words.splice(0, words.length - 5);
  };
  child.stdout.on('data', hear);
  child.stderr.on('data', hear);
  let ended = null;
  child.on('error', (e) => { ended = e.message; });
  child.on('exit', (code, signal) => { ended = ended || howEnded(code, signal); });

  const started = Date.now();
  for (;;) {
    await sleep(100);
    const names = fs.readdirSync(sockets);
    const display = names.find((n) => /^wayland-\d+$/.test(n));
    const socket = names.find((n) => n.startsWith('sway-ipc'));
    if (!ended && display && socket) {
      const screen = new Screen({ child, socket: path.join(sockets, socket), env: Object.assign({}, env, { WAYLAND_DISPLAY: display }), dir, rotate, words });
      if (await screen.look().then(() => true, () => false)) return screen;
    }
    if (ended || Date.now() - started > START_MS) {
      child.kill('SIGKILL');
      throw new Error("The screen didn't start (" + (ended || 'no answer in ' + START_MS / 1000 + ' seconds') + ').' + (words.length ? ' Its last words: ' + words.join(' | ') : ''));
    }
  }
}

module.exports = { startScreen, Screen, swayConfig, graphicsChip, uprightSize, howEnded };
