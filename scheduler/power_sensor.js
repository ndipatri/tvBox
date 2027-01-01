// Reads roboPower, the outlet box that measures how much the device plugged
// into it draws (hardware/roboPower), over its USB cable: one line a second,
// {"power":1712}.
//
// The port is read by a child process (sh, stty and cat), not by Node: a
// systemd service that opens a terminal device itself is sent SIGHUP, and
// stops, when the cable is pulled out; and a read waiting on a quiet port
// would hold one of Node's few file threads.
'use strict';
const fs = require('fs');
const { startTied } = require('./tied.js');

const BY_ID = '/dev/serial/by-id';
const FALLBACK_PORT = '/dev/ttyACM0';
const RETRY_MS = 5000;
// A port with no readings for this long is let go, and looked for again.
const SILENT_MS = 30000;
// A longer line than this isn't roboPower's.
const LONGEST_LINE = 1000;

// The number in one of roboPower's lines, or null for any other line.
function parsePower(line) {
  try {
    const said = JSON.parse(line);
    return said && Number.isFinite(said.power) ? said.power : null;
  } catch (e) {
    return null;
  }
}

// roboPower's port: the Particle device plugged in, by name, or else the
// first USB serial port. `listDir(path)` answers names, or null.
function findPort(listDir) {
  const name = (listDir(BY_ID) || []).filter((n) => /particle/i.test(n)).sort()[0];
  return name ? BY_ID + '/' + name : FALLBACK_PORT;
}

// Reads a port until it closes: data(text) as it arrives, then close(why)
// once, never before openPort returns. stty sets the port it was given:
// lines as they come, nothing echoed. Answers { stop(why) }, which closes it.
function openPort(port, { data, close }) {
  let said = '';
  let closed = false;
  const end = (why) => {
    if (closed) return;
    closed = true;
    close(why);
  };
  const failed = (why) => {
    setImmediate(end, why);
    return { stop() {} };
  };
  if (!fs.existsSync(port)) return failed(port + " isn't there"); // most boxes have none: start nothing
  let child;
  try {
    child = startTied('sh', ['-c', 'exec <"$1" && stty raw -echo && exec cat', 'sh', port], {
      stdio: ['ignore', 'pipe', 'pipe'],
      detached: true, // a group of its own, so stop() reaches stty as well as sh
    });
  } catch (e) {
    return failed(e.message);
  }
  child.on('error', (e) => end(e.message));
  if (!child.stdout) return { stop() {} }; // it couldn't start: 'error' says why
  child.stdout.setEncoding('utf8');
  child.stdout.on('data', (text) => { if (!closed) data(text); });
  child.stderr.setEncoding('utf8');
  child.stderr.on('data', (text) => { said = (said + text).slice(-LONGEST_LINE); });
  child.on('close', () => end((said.trim().split('\n').pop() || 'the port closed').replace(/^sh: (\d+: )?/, '')));
  return {
    // Not left to the child's 'close', which a stuck port could hold up.
    stop(why) {
      try { process.kill(-child.pid); } catch (e) { /* gone already */ }
      end(why);
    },
  };
}

// Keeps reading roboPower, whether it is plugged in now or later.
// `options`: { listDir(path), open(port, { data, close }) -> { stop(why) } (openPort),
//              steady() -> milliseconds that only go forward,
//              log, quiet() -> true while nothing should be logged,
//              later(fn, ms) (setTimeout) }
// latest() answers { power, at } (at: steady() as it arrived), or null.
function createPowerReader({ listDir, open, steady, log, quiet, later }) {
  let latest = null;
  let warned = false; // said there is no port, since the last reading

  function read() {
    let line = ''; // the start of a line still arriving
    let closed = false;
    let heard = false; // a reading since the last look
    const port = findPort(listDir);
    const opened = open(port, {
      data(text) {
        const lines = (line + text).split('\n');
        line = lines.pop();
        if (line.length > LONGEST_LINE) line = '';
        for (const l of lines) {
          const power = parsePower(l);
          if (power === null) continue;
          latest = { power, at: steady() };
          warned = false;
          heard = true;
        }
      },
      close(why) {
        closed = true;
        if (quiet()) warned = false;
        else if (!warned) {
          log('roboPower: no USB port (' + why + ').');
          warned = true;
        }
        later(read, RETRY_MS);
      },
    });
    // Something else may be on the port, or it may be stuck.
    (function look() {
      later(() => {
        if (closed) return;
        if (!heard) return opened.stop(port + ' sends no readings');
        heard = false;
        look();
      }, SILENT_MS);
    })();
  }

  return { start: read, latest: () => latest };
}

module.exports = { createPowerReader, openPort, findPort, parsePower };
