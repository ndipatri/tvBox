// Stands between the player and mpv in the emulator, so that a picture of the
// TV can be taken there (See the TV, and the agent tool see_tv). mpv has no
// window to capture (--vo=null), so an ask for one gets the playing picture
// instead, turned as on the TV, or a black one while nothing plays. What the
// player draws over it (the address code, the time and weather) isn't in it.
// Everything else goes through as it is.
//   node window.js <socket to give the player> <mpv's socket> <a black JPEG>
'use strict';
const fs = require('fs');
const net = require('net');
const readline = require('readline');

const [given, real, black] = process.argv.slice(2);

function serve() {
  net.createServer((player) => {
    const mpv = net.connect(real);
    const asked = new Map(); // request_id -> the file a picture is to go to
    const end = () => { player.destroy(); mpv.destroy(); };
    for (const s of [player, mpv]) s.on('error', end).on('close', end);
    readline.createInterface({ input: player }).on('line', (line) => {
      const ask = JSON.parse(line);
      const [what, file, of] = ask.command || [];
      if (what === 'screenshot-to-file' && of === 'window') {
        asked.set(ask.request_id, file);
        ask.command = [what, file, 'video'];
      }
      mpv.write(JSON.stringify(ask) + '\n');
    });
    readline.createInterface({ input: mpv }).on('line', (line) => {
      const said = JSON.parse(line);
      const file = said.event === undefined ? asked.get(said.request_id) : undefined;
      if (file !== undefined) {
        asked.delete(said.request_id);
        if (said.error !== 'success') {
          fs.copyFileSync(black, file);
          said.error = 'success';
        }
      }
      player.write(JSON.stringify(said) + '\n');
    });
  }).listen(given);
}

// The player tries again until there is a socket: give it one once mpv has.
(function wait() {
  const probe = net.connect(real);
  probe.on('error', () => setTimeout(wait, 100));
  probe.on('connect', () => { probe.destroy(); fs.rmSync(given, { force: true }); serve(); });
})();
