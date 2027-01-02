// Tests for the box's setup (scheduler/setup.sh), run with Node:
//   node scheduler/tests/setup.test.js
// Each test runs the real script as a dry run: TVBOX_ROOT stands in for /,
// with fake apt-get, systemctl and the other system commands first on PATH,
// and no terminal (stdin from /dev/null), as on a card's first boot.
'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const SCRIPT = path.join(__dirname, '..', 'setup.sh');

let passed = 0;
const tests = [];
function test(name, fn) { tests.push([name, fn]); }

// A throwaway machine: `root` stands in for /, `home` is the user's home.
// Every fake command appends its name and arguments to `calls`.
function machine() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'setup-test-'));
  const m = {
    dir,
    root: path.join(dir, 'root'),
    home: path.join(dir, 'home'),
    fakes: path.join(dir, 'fakes'),
    calls: path.join(dir, 'calls'),
  };
  fs.mkdirSync(m.root);
  fs.mkdirSync(m.home);
  fs.mkdirSync(m.fakes);
  for (const name of ['apt-get', 'systemctl', 'timedatectl', 'usermod', 'groupadd', 'getent']) {
    fs.writeFileSync(path.join(m.fakes, name),
      '#!/bin/bash\necho "' + name + ' $*" >> "' + m.calls + '"\nexit 0\n', { mode: 0o755 });
  }
  m.videos = path.join(m.home, 'video-scheduler');
  m.pinFile = path.join(m.videos, 'upload-pin');
  m.run = (env = {}) => {
    const r = spawnSync('bash', [SCRIPT], {
      env: Object.assign({}, process.env, {
        TVBOX_ROOT: m.root,
        TVBOX_USER: 'tester',
        TVBOX_HOME: m.home,
        PATH: m.fakes + ':' + process.env.PATH,
      }, env),
      stdio: ['ignore', 'pipe', 'pipe'],
      encoding: 'utf8',
      timeout: 60000,
    });
    return { status: r.status, out: r.stdout + r.stderr };
  };
  m.installed = () => fs.existsSync(m.calls) && fs.readFileSync(m.calls, 'utf8').includes('apt-get install');
  return m;
}

test('setup notes which software it installed', () => {
  const m = machine();
  const r = m.run();
  assert.equal(r.status, 0, r.out);
  const noted = fs.readFileSync(path.join(m.root, 'opt', 'tvbox', 'version'), 'utf8').trim();
  const repo = path.join(__dirname, '..', '..');
  const log = spawnSync('git', ['-c', 'safe.directory=*', '-C', repo, 'log', '-1', '--format=%H', '--', 'scheduler', 'pages', ':!scheduler/tests'], { encoding: 'utf8' });
  assert.equal(noted, (log.stdout || '').trim());
});

test('setup puts the designs for pages on the box', () => {
  const m = machine();
  const app = path.join(m.root, 'opt', 'tvbox');
  fs.mkdirSync(path.join(app, 'pages', 'gone'), { recursive: true });
  const r = m.run();
  assert.equal(r.status, 0, r.out);
  const list = (dir) => fs.readdirSync(dir, { recursive: true }).map(String).sort();
  assert.deepEqual(list(path.join(app, 'pages')), list(path.join(__dirname, '..', '..', 'pages')));
  assert.ok(!fs.existsSync(path.join(app, 'pages.new')));
});

test('setup puts the chat\'s app on the box, and takes the old one away', () => {
  const m = machine();
  const app = path.join(m.root, 'opt', 'tvbox');
  fs.mkdirSync(path.join(app, 'chat-app', 'gone'), { recursive: true });
  const r = m.run();
  assert.equal(r.status, 0, r.out);
  const list = (dir) => fs.readdirSync(dir, { recursive: true }).map(String).sort();
  assert.deepEqual(list(path.join(app, 'chat-app')), list(path.join(__dirname, '..', 'chat-app')));
  assert.ok(!fs.existsSync(path.join(app, 'chat-app.new')));
});

test('a copy of the app that fails leaves the one there', () => {
  const m = machine();
  const app = path.join(m.root, 'opt', 'tvbox');
  fs.mkdirSync(path.join(app, 'chat-app'), { recursive: true });
  fs.writeFileSync(path.join(app, 'chat-app', 'files.json'), 'from before');
  fs.writeFileSync(path.join(m.fakes, 'cp'), '#!/bin/bash\ncase "$*" in *chat-app*) exit 1;; esac\nexec /bin/cp "$@"\n', { mode: 0o755 });
  assert.notEqual(m.run().status, 0);
  assert.equal(fs.readFileSync(path.join(app, 'chat-app', 'files.json'), 'utf8'), 'from before');
});

test('a copy of the designs that fails leaves the ones there', () => {
  const m = machine();
  const app = path.join(m.root, 'opt', 'tvbox');
  fs.mkdirSync(path.join(app, 'pages'), { recursive: true });
  fs.writeFileSync(path.join(app, 'pages', 'designs.json'), 'from before');
  // cp fails on the designs, as with a full card.
  fs.writeFileSync(path.join(m.fakes, 'cp'), '#!/bin/bash\n[ "$1" = -R ] && exit 1\nexec /bin/cp "$@"\n', { mode: 0o755 });
  assert.notEqual(m.run().status, 0);
  assert.equal(fs.readFileSync(path.join(app, 'pages', 'designs.json'), 'utf8'), 'from before');
});

test('setup and sync mean the same by the box\'s software', () => {
  const what = (f) => /--format=%H -- (.*?) 2>/.exec(fs.readFileSync(path.join(__dirname, '..', f), 'utf8').replace(/ > "\$app\/version"/, ''))[1];
  assert.equal(what('setup.sh'), what('sync_videos.sh'));
  assert.ok(what('setup.sh').split(' ').includes('pages'));
});

// ---- Setup asks for no upload PIN ----

test('setup asks for no upload PIN and removes an old one', () => {
  const m = machine();
  fs.mkdirSync(m.videos);
  fs.writeFileSync(m.pinFile, '4321\n');
  const r = m.run({ TVBOX_UPLOAD_PIN: '4321' }); // an old habit: ignored
  assert.equal(r.status, 0, r.out);
  assert.ok(!fs.existsSync(m.pinFile), 'the old PIN file is gone');
  assert.ok(r.out.includes('The upload PIN is no longer used, so it was removed.'), r.out);
  assert.ok(!/Choose a PIN|PIN saved|No upload PIN set/.test(r.out), r.out);
  // Nothing in setup asks for one, terminal or not.
  const text = fs.readFileSync(SCRIPT, 'utf8');
  assert.ok(!/TVBOX_UPLOAD_PIN|read -rs/.test(text), 'setup has no PIN prompt or setting');
  // Run again: nothing to remove, nothing said.
  const again = m.run();
  assert.equal(again.status, 0, again.out);
  assert.ok(!again.out.includes('upload PIN'), again.out);
});

test('setup makes the photos folder', () => {
  const m = machine();
  assert.equal(m.run().status, 0);
  assert.ok(fs.existsSync(path.join(m.videos, 'photos')), 'the photos folder exists');
  assert.ok(fs.statSync(path.join(m.videos, 'photos')).isDirectory());
  fs.writeFileSync(path.join(m.videos, 'photos', '00001-a.jpg'), 'A');
  const r = m.run();
  assert.equal(r.status, 0, r.out);
  assert.equal(fs.readFileSync(path.join(m.videos, 'photos', '00001-a.jpg'), 'utf8'), 'A');
});

test('setup lets the box read the tilt switch', () => {
  const m = machine();
  const r = m.run({ TVBOX_UPLOAD_PIN: '4321' });
  assert.equal(r.status, 0, r.out);
  const calls = fs.readFileSync(m.calls, 'utf8');
  assert.ok(/apt-get install .*\bgpiod\b/.test(calls), calls);
  assert.ok(/usermod -aG \S*\bgpio\b\S* tester/.test(calls), calls);
});

test('setup lets the box read roboPower', () => {
  const m = machine();
  const r = m.run();
  assert.equal(r.status, 0, r.out);
  const calls = fs.readFileSync(m.calls, 'utf8');
  assert.ok(/getent group dialout\b/.test(calls), 'makes sure the group exists: ' + calls);
  assert.ok(/usermod -aG \S*\bdialout\b\S* tester/.test(calls), calls);
  const unit = fs.readFileSync(path.join(m.root, 'etc', 'systemd', 'system', 'tvbox.service'), 'utf8');
  assert.ok(/^SupplementaryGroups=.*\bdialout\b/m.test(unit), unit);
  assert.ok(fs.existsSync(path.join(m.root, 'opt', 'tvbox', 'power_sensor.js')), 'power_sensor.js is copied to /opt/tvbox');
});

test('setup installs what shares the screen', () => {
  const m = machine();
  const r = m.run();
  assert.equal(r.status, 0, r.out);
  const installs = fs.readFileSync(m.calls, 'utf8').split('\n').filter((l) => l.startsWith('apt-get install'));
  const screen = installs.find((l) => /\bsway\b/.test(l));
  assert.ok(screen && /\bgrim\b/.test(screen) && /\bkbd\b/.test(screen), installs.join('\n'));
  assert.ok(screen.includes('--no-install-recommends'), 'or a terminal and a menu come along: ' + screen);
  assert.ok(!installs.some((l) => /kms\+\+/.test(l)), installs.join('\n'));
  for (const f of ['screen.js', 'tied.js']) assert.ok(fs.existsSync(path.join(m.root, 'opt', 'tvbox', f)), f + ' is copied to /opt/tvbox');
  const unit = fs.readFileSync(path.join(m.root, 'etc', 'systemd', 'system', 'tvbox.service'), 'utf8');
  for (const line of ['User=tester', 'PAMName=login', 'TTYPath=/dev/tty7', 'ExecStartPre=+/usr/bin/chvt 7', 'After=systemd-timesyncd.service systemd-logind.service']) {
    assert.ok(unit.split('\n').includes(line), line + ' in\n' + unit);
  }
});

test('setup installs qrencode for the address code', () => {
  const m = machine();
  const r = m.run({ TVBOX_UPLOAD_PIN: '4321' });
  assert.equal(r.status, 0, r.out);
  const calls = fs.readFileSync(m.calls, 'utf8');
  assert.ok(/apt-get install .*\bqrencode\b/.test(calls), calls);
  assert.ok(fs.existsSync(path.join(m.root, 'opt', 'tvbox', 'address_code.js')), 'address_code.js is copied to /opt/tvbox');
});

test('setup installs the fonts for the time and weather strip', () => {
  const m = machine();
  const r = m.run({ TVBOX_UPLOAD_PIN: '4321' });
  assert.equal(r.status, 0, r.out);
  const calls = fs.readFileSync(m.calls, 'utf8');
  assert.ok(/apt-get install .*\bfonts-dejavu-core\b/.test(calls), calls);
  assert.ok(fs.existsSync(path.join(m.root, 'opt', 'tvbox', 'overlay.js')), 'overlay.js is copied to /opt/tvbox');
});

test('setup installs the HDMI-CEC tools', () => {
  const m = machine();
  const r = m.run({ TVBOX_UPLOAD_PIN: '4321' });
  assert.equal(r.status, 0, r.out);
  const calls = fs.readFileSync(m.calls, 'utf8');
  assert.ok(/apt-get install .*\bv4l-utils\b/.test(calls), calls);
  assert.ok(fs.existsSync(path.join(m.root, 'opt', 'tvbox', 'cec.js')), 'cec.js is copied to /opt/tvbox');
});

test('setup installs Chromium', () => {
  const m = machine();
  const r = m.run();
  assert.equal(r.status, 0, r.out);
  const calls = fs.readFileSync(m.calls, 'utf8');
  assert.ok(/apt-get install .*\bchromium\b/.test(calls), calls);
  assert.ok(fs.existsSync(path.join(m.root, 'opt', 'tvbox', 'webshot.js')), 'webshot.js is copied to /opt/tvbox');
  for (const f of ['browser.js', 'in_page.js', 'live_page.js', 'page_slots.js']) assert.ok(fs.existsSync(path.join(m.root, 'opt', 'tvbox', f)), 'and ' + f);
  assert.ok(fs.existsSync(path.join(m.root, 'opt', 'tvbox', 'pages.js')), 'pages.js too: the website needs it');
  for (const f of ['mcp.js', 'chat.js', 'chat-port.js', 'chat-anthropic.js', 'chat-openai.js', 'chat-page.js', 'form.js', 'chat-form.js', 'list.js', 'chat-log.js', 'chat-suggestions.js', 'chat-settings.js', 'photo_reading.js', 'private_file.js']) {
    assert.ok(fs.existsSync(path.join(m.root, 'opt', 'tvbox', f)), 'and ' + f);
  }
  for (const n of [180, 192, 512]) assert.ok(fs.existsSync(path.join(m.root, 'opt', 'tvbox', 'icons', 'chat-' + n + '.png')), 'and the chat\'s icons');
  for (const f of ['manifest.json', 'decline.js']) assert.ok(fs.existsSync(path.join(m.root, 'opt', 'tvbox', 'decline_cookies', f)), 'and what declines cookie notices');
});

const chatPin = (m) => path.join(m.videos, 'chat-pin');
test('setup makes a PIN once', () => {
  const m = machine();
  const first = m.run();
  assert.equal(first.status, 0, first.out);
  const pin = fs.readFileSync(chatPin(m), 'utf8').trim();
  assert.match(pin, /^[0-9]{6}$/);
  assert.equal(fs.statSync(chatPin(m)).mode & 0o777, 0o600);
  assert.ok(!first.out.includes(pin), 'it isn\'t printed');
  assert.match(first.out, /cat ~\/video-scheduler\/chat-pin/);
  const second = m.run();
  assert.equal(second.status, 0, second.out);
  assert.equal(fs.readFileSync(chatPin(m), 'utf8').trim(), pin);
  assert.ok(!second.out.includes(pin));
  assert.match(second.out, /cat ~\/video-scheduler\/chat-pin/);
});

test('setup replaces a PIN that can\'t be used', () => {
  const m = machine();
  fs.mkdirSync(m.videos, { recursive: true });
  for (const bad of ['', 'abc']) {
    fs.writeFileSync(chatPin(m), bad);
    const r = m.run();
    assert.equal(r.status, 0, r.out);
    assert.match(fs.readFileSync(chatPin(m), 'utf8'), /^[0-9]{6}\n$/);
  }
});

test('setup goes on when the PIN can\'t be made', () => {
  const m = machine();
  fs.mkdirSync(chatPin(m), { recursive: true });
  const r = m.run();
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /WARNING: the PIN couldn't be made/);
});

test('setup adds no playlists of its own', () => {
  const m = machine();
  const r = m.run();
  assert.equal(r.status, 0, r.out);
  assert.ok(!fs.existsSync(path.join(m.videos, 'filters.json')), 'no custom playlists are made');
  assert.ok(!r.out.includes('Added the starting playlists'), r.out);
});

(async () => {
  for (const [name, fn] of tests) {
    try { await fn(); passed++; } catch (e) { console.error('FAIL: ' + name + '\n  ' + e.message); process.exitCode = 1; }
  }
  console.log(passed + ' passed' + (process.exitCode ? ', some FAILED' : ''));
})();
