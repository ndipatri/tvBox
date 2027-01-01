// Tests for what holds the TV (scheduler/screen.js), run with Node:
//   node scheduler/tests/screen.test.js
// Stand-ins for sway and grim, and a real sway with no TV where there is one
// (in the rehearsal's image, not on a Mac).
'use strict';
const assert = require('assert');
const { spawn, spawnSync } = require('child_process');
const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');
const { startScreen, Screen, swayConfig, graphicsChip } = require('../screen.js');

let passed = 0;
const tests = [];
function test(name, fn) { tests.push([name, fn]); }
const has = (command) => spawnSync('sh', ['-c', 'command -v ' + command]).status === 0;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (what, ms = 10000) => {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(50)) if (await what()) return true;
  return false;
};

const made = [];
const folder = () => { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'scr-')); made.push(dir); return dir; };

// Runs `fn` with programs of these names first on PATH: { name: bash script }.
async function withPrograms(programs, fn) {
  const dir = folder();
  for (const [name, script] of Object.entries(programs)) fs.writeFileSync(path.join(dir, name), '#!/bin/bash\n' + script + '\n', { mode: 0o755 });
  const before = process.env.PATH;
  process.env.PATH = dir + ':' + before;
  try { return await fn(); } finally { process.env.PATH = before; }
}

// sway's socket, answered by `answer(type, text)`. What it was asked is in `asked`.
async function fakeSway(answer) {
  const socketPath = path.join(folder(), 'sway-ipc.sock');
  const asked = [];
  const server = net.createServer((socket) => {
    let got = Buffer.alloc(0);
    socket.on('error', () => {});
    socket.on('data', (chunk) => {
      got = Buffer.concat([got, chunk]);
      if (got.length < 14 || got.length < 14 + got.readUInt32LE(6)) return;
      const type = got.readUInt32LE(10);
      const text = got.toString('utf8', 14);
      asked.push(text || type);
      const reply = answer(type, text);
      if (reply === undefined) return; // it hangs
      const body = Buffer.from(JSON.stringify(reply));
      const head = Buffer.from(got.subarray(0, 14));
      head.writeUInt32LE(body.length, 6);
      socket.write(head);
      socket.write(body); // in two pieces
    });
  });
  await new Promise((r) => server.listen(socketPath, r));
  return { socketPath, asked, close: () => server.close() };
}

// A TV as sway tells of it, and sway doing as it is told.
function tv(more = {}) {
  const t = Object.assign({ name: 'HDMI-A-1', active: true, power: true, scale: 1, current_mode: { width: 1920, height: 1080 } }, more);
  const s = { outputs: [t], windows: [], obeys: true, hangs: false };
  s.answer = (type, text) => {
    if (s.hangs) return undefined;
    if (type === 3) return s.outputs;
    if (type === 4) return { nodes: [{ nodes: [{ nodes: s.windows, floating_nodes: [] }] }] };
    const power = /^output \* power (on|off)$/.exec(text);
    if (power && s.obeys) for (const o of s.outputs) o.power = power[1] === 'on';
    const scale = /^output (\S+) scale (\S+)$/.exec(text);
    if (scale) for (const o of s.outputs) if (o.name === scale[1]) o.scale = Number(scale[2]);
    return [{ success: !/nonsense/.test(text), error: 'Unknown/invalid command' }];
  };
  return s;
}
async function onFakeSway(t, fn) {
  const sway = await fakeSway(t.answer);
  const dir = folder();
  const screen = new Screen({ child: null, socket: sway.socketPath, env: Object.assign({}, process.env, { XDG_RUNTIME_DIR: dir, WAYLAND_DISPLAY: 'wayland-1' }), dir, rotate: 270, words: [] });
  try { return await fn(screen, sway.asked, dir); } finally { sway.close(); }
}

test('keys on a keyboard change nothing', async () => {
  const lines = swayConfig(270).trim().split('\n');
  assert.ok(lines.includes('input * events disabled'), 'nothing plugged in is listened to');
  assert.ok(!lines.some((l) => /^bind/.test(l)), 'and no key has a use');
  assert.ok(lines.includes('output * transform 270 bg #000000 solid_color'), lines.join('\n'));
});

test('the signal counts as off only when the screen says so', async () => {
  const t = tv();
  await onFakeSway(t, async (screen, asked) => {
    assert.equal(await screen.power(false), true);
    assert.ok(asked.includes('output * power off'));
    assert.equal((await screen.look()).on, false);
    assert.equal(await screen.power(true), true);
    // Slow to do it.
    t.obeys = false;
    setTimeout(() => { t.outputs[0].power = false; }, 300);
    assert.equal(await screen.power(false), true);
    // One that never does, and one that won't.
    t.outputs[0].power = true;
    const started = Date.now();
    await assert.rejects(screen.power(false), { message: 'the screen still says it is on' });
    const took = Date.now() - started;
    assert.ok(took >= 1900 && took < 4000, took + ' ms');
    await assert.rejects(screen.command('output nonsense'), { message: 'sway output nonsense: Unknown/invalid command' });
    // None there: nothing to say it.
    t.outputs = [];
    assert.equal(await screen.power(true), false);
    t.hangs = true;
    await assert.rejects(screen.power(false), { message: "sway didn't answer" });
  });
});

test('the screen says whether the TV is there and the player is on it', async () => {
  const t = tv();
  await onFakeSway(t, async (screen, asked) => {
    screen.player = 42;
    const mine = { pid: 42, visible: true, fullscreen_mode: 1 };
    assert.deepEqual(await screen.look(), { there: true, on: true, size: { width: 1080, height: 1920 }, shown: false });
    for (const [window, shown] of [[mine, true], [{ ...mine, pid: 7 }, false], [{ ...mine, visible: false }, false], [{ ...mine, fullscreen_mode: 0 }, false]]) {
      t.windows = [window];
      assert.equal((await screen.look()).shown, shown, JSON.stringify(window));
    }
    await screen.turn(0);
    assert.deepEqual((await screen.look()).size, { width: 1920, height: 1080 });
    assert.ok(asked.includes('output * transform 0'));
    assert.ok(!asked.some((a) => / scale /.test(a)), 'a 1080p TV is as pages want it');
    // A 4K one in its place, under another name.
    t.outputs = tv({ name: 'HDMI-A-2', current_mode: { width: 3840, height: 2160 } }).outputs;
    assert.deepEqual((await screen.look()).size, { width: 3840, height: 2160 }, 'its own pixels');
    await screen.look();
    assert.deepEqual(asked.filter((a) => / scale /.test(a)), ['output HDMI-A-2 scale 2'], 'once');
    t.outputs = [];
    assert.deepEqual(await screen.look(), { there: false, on: false, size: null, shown: false });
  });
});

test('a picture that takes too long is given up', async () => {
  await onFakeSway(tv(), (screen, asked, dir) => withPrograms({
    grim: 'echo "grim $* $WAYLAND_DISPLAY" > ' + dir + '/asked; [ -e ' + dir + '/hang ] && sleep 60; [ -e ' + dir + '/refuse ] && { echo "failed to copy output HDMI-A-1" >&2; exit 1; }; echo picture > "${@: -1}"',
    mpv: 'for a in "$@"; do case "$a" in --vo-image-outdir=*) out="${a#*=}" ;; esac; done; mkdir -p "$out"; { echo jpeg of; cat "${@: -1}"; } > "$out/00000001.jpg"',
  }, async () => {
    assert.equal((await screen.picture()).toString(), 'jpeg of\npicture\n');
    assert.match(fs.readFileSync(dir + '/asked', 'utf8'), /^grim -o HDMI-A-1 -s 1 -t ppm .*tv\.ppm wayland-1\n$/);
    fs.writeFileSync(dir + '/refuse', '');
    await assert.rejects(screen.picture(), { message: 'failed to copy output HDMI-A-1' });
    fs.writeFileSync(dir + '/hang', '');
    const started = Date.now();
    await assert.rejects(screen.picture(), { message: "grim didn't finish in 5 seconds" });
    assert.ok(Date.now() - started < 7000);
    assert.deepEqual(fs.readdirSync(dir).sort(), ['asked', 'hang', 'refuse'], 'nothing is left behind');
  }));
});

test('the graphics chip is found by its driver', () => {
  const dir = folder();
  const device = (name, driver) => {
    fs.mkdirSync(path.join(dir, 'sys', name, 'device'), { recursive: true });
    fs.mkdirSync(path.join(dir, 'drivers', driver), { recursive: true });
    fs.symlinkSync(path.join(dir, 'drivers', driver), path.join(dir, 'sys', name, 'device', 'driver'));
    fs.mkdirSync(path.join(dir, 'dev'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'dev', name), '');
  };
  const where = { dev: path.join(dir, 'dev'), sys: path.join(dir, 'sys') };
  assert.equal(graphicsChip(where), null);
  device('card0', 'v3d');
  device('renderD128', 'other');
  assert.equal(graphicsChip(where), null);
  device('renderD129', 'v3d');
  assert.equal(graphicsChip(where), path.join(dir, 'dev', 'renderD129'));
});

// ---- With setpriv, so on Linux ----

// A stand-in that makes sway's two sockets, and answers as one TV.
const SWAY = (dir) => 'echo "$WLR_RENDER_DRM_DEVICE|$WLR_LIBINPUT_NO_DEVICES|$(ls -A "$XDG_RUNTIME_DIR" | wc -l)" >> ' + dir + '/started\n' +
  'exec node ' + dir + '/sway.js';
const SWAY_JS = `
const net = require('net');
const dir = process.env.XDG_RUNTIME_DIR;
net.createServer(() => {}).listen(dir + '/wayland-1');
net.createServer((s) => s.on('data', (d) => {
  const type = d.readUInt32LE(10);
  const body = Buffer.from(JSON.stringify(type === 3 ? [{ name: 'X', active: true, power: true, scale: 1, current_mode: { width: 1920, height: 1080 } }] : type === 4 ? {} : [{ success: true }]));
  d.writeUInt32LE(body.length, 6);
  s.write(Buffer.concat([d.subarray(0, 14), body]));
})).listen(dir + '/sway-ipc.0.1.sock');`;
const onLinux = (fn) => () => (has('setpriv') ? fn() : console.log('   (not tried here: no setpriv)'));

test('nothing is left running when the player is killed', onLinux(async () => {
  const dir = folder();
  fs.writeFileSync(dir + '/sway.js', SWAY_JS);
  fs.writeFileSync(dir + '/player.js', `
    const code = ${JSON.stringify(path.join(__dirname, '..'))};
    require(code + '/screen.js').startScreen({ rotate: 90, dir: ${JSON.stringify(dir)} + '/run', log: console.log, chip: '/dev/dri/renderD128' })
      .then(async (screen) => { await screen.start('sleep', ['300']);
        // A page's picture being taken, and roboPower's port (a pipe that nobody writes to).
        require(code + '/webshot.js').run('sleep', ['300'], { timeout: 300000 }).catch(() => {});
        require(code + '/power_sensor.js').openPort(${JSON.stringify(dir + '/port')}, { data() {}, close() {} });
        setTimeout(() => console.log('started'), 500); setInterval(() => {}, 1000); });`);
  spawnSync('mkfifo', [dir + '/port']);
  const alive = (pid) => { try { return !/^State:\s+Z/m.test(fs.readFileSync('/proc/' + pid + '/status', 'utf8')); } catch (e) { return false; } };
  await withPrograms({ sway: SWAY(dir) }, async () => {
    // Killed, asked to end, and killed again: each start finds no old sockets.
    for (const signal of ['SIGKILL', 'SIGTERM', 'SIGKILL']) {
      const player = spawn('node', [dir + '/player.js'], { stdio: ['ignore', 'pipe', 'inherit'] });
      let said = '';
      player.stdout.on('data', (d) => { said += d; });
      assert.ok(await until(() => /started/.test(said)), 'it started');
      const pids = spawnSync('pgrep', ['-P', player.pid], { encoding: 'utf8' }).stdout.trim().split('\n');
      assert.equal(pids.length, 4, 'sway, mpv, the page and the port');
      player.kill(signal);
      assert.ok(await until(() => !pids.some(alive), 3000), 'all are gone after ' + signal);
    }
  });
  assert.equal(fs.readFileSync(dir + '/started', 'utf8'), '/dev/dri/renderD128|1|0\n'.repeat(3), 'on the graphics chip, in an empty folder');
}));

test("a screen that doesn't start says why", onLinux(async () => {
  await withPrograms({ sway: 'echo "[ERROR] no seat" >&2; exit 3' }, async () => {
    const logs = [];
    await assert.rejects(startScreen({ rotate: 0, dir: folder(), log: (m) => logs.push(m), chip: null }),
      { message: "The screen didn't start (exit code 3). Its last words: [ERROR] no seat" });
    assert.deepEqual(logs, ["WARNING: Couldn't find the graphics chip. Going on without it."]);
  });
}));

// ---- With the real sway ----

test('a real sway shows, turns and pictures a window', async () => {
  if (!has('sway') || !has('grim')) return console.log('   (not tried here: no sway)');
  process.env.WLR_BACKENDS = 'headless';
  process.env.WLR_RENDERER = 'pixman';
  const dir = folder();
  const screen = await startScreen({ rotate: 270, dir, log: () => {} });
  const size = (jpeg) => { const f = path.join(dir, 'see.jpg'); fs.writeFileSync(f, jpeg); return spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', f], { encoding: 'utf8' }).stdout.trim(); };
  const colours = (jpeg) => { // of the top and the bottom
    const f = path.join(dir, 'see.jpg');
    fs.writeFileSync(f, jpeg);
    const rgb = spawnSync('ffmpeg', ['-v', 'error', '-i', f, '-vf', 'scale=1:2:flags=area', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-']).stdout;
    return [rgb[0] > 150, rgb[5] > 150]; // red on top, blue below
  };
  try {
    await screen.command('output * mode --custom 1920x1080');
    const clip = path.join(dir, 'clip.png');
    spawnSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'color=red:s=108x96', '-f', 'lavfi', '-i', 'color=blue:s=108x96', '-filter_complex', 'vstack', '-frames:v', '1', clip]);
    const child = await screen.start('mpv', ['--no-config', '--fullscreen', '--vo=wlshm', '--image-display-duration=inf', clip]);
    child.stdout.resume(); child.stderr.resume();
    assert.ok(await until(async () => (await screen.look()).shown), 'mpv fills the screen');
    await sleep(500);
    assert.deepEqual((await screen.look()).size, { width: 1080, height: 1920 });
    let jpeg = await screen.picture();
    assert.deepEqual([size(jpeg), colours(jpeg)], ['1080,1920', [true, true]], 'upright, portrait');
    await screen.turn(90);
    await sleep(500);
    jpeg = await screen.picture();
    assert.deepEqual([size(jpeg), colours(jpeg)], ['1080,1920', [true, true]], 'upright, turned over');
    for (const degrees of [0, 180]) {
      await screen.turn(degrees);
      await sleep(500);
      assert.equal(size(await screen.picture()), '1920,1080', 'landscape at ' + degrees);
    }
    // The signal, and a TV that is unplugged and comes back.
    assert.equal(await screen.power(false), true);
    assert.equal((await screen.look()).on, false);
    await assert.rejects(screen.picture());
    assert.equal(await screen.power(true), true);
    assert.ok((await screen.look()).shown);
    const [{ name }] = await screen.outputs();
    await screen.command('output ' + name + ' unplug');
    assert.deepEqual(await screen.look(), { there: false, on: false, size: null, shown: false });
    assert.equal(await screen.power(true), false);
    await screen.turn(90); // for when there is one
    await screen.command('create_output');
    assert.ok(await until(async () => (await screen.look()).shown), 'mpv is back on it');
    assert.equal((await screen.outputs())[0].transform, '90');
    // A 4K TV: pages twice the size, mpv at its own pixels.
    await screen.command('output * mode --custom 3840x2160');
    await screen.turn(270);
    assert.deepEqual((await screen.look()).size, { width: 2160, height: 3840 });
    assert.equal((await screen.outputs())[0].scale, 2);
    await sleep(500);
    assert.equal(size(await screen.picture()), '1080,1920');
  } finally {
    screen.child.kill('SIGKILL');
  }
});

test('a real sway with no TV from the start has the player on one that comes', async () => {
  if (!has('sway')) return console.log('   (not tried here: no sway)');
  Object.assign(process.env, { WLR_BACKENDS: 'headless', WLR_RENDERER: 'pixman', WLR_HEADLESS_OUTPUTS: '0' });
  const screen = await startScreen({ rotate: 270, dir: folder(), log: () => {} });
  delete process.env.WLR_HEADLESS_OUTPUTS;
  try {
    assert.equal((await screen.look()).there, false);
    await screen.turn(90);
    assert.equal(await screen.power(true), false);
    const child = await screen.start('sleep', ['300']); // some commands sway refuses while there is none
    assert.ok(child.pid);
    await screen.command('create_output');
    assert.equal((await screen.look()).there, true);
    assert.equal((await screen.outputs())[0].transform, '90');
  } finally {
    screen.child.kill('SIGKILL');
  }
});

(async () => {
  let failed = 0;
  for (const [name, fn] of tests) {
    try {
      await fn();
      passed++;
    } catch (e) {
      failed++;
      console.log('FAIL: ' + name + '\n  ' + (e.stack || e));
    }
  }
  for (const dir of made) fs.rmSync(dir, { recursive: true, force: true });
  console.log(failed ? passed + ' passed, some FAILED' : passed + ' passed');
  process.exit(failed ? 1 : 0);
})();
