// The emulator's "TV" on port 8081: a screen showing the newest frame mpv
// saved in /tmp/tv (see ./mpv), black when there is none from the last two
// seconds, with the box's status line underneath. The screen is portrait or
// landscape as chosen under TV on the box's website (screen.json, next to the
// status file). mpv's frames are what goes to the TV's panel, turned by
// config.js's `rotate` (or `landscapeRotate`); the real TV, turned on its
// mount, turns them back, so the page turns them back too. mpv here draws
// nothing, so the address code the player puts on top of the picture is
// drawn by the page, from the player's address-code.json and .bgra (next to
// mpv's socket), at the same place on the panel. So is the time and weather
// strip, from the player's strip.json.
//   node tv.js <status file> <config.js>
'use strict';
const fs = require('fs');
const http = require('http');

const FRAMES = '/tmp/tv';
const statusFile = process.argv[2];
const box = require(process.argv[3]).box;
const screenFile = require('path').dirname(statusFile) + '/screen.json';
const codeDir = require('path').dirname(box.mpvSocket);

// The address code, while the player has it up: { x, y, size, width, height, url }.
function addressCode() {
  try {
    const c = JSON.parse(fs.readFileSync(codeDir + '/address-code.json', 'utf8'));
    return c.showing ? c : null;
  } catch (e) { return null; }
}

// The time and weather strip, while the player has it up:
// { lines, x, y, frz, size, width, height }.
function strip() {
  try {
    const s = JSON.parse(fs.readFileSync(codeDir + '/strip.json', 'utf8'));
    return s.showing ? s : null;
  } catch (e) { return null; }
}

// Which way the TV faces, and how far mpv turns the picture for it.
function screen() {
  let orientation = 'portrait';
  try { if (JSON.parse(fs.readFileSync(screenFile, 'utf8')).orientation === 'landscape') orientation = 'landscape'; } catch (e) { /* portrait */ }
  return { orientation, rotate: Number(orientation === 'landscape' ? box.landscapeRotate : box.rotate) || 0 };
}

// The newest finished frame: the second newest, as mpv may still be
// writing the newest. null if none is recent (mpv idle: black).
function newestFrame() {
  let names;
  try { names = fs.readdirSync(FRAMES).filter((n) => n.endsWith('.jpg')).sort(); } catch (e) { return null; }
  const name = names.length > 1 ? names[names.length - 2] : null;
  if (!name) return null;
  try {
    const st = fs.statSync(FRAMES + '/' + name);
    return Date.now() - st.mtimeMs < 2000 ? fs.readFileSync(FRAMES + '/' + name) : null;
  } catch (e) { return null; }
}

const PAGE = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>tvBox emulator: TV</title>
<style>
  body { margin: 0; background: #333; color: #ddd; font: 15px system-ui, sans-serif; display: flex; flex-direction: column; align-items: center; gap: 10px; padding: 16px; }
  :root { --long: min(80vh, 160vw, 90vw * 16 / 9); --short: calc(var(--long) * 9 / 16); }
  .tv { position: relative; overflow: hidden; background: #000; border: 12px solid #111; border-radius: 6px; }
  .tv.portrait { height: var(--long); width: var(--short); }
  .tv.landscape { width: min(90vw, 80vh * 16 / 9); height: calc(min(90vw, 80vh * 16 / 9) * 9 / 16); }
  .panel { position: absolute; top: 50%; left: 50%; width: 100%; height: 100%; }
  .panel.side { width: var(--tvh); height: var(--tvw); }
  .panel img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; }
  .panel canvas { position: absolute; image-rendering: pixelated; }
  #strip { position: absolute; transform-origin: 0 0; white-space: pre; line-height: 1.15; color: #fff; opacity: 0.5;
    font-family: 'DejaVu Sans', sans-serif; text-shadow: -1px -1px 0 #000, 1px -1px 0 #000, -1px 1px 0 #000, 1px 1px 0 #000, 2px 2px 3px #000; }
  #status { min-height: 1.3em; text-align: center; }
  a { color: #ffb066; }
</style></head>
<body>
  <div class="tv portrait" id="tv"><div class="panel" id="panel"><img id="frame" alt=""><canvas id="code" hidden></canvas><div id="strip" hidden></div></div></div>
  <div id="status"></div>
  <div><a href="http://localhost:8080/" id="site">The box's website</a> · a frame about twice a second, no sound</div>
<script>
  document.getElementById('site').href = location.protocol + '//' + location.hostname + ':8080/';
  const img = document.getElementById('frame');
  img.onerror = () => { img.removeAttribute('src'); };
  const tv = document.getElementById('tv');
  const panel = document.getElementById('panel');
  const canvas = document.getElementById('code');
  let codeUrl = null;
  // The address code where the player put it on the panel, drawn from its pixels (BGRA).
  async function drawCode(c) {
    if (!c) { canvas.hidden = true; return; }
    if (c.url !== codeUrl) {
      const bytes = new Uint8ClampedArray(await (await fetch('/code.bgra?' + Date.now())).arrayBuffer());
      for (let i = 0; i < bytes.length; i += 4) { const b = bytes[i]; bytes[i] = bytes[i + 2]; bytes[i + 2] = b; }
      canvas.width = c.size; canvas.height = c.size;
      canvas.getContext('2d').putImageData(new ImageData(bytes, c.size, c.size), 0, 0);
      codeUrl = c.url;
    }
    Object.assign(canvas.style, { left: 100 * c.x / c.width + '%', top: 100 * c.y / c.height + '%',
      width: 100 * c.size / c.width + '%', height: 100 * c.size / c.height + '%' });
    canvas.hidden = false;
  }
  // The strip where the player put it on the panel: its bottom-left at x, y,
  // turned frz degrees counter-clockwise (as ASS turns), the icon in colour.
  const stripEl = document.getElementById('strip');
  const ICON_COLOURS = { '☀': '#FFD700', '⛅': '#FFFFFF', '☁': '#D0D0D0', '☂': '#7EC8FF', '❄': '#FFFFFF', '⚡': '#FFD700' };
  function drawStrip(s) {
    if (!s) { stripEl.hidden = true; return; }
    stripEl.replaceChildren();
    s.lines.forEach((line, i) => {
      if (i) stripEl.append(document.createElement('br'));
      const icon = i && ICON_COLOURS[line[0]] ? line[0] : null;
      if (icon) {
        const span = document.createElement('span');
        span.style.color = ICON_COLOURS[icon];
        span.textContent = icon;
        stripEl.append(span, line.slice(1));
      } else stripEl.append(line);
    });
    const scale = panel.clientHeight / s.height;
    Object.assign(stripEl.style, { left: 100 * s.x / s.width + '%', top: 100 * s.y / s.height + '%',
      fontSize: s.size * scale + 'px', transform: 'rotate(' + (-s.frz) + 'deg) translateY(-100%)' });
    stripEl.hidden = false;
  }
  // Shapes the TV for the way it faces, and turns the frame back by mpv's
  // turn (a quarter turn swaps the frame's sides).
  function shape(s) {
    tv.className = 'tv ' + s.orientation;
    const side = s.rotate % 180 !== 0;
    panel.className = side ? 'panel side' : 'panel';
    tv.style.setProperty('--tvw', tv.clientWidth + 'px');
    tv.style.setProperty('--tvh', tv.clientHeight + 'px');
    panel.style.transform = 'translate(-50%, -50%) rotate(' + (-s.rotate) + 'deg)';
  }
  async function tick() {
    img.src = '/frame.jpg?' + Date.now();
    try {
      const s = await (await fetch('/state')).json();
      shape(s);
      document.getElementById('status').textContent = s.status;
      await drawCode(s.code);
      drawStrip(s.strip);
    } catch (e) { /* stopped */ }
  }
  setInterval(tick, 500);
  tick();
</script>
</body></html>
`;

http.createServer((req, res) => {
  const path = req.url.split('?')[0];
  const send = (status, type, body) => {
    res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store' });
    res.end(body);
  };
  if (path === '/') return send(200, 'text/html', PAGE);
  if (path === '/state') {
    let status = '';
    try { status = fs.readFileSync(statusFile, 'utf8').trim(); } catch (e) { /* not yet */ }
    return send(200, 'application/json', JSON.stringify(Object.assign({ status, code: addressCode(), strip: strip() }, screen())));
  }
  if (path === '/frame.jpg') {
    const frame = newestFrame();
    return frame ? send(200, 'image/jpeg', frame) : send(404, 'text/plain', 'black');
  }
  if (path === '/code.bgra') {
    try { return send(200, 'application/octet-stream', fs.readFileSync(codeDir + '/address-code.bgra')); } catch (e) { return send(404, 'text/plain', 'none'); }
  }
  return send(404, 'text/plain', 'Not found.');
}).listen(8081);
