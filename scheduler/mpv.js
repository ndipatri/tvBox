// What mpv is started with on the box, and talking to it over its JSON IPC socket.
// https://mpv.io/manual/stable/#json-ipc
'use strict';
const net = require('net');

// mpv as a window that fills the screen (screen.js, which turns all of it),
// black when idle, controlled only through the socket. `config` gives the
// photo time.
function mpvArgs(box, config) {
  return [
    '--idle=yes',
    '--force-window=yes',
    '--fullscreen',
    '--vo=gpu',
    '--gpu-context=wayland',
    // At most one drawn frame waiting to be shown. A photo is drawn only once
    // or twice; with the default 3, its frame could wait unseen until later
    // frames pushed it out (a photo after a turn stayed ~20 s, the next one
    // never showed).
    '--swapchain-depth=1',
    // HEVC (what phones record) in hardware, through the Pi 5's decoder.
    // Every other codec, H.264 included, in software without trying hardware
    // first: the Pi 5 has no H.264 decoder, and trying the ones that don't
    // apply (Vulkan, CUDA) logs errors on every video.
    '--hwdec=drm',
    '--hwdec-codecs=hevc',
    // Every item is queued with its own panscan (logic.keepPlaying): 1.0 for
    // a photo that fills the screen, its edges cropped; 0 for videos and any
    // other photo, fitted whole with black around (and behind any
    // transparent parts). mpv puts the global value back for a moment
    // between items, redrawing the last picture at that size, so the global
    // value is the one for photos: going from one filling photo to the next
    // then changes nothing on screen instead of flickering.
    '--image-display-duration=' + config.photoSeconds,
    '--keepaspect=yes',
    '--panscan=1',
    '--background=color',
    '--background-color=#000000',
    '--no-audio',
    '--prefetch-playlist=yes',
    '--no-osc',
    '--osd-level=0',
    // The time and weather strip (player.js) is OSD text with a dark
    // outline and no box behind it; its own alpha (overlay.js) lets the
    // picture through.
    '--osd-border-style=outline-and-shadow',
    '--osd-outline-color=#000000',
    '--no-input-default-bindings',
    '--input-terminal=no',
    '--cursor-autohide=always',
    '--msg-level=all=warn',
    '--input-ipc-server=' + box.mpvSocket,
  ];
}

// Passes on what mpv says to the log, and says it when mpv draws in software:
// nothing in the picture shows that, but the videos drop frames.
function watchDrawing(child, { log, write }) {
  let said = false;
  for (const stream of [child.stdout, child.stderr]) {
    let line = '';
    stream.setEncoding('utf8');
    stream.on('data', (text) => {
      write(text);
      line += text;
      if (!said && /suspected software renderer/i.test(line)) {
        said = true;
        log("WARNING: The player isn't using the graphics chip.");
      }
      line = line.slice(line.lastIndexOf('\n') + 1);
    });
  }
}

// Connects to mpv's socket, waiting for mpv to create it.
function connect(socketPath, timeoutMs = 20000) {
  const started = Date.now();
  return new Promise((resolve, reject) => {
    const attempt = () => {
      const socket = net.createConnection(socketPath);
      socket.once('connect', () => resolve(new MpvClient(socket)));
      socket.once('error', (e) => {
        socket.destroy();
        if (Date.now() - started > timeoutMs) reject(new Error("couldn't connect to mpv: " + e.message));
        else setTimeout(attempt, 250);
      });
    };
    attempt();
  });
}

// The same interface as the tests' FakeMpv: command(...args),
// getProperty(name), takeEvents(), onEvent.
class MpvClient {
  constructor(socket) {
    this.socket = socket;
    this.nextId = 1;
    this.pending = new Map();
    this.events = [];
    this.onEvent = null; // told of each at once; they are kept for takeEvents too
    let buffer = '';
    socket.setEncoding('utf8');
    socket.on('data', (chunk) => {
      buffer += chunk;
      let newline;
      while ((newline = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, newline);
        buffer = buffer.slice(newline + 1);
        if (line.trim()) this.receive(line);
      }
    });
    socket.on('close', () => {
      for (const { reject } of this.pending.values()) reject(new Error('mpv closed its socket'));
      this.pending.clear();
    });
  }

  receive(line) {
    let message;
    try { message = JSON.parse(line); } catch (e) { return; }
    if (message.event) {
      this.events.push(message);
      if (this.onEvent) this.onEvent(message);
    } else if (this.pending.has(message.request_id)) {
      const { resolve, reject, args } = this.pending.get(message.request_id);
      this.pending.delete(message.request_id);
      if (message.error === 'success') resolve(message.data === undefined ? null : message.data);
      else reject(new Error('mpv ' + args.join(' ') + ': ' + message.error));
    }
  }

  command(...args) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject, args });
      this.socket.write(JSON.stringify({ command: args, request_id: id }) + '\n');
    });
  }

  getProperty(name) {
    return this.command('get_property', name);
  }

  takeEvents() {
    const e = this.events;
    this.events = [];
    return e;
  }
}

module.exports = { mpvArgs, watchDrawing, connect, MpvClient };
