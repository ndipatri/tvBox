// Tests for taking a picture of a web page (scheduler/webshot.js), run with Node:
//   node scheduler/tests/webshot.test.js
// Chromium is replaced with a fake.
'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { takePicture, run, clearLeftovers, checkSite, takePagePicture, missingPiece, savePicture, savedPicture } = require('../webshot.js');
const http = require('http');

let passed = 0;
const tests = [];
function test(name, fn) { tests.push([name, fn]); }

test("the box takes a picture of a page at the TV's size", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'webshot-test-')) + '/web';
  const runs = [];
  // A fake Chromium: saves a picture where it is told to.
  const chromium = async (cmd, args, opts) => {
    runs.push({ cmd, args, opts });
    const shot = args.find((a) => a.startsWith('--screenshot=')).slice('--screenshot='.length);
    fs.writeFileSync(shot, 'png');
  };
  const portrait = await takePicture('https://example.com/weather', 1080, 1920, { dir, runChromium: chromium });
  const landscape = await takePicture('https://example.com/weather', 1920, 1080, { dir, runChromium: chromium });
  assert.notEqual(portrait, landscape, 'a new file each time');
  for (const [file, size, call] of [[portrait, '1080,1920', runs[0]], [landscape, '1920,1080', runs[1]]]) {
    assert.equal(path.dirname(file), dir);
    assert.ok(fs.existsSync(file));
    assert.equal(call.cmd, 'chromium');
    assert.equal(call.args[call.args.length - 1], 'https://example.com/weather');
    for (const a of ['--headless', '--hide-scrollbars', '--window-size=' + size, '--screenshot=' + file]) {
      assert.ok(call.args.includes(a), a + ' in ' + call.args.join(' '));
    }
    // What turns down cookie notices is there to load, and nothing else is loaded.
    const extra = call.args.find((a) => a.startsWith('--load-extension=')).slice('--load-extension='.length);
    assert.ok(fs.existsSync(path.join(extra, 'manifest.json')) && fs.existsSync(path.join(extra, 'decline.js')), extra);
    assert.ok(call.args.includes('--disable-extensions-except=' + extra) && !call.args.includes('--disable-extensions'));
    const profile = call.args.find((a) => a.startsWith('--user-data-dir='));
    assert.ok(profile, 'a fresh profile');
    assert.ok(!fs.existsSync(profile.slice('--user-data-dir='.length)), 'the profile is removed afterwards');
    assert.equal(call.opts.timeout, 60000, 'stopped after 60 seconds');
  }
  assert.notEqual(runs[0].args.find((a) => a.startsWith('--user-data-dir=')), runs[1].args.find((a) => a.startsWith('--user-data-dir=')));
  fs.rmSync(path.dirname(dir), { recursive: true, force: true });
});

test('a picture that fails leaves nothing behind', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'webshot-test-')) + '/web';
  let profile;
  // Stopped partway, after saving half a picture.
  const stopped = async (cmd, args) => {
    profile = args.find((a) => a.startsWith('--user-data-dir=')).slice('--user-data-dir='.length);
    fs.writeFileSync(args.find((a) => a.startsWith('--screenshot=')).slice('--screenshot='.length), 'pn');
    throw new Error('it took over 60 seconds');
  };
  await assert.rejects(takePicture('https://example.com', 1080, 1920, { dir, runChromium: stopped }), /over 60 seconds/);
  assert.deepEqual(fs.readdirSync(dir), [], 'no half picture');
  assert.ok(!fs.existsSync(profile), 'no profile');
  await assert.rejects(takePicture('https://example.com', 1080, 1920, { dir, runChromium: async () => {} }), /Chromium saved no picture/);
  assert.deepEqual(fs.readdirSync(dir), []);
  fs.rmSync(path.dirname(dir), { recursive: true, force: true });
});

test('a Chromium run over its time is killed with what it started', async () => {
  // A stand-in for Chromium that starts a child of its own and never ends.
  const forever = 'require("child_process").spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { stdio: "ignore" }); setInterval(() => {}, 1000);';
  const started = Date.now();
  await assert.rejects(run(process.execPath, ['-e', forever], { timeout: 500 }), /it took over 0.5 seconds/);
  assert.ok(Date.now() - started < 5000);
  // Told to stop: killed at once.
  const stop = new AbortController();
  const stopping = run(process.execPath, ['-e', forever], { timeout: 60000, signal: stop.signal });
  stop.abort();
  await assert.rejects(stopping, /it was stopped/);
  // Why a run failed, from its errors, not Chromium's other log lines.
  const failing = 'console.error("[123:456:INFO:x.cc(1)] noise"); console.error("[123:456:ERROR:y.cc(2)] no such page"); process.exit(1)';
  await assert.rejects(run(process.execPath, ['-e', failing], { timeout: 5000 }), /ERROR:y.cc\(2\)\] no such page/);
});

test("profiles left by a run cut short are cleared when the box starts", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'webshot-test-'));
  fs.mkdirSync(path.join(tmp, 'tvbox-chromium-abc', 'Default'), { recursive: true });
  fs.mkdirSync(path.join(tmp, 'tvbox-small-abc')); // a small picture of an upload
  fs.mkdirSync(path.join(tmp, 'something-else'));
  clearLeftovers(tmp);
  assert.deepEqual(fs.readdirSync(tmp), ['something-else']);
  fs.rmSync(tmp, { recursive: true, force: true });
});

// Chromium's network log, as it writes it: the constants, then an event a line.
const constants = { logEventPhase: { PHASE_BEGIN: 1, PHASE_END: 2 }, logEventTypes: { REQUEST_ALIVE: 2, URL_REQUEST_START_JOB: 110, URL_REQUEST_REDIRECTED: 111 },
  netError: { ERR_ABORTED: -3, ERR_CONNECTION_RESET: -101, ERR_NAME_NOT_RESOLVED: -105, ERR_EMPTY_RESPONSE: -324, ERR_CACHE_MISS: -400 } };
function netLog(requests) {
  const events = [];
  requests.forEach(({ url, to, error }, id) => {
    events.push({ params: { url }, phase: 1, source: { id, type: 1 }, time: '1', type: 2 });
    if (to) events.push({ params: { location: to }, phase: 0, source: { id, type: 1 }, time: '2', type: 111 });
    events.push(Object.assign(error ? { params: { net_error: error } } : {}, { phase: 2, source: { id, type: 1 }, time: '3', type: 2 }));
  });
  return '{"constants":' + JSON.stringify(constants) + ',\n"events": [\n' + events.map((e) => JSON.stringify(e)).join(',\n') + '],\n"polledData": []\n}\n';
}

test('the box notices a page that only half loaded', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'webshot-test-'));
  const page = 'https://example.com/sign/';
  const missing = (requests) => { fs.writeFileSync(tmp + '/log', netLog(requests)); return missingPiece(tmp + '/log', page); };
  assert.equal(await missing([{ url: page }, { url: page + 'beans.json?1', error: -324 }]), '/sign/beans.json: ERR_EMPTY_RESPONSE');
  assert.equal(await missing([{ url: page }, { url: page + 'a.jpg' }]), null, 'all there');
  assert.equal(await missing([{ url: page }, { url: page + 'a.json?1', error: -101 }, { url: page + 'a.json?2' }]), null, 'the page asked again');
  assert.equal(await missing([{ url: page }, { url: 'https://ads.example.net/x.js', error: -105 }]), null, 'another host');
  assert.equal(await missing([{ url: page }, { url: page + 'ping', error: -3 }, { url: page + 'font', error: -400 }]), null, 'not the network');
  assert.equal(await missing([{ url: page, to: 'https://www.example.com/' }, { url: 'https://www.example.com/a.jpg', error: -101 }]),
    '/a.jpg: ERR_CONNECTION_RESET', 'where the page moved to');
  fs.writeFileSync(tmp + '/log', 'not a log');
  assert.equal(await missingPiece(tmp + '/log', page), null);
  assert.equal(await missingPiece(tmp + '/none', page), null);
  // The picture says so too.
  const chromium = async (cmd, args) => {
    const arg = (name) => args.find((x) => x.startsWith(name + '=')).slice(name.length + 1);
    fs.writeFileSync(arg('--screenshot'), 'png');
    fs.writeFileSync(arg('--log-net-log'), netLog([{ url: page }, { url: page + 'beans.json', error: -324 }]));
  };
  const got = await takePagePicture(page, 1080, 1920, { dir: tmp + '/web', runChromium: chromium, check: async () => ({}) });
  assert.ok(fs.existsSync(got.file));
  assert.equal(got.incomplete, '/sign/beans.json: ERR_EMPTY_RESPONSE');
  fs.rmSync(tmp, { recursive: true, force: true });
});

test("a site's last good picture is kept on the card", async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'webshot-test-'));
  const [saved, dir] = [tmp + '/.web-pictures', tmp + '/web'];
  assert.equal(savedPicture(saved, 'https://a.com/', 'portrait', dir), null);
  fs.writeFileSync(tmp + '/1.png', 'one');
  fs.writeFileSync(tmp + '/2.png', 'two');
  savePicture(saved, 'https://a.com/', 'portrait', tmp + '/1.png');
  savePicture(saved, 'https://a.com/', 'portrait', tmp + '/2.png');
  const copy = savedPicture(saved, 'https://a.com/', 'portrait', dir);
  assert.equal(path.dirname(copy), dir);
  assert.equal(fs.readFileSync(copy, 'utf8'), 'two', 'the latest');
  assert.equal(fs.readdirSync(saved).length, 1);
  assert.equal(savedPicture(saved, 'https://a.com/', 'landscape', dir), null);
  for (let i = 0; i < 25; i++) savePicture(saved, 'https://b.com/' + i, 'portrait', tmp + '/1.png');
  assert.equal(fs.readdirSync(saved).length, 20, 'no more than 20 kept');
  fs.rmSync(tmp, { recursive: true, force: true });
});

// A small web server: `routes` maps a path to [status, body, headers].
function serve(routes) {
  const agents = [];
  const server = http.createServer((req, res) => {
    agents.push(req.headers['user-agent']);
    const [status, body, headers] = routes[req.url] || [404, 'Not Found', {}];
    res.writeHead(status, Object.assign({ 'Content-Type': 'text/html' }, headers || {}));
    res.end(body);
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => {
    resolve({ url: 'http://127.0.0.1:' + server.address().port, agents, close: () => server.close() });
  }));
}
const UA = 'Mozilla/5.0 (X11; Linux aarch64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/156.0.0.0 Safari/537.36';

test('the box checks whether a site lets it in', async () => {
  const page = '<!doctype html><html><body>' + 'news '.repeat(500) + '</body></html>';
  const site = await serve({
    '/forbidden': [403, 'Access denied'],
    '/blocked': [200, 'Unknown Error', { 'Content-Type': 'text/plain' }],
    '/moved': [301, '', { Location: '/page' }],
    '/page': [200, page],
  });
  try {
    const check = (p) => checkSite(site.url + p, { userAgent: UA });
    assert.deepEqual(await check('/forbidden'), { refused: 'it answered 403 Forbidden' });
    assert.deepEqual(await check('/blocked'), { refused: 'it answered only "Unknown Error"' });
    assert.deepEqual(await check('/moved'), {});
    assert.deepEqual(await check('/page'), {});
    assert.ok(site.agents.length >= 5 && site.agents.every((a) => a === UA), JSON.stringify(site.agents));
  } finally {
    site.close();
  }
  assert.deepEqual(await checkSite('http://127.0.0.1:1/', { userAgent: UA }), {}, 'unreachable is left to Chromium');
});

test('a picture of a page, or a note for a site that refuses the box', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'webshot-test-')) + '/web';
  const shot = [];
  const chromium = async (cmd, args) => {
    shot.push(args[args.length - 1]);
    fs.writeFileSync(args.find((a) => a.startsWith('--screenshot=')).slice('--screenshot='.length), 'png');
  };
  const page = await takePagePicture('https://example.com/weather', 1080, 1920,
    { dir, runChromium: chromium, check: async () => ({}), filterName: 'Weather' });
  assert.ok(page.file && !page.refused);
  assert.equal(shot[0], 'https://example.com/weather');
  const note = await takePagePicture('http://cnn.com', 1080, 1920,
    { dir, runChromium: chromium, check: async () => ({ refused: 'it answered only "Unknown Error"' }), filterName: 'CNN <b>' });
  assert.equal(note.refused, 'it answered only "Unknown Error"');
  assert.ok(shot[1].startsWith('file://'), 'the note, not the site: ' + shot[1]);
  assert.ok(fs.existsSync(note.file));
  assert.ok(!fs.existsSync(shot[1].slice('file://'.length)), 'the note page is deleted after its picture');
  fs.rmSync(path.dirname(dir), { recursive: true, force: true });
});

test('the note names the playlist, the site and what it answered', () => {
  const { noteHtml } = require('../webshot.js');
  const html = noteHtml('CNN <b>', 'http://cnn.com/', 'it answered only "Unknown Error"');
  assert.ok(html.includes('CNN &lt;b&gt;'), 'escaped');
  assert.ok(html.includes('cnn.com') && html.includes('Unknown Error'), html);
  assert.ok(!html.includes('CNN <b>'), 'the name is not taken as HTML');
});

(async () => {
  for (const [name, fn] of tests) {
    try { await fn(); passed++; } catch (e) { console.error('FAIL: ' + name + '\n  ' + e.message); process.exitCode = 1; }
  }
  console.log(passed + ' passed' + (process.exitCode ? ', some FAILED' : ''));
})();
