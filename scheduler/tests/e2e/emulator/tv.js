// The emulator's "TV" on port 8081: a picture of the whole screen about twice
// a second, upright as people see it, with the box's status line underneath.
// Black when there is no picture (its signal is off).
//   node tv.js <status file> <fakes/screen.js>
'use strict';
const fs = require('fs');
const http = require('http');

const statusFile = process.argv[2];
const { grim } = require(process.argv[3]);

const PAGE = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>tvBox emulator: TV</title>
<style>
  body { margin: 0; background: #333; color: #ddd; font: 15px system-ui, sans-serif; display: flex; flex-direction: column; align-items: center; gap: 10px; padding: 16px; }
  #tv { display: block; background: #000; border: 12px solid #111; border-radius: 6px; box-sizing: border-box; max-width: 90vw; max-height: 85vh; }
  #status { min-height: 1.3em; text-align: center; }
  a { color: #ffb066; }
</style></head>
<body>
  <canvas id="tv" width="1080" height="1920"></canvas>
  <div id="status"></div>
  <div><a href="http://localhost:8080/" id="site">The box's website</a> · a frame about twice a second, no sound</div>
<script>
  document.getElementById('site').href = location.protocol + '//' + location.hostname + ':8080/';
  const tv = document.getElementById('tv');
  const draw = tv.getContext('2d');
  async function tick() {
    try {
      const frame = await fetch('/frame.png');
      if (frame.ok) {
        const picture = await createImageBitmap(await frame.blob());
        Object.assign(tv, { width: picture.width, height: picture.height });
        draw.drawImage(picture, 0, 0);
      } else draw.fillRect(0, 0, tv.width, tv.height);
      document.getElementById('status').textContent = await (await fetch('/status')).text();
    } catch (e) { /* stopped */ }
    setTimeout(tick, 400);
  }
  tick();
</script>
</body></html>
`;

http.createServer((req, res) => {
  const send = (status, type, body) => {
    res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store' });
    res.end(body);
  };
  const path = req.url.split('?')[0];
  if (path === '/') return send(200, 'text/html', PAGE);
  if (path === '/status') {
    let status = '';
    try { status = fs.readFileSync(statusFile, 'utf8').trim(); } catch (e) { /* not yet */ }
    return send(200, 'text/plain; charset=utf-8', status);
  }
  if (path === '/frame.png') {
    let picture;
    try { picture = grim('-l', '1'); } catch (e) { return send(404, 'text/plain', 'no picture'); }
    return send(200, 'image/png', picture);
  }
  return send(404, 'text/plain', 'Not found.');
}).listen(8081);
