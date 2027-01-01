// Looks at the screen that isn't there (see ./sway), from outside the player.
//   node screen.js frames <folder>   saves it there twice a second, a tenth of
//                                    its size, when something is on it
//   node screen.js like <folder> r g b [R G B]
//                                    the sizes of those frames near that
//                                    colour, with R G B across their top
//   node screen.js turned            how far it is turned
//   node screen.js signal            whether its picture signal is on
//   node screen.js tell <command>    has sway do something
'use strict';
const { execFileSync } = require('child_process');
const fs = require('fs');

const DIR = '/run/tvbox/screen';
const inDir = (is) => fs.readdirSync(DIR).find((n) => is.test(n));
const env = () => Object.assign({}, process.env, { XDG_RUNTIME_DIR: DIR, WAYLAND_DISPLAY: inDir(/^wayland-\d+$/), SWAYSOCK: DIR + '/' + inDir(/^sway-ipc/) });
const call = (command, args) => execFileSync(command, args, { env: env(), timeout: 5000, maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] });
// The TV's: a page that loads has a screen of its own beside it for a moment.
const outputs = () => JSON.parse(call('swaymsg', ['-t', 'get_outputs', '-r']));
const grim = (...args) => call('grim', ['-o', outputs()[0].name, ...args, '-']);

// A PPM picture's size, and its mean colour from one height to another (0 to 1).
function read(ppm) {
  const [head, width, height] = /^P6\s+(\d+)\s+(\d+)\s+255\s/.exec(ppm.toString('latin1', 0, 40));
  const mean = (from, to) => {
    const sum = [0, 0, 0];
    const first = Math.floor(height * from) * width;
    const last = Math.ceil(height * to) * width;
    for (let i = first; i < last; i++) for (let c = 0; c < 3; c++) sum[c] += ppm[head.length + i * 3 + c];
    return sum.map((v) => v / (last - first));
  };
  return { width, height, mean };
}
const near = (a, b) => a.reduce((sum, v, i) => sum + Math.abs(v - b[i]), 0) < 70;

function frames(folder) {
  let n = 0;
  setInterval(() => {
    let ppm;
    try { ppm = grim('-t', 'ppm', '-s', '0.1'); } catch (e) { return; } // no screen, or its signal is off
    if (Math.max(...read(ppm).mean(0, 0.8)) < 8) return; // black, but for the address code
    const file = folder + '/' + String(++n).padStart(6, '0') + '.ppm';
    fs.writeFileSync(file + '.new', ppm);
    fs.renameSync(file + '.new', file);
  }, 500);
}

function like(folder, colours) {
  const [colour, top] = [colours.slice(0, 3), colours.slice(3)];
  const sizes = new Set();
  for (const name of fs.readdirSync(folder).filter((f) => f.endsWith('.ppm'))) {
    const { width, height, mean } = read(fs.readFileSync(folder + '/' + name));
    if (top.length ? near(mean(0.4, 0.6), colour) && near(mean(0, 0.1), top) : near(mean(0, 1), colour)) sizes.add(width + ',' + height);
  }
  return [...sizes].join('\n');
}

const [what, ...rest] = process.argv.slice(2);
const output = () => outputs()[0];
if (what === 'frames') frames(rest[0]);
else if (what === 'like') console.log(like(rest[0], rest.slice(1).map(Number)));
else if (what === 'turned') console.log(output().transform.replace('normal', '0'));
else if (what === 'signal') console.log(output().power ? 'on' : 'off');
else if (what === 'tell') call('swaymsg', [rest.join(' ')]);

module.exports = { grim };
