// Tests for a web page running on the TV (scheduler/live_page.js, browser.js
// and in_page.js), run with Node:
//   node scheduler/tests/live_page.test.js
// A real Chromium on a real sway with no TV, where there are both (in the
// rehearsal's image, not on a Mac), and pages this file serves.
'use strict';
const assert = require('assert');
const { spawnSync } = require('child_process');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { startScreen } = require('../screen.js');
const { LivePage } = require('../live_page.js');
const { run } = require('../webshot.js');

let passed = 0;
const tests = [];
function test(name, fn) { tests.push([name, fn]); }
const has = (command) => spawnSync('sh', ['-c', 'command -v ' + command]).status === 0;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (what, ms = 10000) => {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(50)) if (await what()) return true;
  return false;
};

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'live-'));

// ---------- The pages ----------

const VIDEO = '<video src="/clip.mp4" muted autoplay loop style="width:400px;height:300px"></video>';
const PAGES = {
  '/whole': '<body>' + VIDEO.replace('/clip', '/short'),
  '/once': '<body>' + VIDEO.replace('/clip', '/short').replace(' loop', ''),
  '/stands': '<body>' + VIDEO.replace('/clip', '/short').replace(' autoplay', ' preload=auto'),
  '/three': '<body>' + VIDEO.replace('/clip', '/short') + VIDEO.replace('400px;height:300', '60px;height:60') + VIDEO.replace('style="', 'style="position:absolute;top:-900px;'),
  '/late': '<body>' + VIDEO.replace('/clip', '/slow'),
  '/broken': '<body>' + VIDEO.replace('/clip', '/gone-clip') + VIDEO.replace('src="/clip.mp4"', ''),
  '/endless': '<body><canvas width=400 height=300></canvas>' + VIDEO.replace('src="/clip.mp4"', '') + '<script>c = document.querySelector("canvas"); d = c.getContext("2d"); setInterval(() => d.fillRect(Math.random() * 300, 0, 9, 9), 40); document.querySelector("video").srcObject = c.captureStream();</script>',
  '/moves': '<body style="margin:0;height:5000px;background:#246">' + VIDEO + '<script>n=0;requestAnimationFrame(function f(){n++;requestAnimationFrame(f)})</script>',
  '/two': '<body>' + VIDEO + '<script>setTimeout(() => { v2 = document.createElement("video"); v2.muted = v2.loop = true; v2.src = "/clip.mp4"; document.body.append(v2); v2.play().catch(() => {}); }, 2000)</script>',
  '/draws': '<body bgcolor="#ffffff"><script>n=0;requestAnimationFrame(function f(){ if (++n > 20) { document.body.append(new Image()); document.images[0].src = "/drawn.png"; } else requestAnimationFrame(f); })</script>',
  '/small': '<body><video src="/clip.mp4" muted autoplay loop style="width:60px;height:60px"></video>',
  '/frame': '<body><iframe src="http://localhost:PORT/moves" width=600 height=500></iframe>',
  '/asks': '<body><script>n=0;setInterval(() => { alert("hello"); n++; }, 300)</script>',
  '/opens': '<body><script>setTimeout(() => { w = window.open("/moves"); done = true; }, 100)</script>',
  '/saves': '<body><script>setTimeout(() => { const a = document.createElement("a"); a.href = "/file.bin"; a.download = "kept.bin"; a.click(); navigator.geolocation.getCurrentPosition(() => { at = "given"; }, () => { at = "refused"; }); }, 100); at = "";</script>',
  '/counts': '<body bgcolor="#000000"><script>n = 20; setInterval(() => { n += 10; document.body.style.background = "rgb(" + [n, n, n] + ")"; }, 250)</script>',
  '/corner': '<body bgcolor="#224466" style="margin:0"><div style="width:200px;height:100px;background:#fff"></div>',
  '/again': '<body>again<script>setTimeout(() => location.reload(), 1500)</script>',
  '/strict': '<body bgcolor="#224466">strict',
  '/empties': '<body><div>all</div><script>setTimeout(() => { document.documentElement.innerHTML = "<body>new"; }, 1000)</script>',
  '/part': '<body>part<img src="/gone.png">',
  '/elsewhere': '<body>ad<img src="http://127.0.0.1:1/ad.png">',
  '/goes': '<body><script>location.replace("/moves")</script>',
  '/hangs': '<body><script>setTimeout(() => { for (;;); }, 1500)</script>',
  '/cookie': '<body><script>had = document.cookie; document.cookie = "kept=yes; max-age=99999"</script>',
};
const seen = []; // [path, user agent]
let slowly = 0; // ms /slow.mp4 takes to say anything
let lost = ''; // how /again fails once it has loaded
function serve() {
  const clip = path.join(dir, 'clip.mp4');
  spawnSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=s=320x240:r=24:d=60', '-pix_fmt', 'yuv420p', '-g', '24', '-movflags', '+faststart', clip]);
  const short = path.join(dir, 'short.mp4');
  spawnSync('ffmpeg', ['-v', 'error', '-i', clip, '-t', '5', '-c', 'copy', '-movflags', '+faststart', short]);
  const videos = { '/clip.mp4': fs.readFileSync(clip), '/short.mp4': fs.readFileSync(short), '/slow.mp4': fs.readFileSync(short) };
  const server = http.createServer((req, res) => {
    const at = req.url.split('?')[0];
    seen.push([at, req.headers['user-agent']]);
    if (videos[at]) {
      const video = videos[at];
      const from = Number((/bytes=(\d+)-/.exec(req.headers.range || '') || [0, 0])[1]);
      res.writeHead(206, { 'Content-Type': 'video/mp4', 'Content-Range': 'bytes ' + from + '-' + (video.length - 1) + '/' + video.length, 'Accept-Ranges': 'bytes' });
      return at === '/slow.mp4' ? setTimeout(() => res.end(video.subarray(from)), slowly) : res.end(video.subarray(from));
    }
    if (at === '/again' && seen.filter(([p]) => p === at).length > 2) return lost === 'refused' ? (res.writeHead(503), res.end('busy')) : req.socket.destroy();
    if (at === '/gone.png') return req.socket.destroy();
    if (at === '/refuses') { res.writeHead(403); return res.end('no'); }
    if (at === '/file.bin') { res.writeHead(200, { 'Content-Type': 'application/octet-stream' }); return res.end('x'.repeat(1000)); }
    if (!PAGES[at]) { res.writeHead(404); return res.end(); }
    res.writeHead(200, Object.assign({ 'Content-Type': 'text/html' }, at === '/strict' ? { 'Content-Security-Policy': "default-src 'none'; require-trusted-types-for 'script'" } : {}));
    return res.end('<!doctype html>' + PAGES[at].replace('PORT', server.address().port));
  });
  return new Promise((r) => server.listen(0, () => r(server)));
}

// ---------- One box for all of them ----------

let screen; let site; let count = 1;
const live = []; // the pages made
function newPage(more = {}) {
  const page = new LivePage(Object.assign({ screen, workspace: ++count, dir: path.join(dir, 'run'), pictures: path.join(dir, 'web') }, more));
  live.push(page);
  return page;
}
const load = (page, at, more) => page.load(site + at, 1080, 1920, Object.assign({ filterName: 'Morning' }, more));
// In the page's own world, as its scripts are.
async function own(page, expression) {
  const { result, exceptionDetails } = await page.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (exceptionDetails) throw new Error(exceptionDetails.exception.description);
  return result.value;
}
const time = (page, which = 0) => own(page, 'document.querySelectorAll("video")[' + which + '].currentTime');
// The colours of a picture's corners, and its size.
function look(file) {
  const [width, height] = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', file], { encoding: 'utf8' }).stdout.trim().split(',').map(Number);
  const grey = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-f', 'rawvideo', '-pix_fmt', 'gray', '-'], { maxBuffer: 1 << 26 }).stdout;
  return { width, height, at: (x, y) => grey[y * width + x] };
}
async function tv() {
  const file = path.join(dir, 'tv.jpg');
  fs.writeFileSync(file, await screen.picture());
  return look(file);
}
// A browser that starts within a moment of a turn and of another's end can
// crash (Chromium 156). The box loads that page again a minute later.
async function turnBack() {
  await screen.turn(270);
  await sleep(3000);
}
// A code of 4 by 4 modules, black but for a white border, 30 pixels a module.
const SIDE = 120;
const code = () => {
  const pixels = Buffer.alloc(SIDE * SIDE * 4, 255);
  for (let y = 30; y < 90; y++) for (let x = 30; x < 90; x++) pixels.fill(0, (y * SIDE + x) * 4, (y * SIDE + x) * 4 + 3);
  return { pixels: pixels.toString('base64'), size: SIDE, side: SIDE, margin: 24 };
};
const strip = (text) => ({ lines: [[{ text, colour: '#FFFFFF' }]], size: 42, margin: 24, outline: 2 });

// ---------- The tests ----------

test('a page on the TV moves', async () => {
  const page = newPage();
  const { file } = await load(page, '/moves');
  await page.go();
  await page.show();
  await sleep(500);
  const before = [await own(page, 'n'), await time(page)];
  await sleep(1000);
  const after = [await own(page, 'n'), await time(page)];
  assert.ok(after[0] > before[0] && after[1] > before[1] + 0.5, JSON.stringify([before, after]));
  assert.ok(fs.readFileSync('/proc/' + page.pid + '/cmdline', 'utf8').split('\0').includes('--mute-audio'));
  assert.deepEqual([look(file).width, look(file).height], [1080, 1920]);
});

test('a page fills the TV', async () => {
  const page = newPage();
  await load(page, '/moves');
  await page.show();
  const size = '[innerWidth, innerHeight, innerWidth - document.documentElement.clientWidth]';
  assert.deepEqual(await own(page, size), [1080, 1920, 0]);
  const shot = await tv();
  assert.deepEqual([shot.width, shot.height], [1080, 1920]);
  for (const [x, y] of [[1070, 5], [5, 1910], [1070, 1910]]) assert.ok(Math.abs(shot.at(x, y) - 58) < 12, 'the page to its edges: ' + shot.at(x, y));
  await screen.turn(0);
  try {
    assert.ok(await until(async () => JSON.stringify(await own(page, size)) === '[1920,1080,0]'), JSON.stringify(await own(page, size)));
    const { file } = await page.load(site + '/moves', 1920, 1080, {});
    assert.deepEqual([look(file).width, look(file).height], [1920, 1080]);
  } finally {
    await turnBack();
  }
});

test("a video on a page waits for the page's turn", async () => {
  const page = newPage();
  await load(page, '/two');
  await sleep(4000);
  const before = [await time(page, 0), await time(page, 1)];
  await sleep(1000);
  assert.deepEqual([await time(page, 0), await time(page, 1)], before, 'neither moves on');
  assert.equal(await page.plays(), false);
  await page.go();
  await page.show();
  assert.ok(await until(async () => (await time(page, 0)) > before[0] + 0.3 && (await time(page, 1)) > before[1] + 0.3, 5000), 'both play');
  assert.equal(await page.plays(), true);
  assert.equal(await (async () => { await load(page, '/small'); await page.go(); await sleep(500); return page.plays(); })(), false, 'one too small to count');
});

test('a video goes on from where it was', async () => {
  const page = newPage();
  await load(page, '/moves');
  await page.go();
  await page.show();
  await own(page, 'document.querySelector("video").currentTime = 10');
  await sleep(500);
  await page.hold();
  await screen.front();
  const at = await time(page);
  assert.ok(at >= 10, String(at));
  await sleep(1000);
  assert.equal(await time(page), at);
  await page.go();
  await page.show();
  await sleep(700);
  const now = await time(page);
  assert.ok(now > at && now < at + 2, at + ' then ' + now);
});

test("the length of a page's longest video is known once it has loaded", async () => {
  const page = newPage();
  const length = async (at) => { const { video } = await load(page, at); return video === undefined ? null : Math.round(video); };
  assert.equal(await length('/whole'), 5);
  assert.equal(await length('/moves'), 60);
  assert.equal(await length('/three'), 5, 'not one too small, or out of view');
  assert.equal(await length('/frame'), 60, 'one in a frame too');
  assert.equal(await length('/corner'), null, 'a page without one');
  slowly = 2000;
  assert.equal(await length('/late'), 5, 'one that is slow to say');
});

test("a video with no end doesn't hold the TV", async () => {
  const page = newPage();
  assert.equal((await load(page, '/endless')).video, undefined);
  assert.equal(await own(page, 'document.querySelector("video").duration === Infinity'), true);
  assert.equal((await load(page, '/broken')).video, undefined, 'nor one that is not there');
});

test('a whole video starts again at each turn', async () => {
  const [one, two] = [newPage(), newPage()];
  await load(one, '/moves', { whole: () => true });
  await load(two, '/moves', { whole: () => false });
  for (const page of [one, two]) {
    assert.equal(await page.plays(), false);
    await page.go();
    await page.show();
    await own(page, 'document.querySelector("video").currentTime = 10');
    await sleep(700);
    await page.hold();
    await screen.front();
  }
  await sleep(300);
  assert.equal(await time(one), 0, 'at its beginning already, as its first frame has to be there');
  const at = await time(two);
  assert.ok(at >= 10, String(at));
  for (const page of [one, two]) { await page.go(); await page.show(); await sleep(700); }
  assert.ok((await time(one)) > 0.3 && (await time(one)) < 3, String(await time(one)));
  assert.ok((await time(two)) > at && (await time(two)) < at + 2, String(await time(two)));
});

test('a video that had ended plays again', async () => {
  const page = newPage();
  await load(page, '/once', { whole: () => true });
  await page.go();
  await page.show();
  const ended = () => own(page, 'document.querySelector("video").ended');
  assert.ok(await until(ended, 15000), 'it plays once');
  await page.hold();
  await sleep(300);
  assert.deepEqual([await time(page), await page.plays()], [0, false]);
  await page.go();
  await sleep(500);
  assert.equal(await page.plays(), true);
  assert.ok((await time(page)) > 0.1 && (await time(page)) < 3);
  // Without the whole video, it stays as it ended.
  page.whole = () => false;
  assert.ok(await until(ended, 15000));
  await page.hold();
  await page.go();
  await sleep(300);
  assert.equal(await ended(), true);
});

test('a video that ended while its page loaded plays at the first turn', async () => {
  const page = newPage();
  const shot = page.send.bind(page);
  page.send = async (method, ...rest) => { // as on a slow box: 6 seconds to take its picture
    if (method === 'Page.captureScreenshot') await sleep(6000);
    return shot(method, ...rest);
  };
  await load(page, '/once', { whole: () => true });
  await sleep(300);
  assert.equal(await time(page), 0);
  await page.go();
  await sleep(500);
  assert.equal(await page.plays(), true);
});

test('a video the page has paused stays paused', async () => {
  const page = newPage();
  assert.equal(Math.round((await load(page, '/stands', { whole: () => true })).video), 5);
  await own(page, 'document.querySelector("video").currentTime = 2');
  await page.go();
  await page.hold();
  await page.go();
  await sleep(300);
  assert.equal(await page.plays(), false);
  assert.equal(await time(page), 2, 'where the page put it');
});

test('a video in a frame from another site waits too', async () => {
  const page = newPage();
  await load(page, '/frame');
  assert.ok(page.worlds.size >= 2, 'the box is in the frame too');
  await sleep(300);
  assert.equal(await page.plays(), false);
  await page.go();
  await page.show();
  assert.ok(await until(() => page.plays(), 5000), 'and plays at its turn');
});

test('only part of a page is said to be only part', async () => {
  const page = newPage();
  const { file, incomplete } = await load(page, '/part');
  assert.ok(fs.existsSync(file));
  assert.match(incomplete, /^\/gone\.png: ERR_/);
  assert.equal((await load(page, '/elsewhere')).incomplete, undefined, "another host's doesn't count");
  assert.equal((await load(page, '/goes')).incomplete, undefined);
  assert.equal(await own(page, 'location.pathname'), '/moves', 'a page that goes elsewhere is waited for there');
});

test('a page that fails to load says why', async () => {
  const page = newPage();
  await assert.rejects(page.load('http://127.0.0.1:1/', 1080, 1920, {}), { message: /ERR_(CONNECTION_REFUSED|UNSAFE_PORT)/ });
  const stop = new AbortController();
  setTimeout(() => stop.abort(), 200);
  await assert.rejects(load(page, '/moves', { signal: stop.signal }), { message: 'it was stopped' });
  assert.ok((await load(page, '/strict')).file, 'and it can load another');
});

test('the address code and the strip are over a page', async () => {
  const page = newPage();
  await load(page, '/strict');
  await page.draw({ key: 'a', code: code(), strip: strip('7:42 PM') });
  await page.go();
  await page.show();
  await sleep(300);
  const shot = await tv();
  const right = 1080 - 24; const bottom = 1920 - 24;
  assert.ok(shot.at(right - 3, bottom - 3) > 240 && shot.at(right - SIDE + 3, bottom - SIDE + 3) > 240, 'its white border');
  assert.ok(shot.at(right - 60, bottom - 60) < 15, 'its black modules');
  assert.ok(Math.abs(shot.at(right + 4, bottom - 60) - 58) < 12 && Math.abs(shot.at(right - 60, bottom + 4) - 58) < 12, 'the page beside it');
  let light = 0;
  for (let y = bottom - 42; y < bottom; y++) for (let x = 24; x < 300; x++) if (shot.at(x, y) > 130) light++;
  assert.ok(light > 300, 'the strip: ' + light);
});

test('a picture of the TV has the live page on it', async () => {
  const page = newPage();
  await load(page, '/counts');
  await page.show();
  await sleep(300);
  const first = (await tv()).at(540, 960);
  await sleep(2000);
  const second = (await tv()).at(540, 960);
  assert.ok(first >= 20 && second > first + 40, first + ' then ' + second);
});

test('everything on the TV turns together', async () => {
  const page = newPage();
  const upright = async (width, height) => {
    await page.draw({ key: 'a', code: code(), strip: strip('7:42 PM') });
    await sleep(300);
    const shot = await tv();
    assert.deepEqual([shot.width, shot.height], [width, height]);
    assert.ok(shot.at(190, 90) > 240 && shot.at(90, 190) < 80, "the page's corner, wider than high");
    assert.ok(shot.at(width - 27, height - 27) > 240 && shot.at(width - 84, height - 84) < 15, 'the code, bottom right');
    let light = 0;
    for (let y = height - 66; y < height - 24; y++) for (let x = 24; x < 300; x++) if (shot.at(x, y) > 130) light++;
    assert.ok(light > 300, 'the strip, bottom left: ' + light);
  };
  await load(page, '/corner');
  await page.show();
  await upright(1080, 1920);
  await screen.turn(0);
  try {
    assert.ok(await until(async () => (await own(page, 'innerWidth')) === 1920));
    await upright(1920, 1080);
  } finally {
    await turnBack();
  }
  assert.ok(!/video-rotate/.test(fs.readFileSync(path.join(__dirname, '..', 'player.js'), 'utf8')), 'mpv turns nothing');
});

test("a page that loads doesn't cover the player", async () => {
  const player = await screen.start('mpv', ['--no-config', '--vo=wlshm', '--force-window', '--idle', '--fullscreen']);
  try {
    const shown = async () => (await screen.look()).shown && screen.fills((pid) => pid === player.pid);
    assert.ok(await until(shown), 'the player is on the TV');
    const page = newPage();
    let covered = 0;
    let loading = true;
    const watch = (async () => { while (loading) { if (!(await shown())) covered++; await sleep(5); } })();
    await load(page, '/strict');
    loading = false;
    await watch;
    assert.equal(covered, 0);
    await page.show();
    assert.ok(!(await shown()) && (await screen.look()).shown, 'the page is in front');
    process.kill(page.pid, 'SIGKILL');
    await until(() => !page.running);
    await screen.front();
    assert.ok(await until(shown, 2000), 'and the player fills the TV again');
  } finally {
    player.kill('SIGKILL');
  }
});

test('a page is drawn while it loads behind the player', async () => {
  const page = newPage();
  const player = screen.start('mpv', ['--no-config', '--fullscreen', '--vo=wlshm', '--idle=yes', '--force-window=yes', '--really-quiet']);
  try {
    assert.ok(await until(async () => (await screen.look()).shown), 'the player has the screen');
    const names = async () => (await screen.outputs()).map((o) => o.name);
    const before = await names();
    let hidden = 0;
    let loads = true;
    const watch = (async () => { while (loads) { if (!(await screen.look()).shown) hidden++; assert.deepStrictEqual(await names(), before); await sleep(20); } })();
    // It asks for its picture once it has been drawn 20 times.
    await load(page, '/draws');
    loads = false;
    await watch;
    assert.strictEqual(hidden, 0, 'the player stayed on the TV');
    assert.ok(seen.some(([at]) => at === '/drawn.png'), 'it was drawn as it loaded');
    // Behind the player again, with the screen it loaded on gone.
    assert.strictEqual(screen.twins.size, 0);
    assert.strictEqual(JSON.parse(spawnSync('swaymsg', ['-s', screen.socket, '-t', 'get_outputs', '-r'], { encoding: 'utf8' }).stdout).length, before.length);
    await page.go();
    await page.show();
    await screen.front();
  } finally {
    player.kill('SIGKILL');
  }
});

test('two pages load at once', async () => {
  const [a, b] = [newPage(), newPage()];
  const got = await Promise.all([load(a, '/corner'), load(b, '/strict')]);
  for (const { file } of got) assert.strictEqual(look(file).width, 1080);
  assert.strictEqual(screen.twins.size, 0);
  for (const page of [a, b]) { await page.go(); await page.show(); }
});

test('a page that empties itself keeps the address code', async () => {
  const page = newPage();
  await load(page, '/empties');
  const over = { key: 'a', code: code(), strip: null };
  await page.draw(over);
  await sleep(1500);
  assert.equal(await own(page, 'document.body.textContent'), 'new');
  await page.draw(over); // as each tick does
  await page.show();
  await sleep(200);
  assert.ok((await tv()).at(1080 - 27, 1920 - 27) > 240);
});

test("a page can't find what is drawn over it", async () => {
  const page = newPage();
  await load(page, '/moves');
  await page.draw({ key: 'http://10.0.0.25/', code: code(), strip: strip('7:42 PM') });
  const found = await own(page, `(() => {
    const all = [...document.querySelectorAll('*')];
    return JSON.stringify([document.documentElement.outerHTML, all.map((e) => e.innerText), all.map((e) => String(e.shadowRoot)), document.querySelectorAll('canvas').length, typeof tvbox]);
  })()`);
  assert.ok(!/7:42|10\.0\.0\.25|ShadowRoot/.test(found), found.slice(0, 500));
  assert.ok(found.endsWith(',0,"undefined"]'), found.slice(-60));
});

test('a page that asks something is answered', async () => {
  const page = newPage();
  await load(page, '/asks');
  await page.go();
  await page.show();
  const before = await own(page, 'n');
  assert.ok(await until(async () => (await own(page, 'n')) >= before + 3, 5000), 'it goes on');
});

test("a page can't open a window", async () => {
  const page = newPage();
  await load(page, '/opens');
  await page.show();
  assert.ok(await until(() => own(page, 'typeof done === "boolean"'), 3000));
  const pages = async () => (await page.browser.send('Target.getTargets')).targetInfos.filter((t) => t.type === 'page').length;
  assert.ok(await until(async () => (await pages()) === 1, 3000), String(await pages()));
  // One that gets through all the same is closed.
  await page.browser.send('Target.createTarget', { url: site + '/strict' });
  assert.ok(await until(async () => (await pages()) === 1, 3000), 'closed');
  await screen.front();
  assert.equal(await screen.fills((pid) => pid === page.pid), false, 'the photo is in front');
});

test("a page can't put a file on the box", async () => {
  const page = newPage();
  await load(page, '/saves');
  assert.ok(await until(async () => (await own(page, 'at')) === 'refused', 5000), 'where the box is: ' + await own(page, 'at'));
  await sleep(500);
  const found = spawnSync('find', ['/', '-xdev', '-name', 'kept*', '-not', '-path', '/proc/*'], { encoding: 'utf8' }).stdout;
  assert.equal(found, '');
});

test('a page keeps nothing on the box', async () => {
  const page = newPage();
  await load(page, '/cookie');
  assert.equal(await own(page, 'had'), '');
  await load(page, '/cookie');
  assert.equal(await own(page, 'had'), 'kept=yes', 'while its browser runs');
  const { profile } = page.browser;
  page.stop();
  assert.ok(await until(() => !fs.existsSync(profile)), 'its files go');
  await load(page, '/cookie');
  assert.equal(await own(page, 'had'), '');
});

test('the box checks a site as the browser it loads it in', async () => {
  const page = newPage();
  seen.length = 0;
  await load(page, '/strict');
  const [check, loaded] = seen.filter(([at]) => at === '/strict').map(([, agent]) => agent);
  assert.ok(check && check === loaded && !/Headless/.test(check), check + ' | ' + loaded);
  const { file, refused } = await load(page, '/refuses');
  assert.equal(refused, 'it answered 403 Forbidden');
  assert.ok(fs.existsSync(file), 'a note');
});

test('a page whose browser stops says so', async () => {
  const page = newPage();
  let why = null;
  page.onStop = (w) => { why = w; };
  await load(page, '/strict');
  process.kill(page.pid, 'SIGKILL');
  assert.ok(await until(() => why, 1000));
  assert.equal(why, 'its browser stopped, signal SIGKILL');
  assert.equal(page.running, false);
  const gone = load(page, '/hangs');
  assert.ok((await gone).file, 'and loads again in a new one');
  await sleep(2000);
  await assert.rejects(page.plays(500), { message: 'it stopped answering' });
  page.stop();
});

test('a page that loads itself again and fails gives way', async () => {
  for (const [how, why] of [['refused', 'it went to a page that answered 503'], ['cut off', "it went to a page that can't be reached"]]) {
    const page = newPage();
    let said = null;
    page.onStop = (w) => { said = w; };
    lost = how;
    seen.length = 0;
    await load(page, '/again');
    assert.ok(await until(() => said, 6000), how);
    assert.equal(said, why);
    assert.equal(page.running, false);
  }
});

test('an address with a # loads over itself', async () => {
  const page = newPage();
  await load(page, '/strict#a');
  const from = Date.now();
  await load(page, '/strict#a');
  await load(page, '/strict#b');
  assert.ok(Date.now() - from < 20000);
  assert.equal(await own(page, 'location.hash'), '#b');
});

test('a page that is let go as it loads is not loaded', async () => {
  const page = newPage();
  await page.open();
  seen.length = 0;
  const stop = new AbortController();
  const check = page.load(site + '/strict', 1080, 1000, { signal: stop.signal }); // never that size: 3 s
  setTimeout(() => stop.abort(), 1000);
  await assert.rejects(check, { message: 'it was stopped' });
  await sleep(3500);
  assert.equal(seen.filter(([at]) => at === '/strict').length, 1, 'only looked at');
});

test('a browser that will not start is left alone for a minute', async () => {
  let tries = 0;
  const page = newPage({ screen: Object.assign(Object.create(screen), { startPage: (command, args, ...rest) => { tries++; return screen.startPage('false', args, ...rest); } }) });
  await assert.rejects(load(page, '/strict'), { message: "the browser didn't start: its browser stopped, exit code 1" });
  await assert.rejects(load(page, '/strict'), { message: "the browser didn't start a moment ago" });
  assert.equal(tries, 1);
});

(async () => {
  if (!has('sway') || !has('chromium') || !has('grim')) { console.log('0 passed (not tried here: no sway or Chromium)'); return; }
  process.env.WLR_BACKENDS = 'headless';
  process.env.WLR_RENDERER = 'pixman';
  // A container can't sandbox Chromium (e2e/fakes/chromium). On the box it is.
  if (process.getuid() === 0) {
    fs.writeFileSync(path.join(dir, 'chromium'), '#!/bin/bash\nexec /usr/bin/chromium --no-sandbox "$@"\n', { mode: 0o755 });
    process.env.PATH = dir + ':' + process.env.PATH;
  }
  const server = await serve();
  site = 'http://127.0.0.1:' + server.address().port;
  screen = await startScreen({ rotate: 270, dir: path.join(dir, 'screen'), log: () => {}, chip: null });
  await screen.command('output * mode --custom 1920x1080');
  await screen.look(); // it sets the scale
  const [, , part = 0, parts = 1] = process.argv; // "0 4" runs the first of every four
  for (const [i, [name, f]] of tests.entries()) {
    if (i % parts !== Number(part)) continue;
    const from = Date.now();
    try { await f(); passed++; if (process.env.TIMES) console.log((Date.now() - from) / 1000 + ' s  ' + name); } catch (e) { console.error('FAIL: ' + name + '\n  ' + e.stack.split('\n').slice(0, 4).join('\n  ')); process.exitCode = 1; }
    for (const page of live.splice(0)) page.stop();
    await screen.front().catch(() => {});
  }
  console.log(passed + ' passed' + (process.exitCode ? ', some FAILED' : ''));
  screen.child.kill('SIGKILL');
  await sleep(300);
  fs.rmSync(dir, { recursive: true, force: true });
  process.exit();
})();
