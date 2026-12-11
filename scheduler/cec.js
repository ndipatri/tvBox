// Asks the TV, over the HDMI cable (HDMI-CEC), to turn on and show the box's
// input, or to go to standby. Uses cec-ctl from the v4l-utils package (setup installs it). The
// Pi 5 has a CEC device for each HDMI port (/dev/cec0, /dev/cec1), which the
// video group (the service's) can use.
'use strict';
const fs = require('fs');
const os = require('os');
const { execFile } = require('child_process');

function run(cmd, args) {
  return new Promise((resolve, reject) => {
    execFile(cmd, args, { timeout: 5000 }, (error, stdout, stderr) => {
      if (error) reject(new Error((stderr || '').trim() || error.message));
      else resolve({ stdout });
    });
  });
}

// The box's CEC devices, in order: /dev/cec0, /dev/cec1, ...
function cecDevices() {
  try {
    return fs.readdirSync('/dev').filter((n) => /^cec\d+$/.test(n)).sort().map((n) => '/dev/' + n);
  } catch (e) {
    return [];
  }
}

// The name the TV may show for the box (CEC allows 14 characters).
function osdName(hostname) {
  return (hostname || 'TV Box').slice(0, 14);
}

// On each port in turn: claim a playback address named after the box and
// send the TV (address 0) `message` (cec-ctl's option for it). Answers the
// first port whose TV acknowledges as { device, address }, or null with no
// CEC device; rejects when no TV answers, naming the port a TV is plugged
// into (one with a physical address) over an empty one.
async function firstTv(message, { name = os.hostname(), devices = cecDevices(), runner = run } = {}) {
  if (!devices.length) return null;
  let why = null; // the last port's reason
  let whyPlugged = null; // the reason from a port with a TV plugged in
  for (const device of devices) {
    let out;
    try {
      ({ stdout: out } = await runner('cec-ctl', ['-d', device, '--playback', '--osd-name', osdName(name), '--to', '0', message]));
    } catch (e) {
      why = e.message;
      continue;
    }
    const address = (/Physical Address\s*:\s*([0-9a-f.]+)/i.exec(out) || [])[1];
    const plugged = Boolean(address) && address !== 'f.f.f.f';
    if (!plugged || /Not Acknowledged/i.test(out)) {
      why = "the TV didn't answer on " + device;
      if (plugged && !whyPlugged) whyPlugged = why;
      continue;
    }
    return { device, address };
  }
  throw new Error(whyPlugged || why);
}

// Image View On turns the TV on; then Active Source with the port's
// physical address, sent to everyone, switches the TV to it.
async function wakeTv(options = {}) {
  const tv = await firstTv('--image-view-on', options);
  if (tv) await (options.runner || run)('cec-ctl', ['-d', tv.device, '--to', '15', '--active-source', 'phys-addr=' + tv.address]);
  return tv;
}

// Standby turns the TV off, whatever input it is on.
function sleepTv(options = {}) {
  return firstTv('--standby', options);
}

module.exports = { wakeTv, sleepTv, osdName, cecDevices };
