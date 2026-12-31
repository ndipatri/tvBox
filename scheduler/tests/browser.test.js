// Tests for the browser the chat's page is tested in (browser.js), with a
// small page of its own, run with Node: node scheduler/tests/browser.test.js
'use strict';
const assert = require('assert');
const http = require('http');
const { spawnSync } = require('child_process');
const { openBrowser, nap } = require('./browser.js');

const PAGE = `<!DOCTYPE html><title>Small</title>
<label for="a">Name</label><input id="a"><button id="b">Go</button><button disabled onclick="document.title = 'tapped'">Off</button>
<label for="f">Files</label><input type="file" id="f" multiple>
<p id="said"></p>
<script>
  document.getElementById('b').onclick = async () => {
    const said = document.getElementById('said');
    try { said.textContent = await (await fetch('/api/hello', { method: 'POST', body: document.getElementById('a').value })).text(); } catch (e) { said.textContent = 'no answer'; }
  };
  document.getElementById('f').onchange = (e) => { document.getElementById('said').textContent = [...e.target.files].map((f) => f.name + ' ' + f.size).join(); };
</script>`;

const tests = [];
const test = (name, fn) => tests.push([name, fn]);
async function until(ready) {
  for (let i = 0; i < 200; i++) { const got = await ready(); if (got) return got; await nap(25); }
  throw new Error('waited too long');
}
const find = (tab, role, name) => until(async () => (await tab.tree()).find((x) => x.role === role && x.name === name));
const tap = async (tab, name) => { const { middle } = (await (await find(tab, 'button', name)).at()); await tab.touch(middle.x, middle.y); };

test('it is used as a phone is', async (open) => {
  const tab = await open();
  assert.equal(await tab.js('isSecureContext'), false, 'as over plain http');
  const { middle } = await (await find(tab, 'textbox', 'Name')).at();
  await tab.touch(middle.x, middle.y);
  await tab.write('Ann');
  await until(async () => (await find(tab, 'textbox', 'Name')).value === 'Ann');
  assert.equal((await find(tab, 'button', 'Off')).off, true);
  await tap(tab, 'Off');
  await tap(tab, 'Go');
  await find(tab, 'StaticText', 'Hello Ann');
  assert.equal(await tab.js('document.title'), 'Small', 'nothing happens on a button that is off');
  const [asked] = tab.asked.filter((r) => r.path === '/api/hello');
  assert.deepEqual([asked.method, asked.status, tab.errors], ['POST', 200, []]);
});

test('files are picked in it', async (open) => {
  const tab = await open();
  const pick = await until(async () => (await tab.tree()).find((x) => x.role === 'button' && x.name.startsWith('Files')));
  const { middle } = await pick.at();
  await tab.pickIn(() => tab.touch(middle.x, middle.y), [__filename]);
  await until(async () => (await tab.tree()).some((x) => /^browser\.test\.js \d+$/.test(x.name)));
});

test('an answer can be held, changed or lost', async (open) => {
  let go;
  let does = () => new Promise((r) => { go = r; });
  let heard = 0;
  const tab = await open({ meet: ({ path }) => (path === '/api/hello' ? does() : undefined), answered: () => { heard += 1; } });
  await tap(tab, 'Go');
  await until(() => go);
  await nap(50);
  assert.ok(!(await tab.tree()).some((x) => x.name === 'Hello'));
  go();
  await find(tab, 'StaticText', 'Hello');
  assert.equal(heard, 1);
  does = () => ({ status: 500, body: 'Broken' });
  await tap(tab, 'Go');
  await find(tab, 'StaticText', 'Broken');
  does = () => 'fail';
  await tap(tab, 'Go');
  await find(tab, 'StaticText', 'no answer');
});

test('errors, and what is out of reach, are told of', async (open) => {
  const tab = await open();
  await tab.js('setTimeout(() => { throw new Error("oh no"); }); fetch("http://example.com/").catch(() => {}); console.error("so bad");');
  await until(() => ['oh no', 'so bad', 'example.com'].every((t) => tab.errors.some((e) => e.includes(t))));
});

test('no browser is said in words', async () => {
  const r = spawnSync(process.execPath, ['-e', `require('fs').existsSync = () => false; require(${JSON.stringify(require.resolve('./browser.js'))}).openBrowser().catch((e) => console.log(e.message))`], { encoding: 'utf8', timeout: 10000 });
  assert.match(r.stdout, /These tests need Chromium or Chrome/);
});

(async () => {
  let passed = 0;
  const site = http.createServer((req, res) => {
    let body = '';
    req.on('data', (d) => { body += d; });
    req.on('end', () => { res.setHeader('Content-Type', 'text/html'); res.end(req.url === '/api/hello' ? ('Hello ' + body).trim() : PAGE); });
  });
  await new Promise((r) => { site.listen(0, '127.0.0.1', r); });
  const browser = await openBrowser();
  browser.lead(site.address().port);
  for (const [name, fn] of tests) {
    const phone = await browser.phone();
    try { await fn(async (options) => { const tab = await phone.tab(options); await tab.go('/'); return tab; }); passed++; } catch (e) { console.error('FAIL: ' + name + '\n  ' + e.stack); process.exitCode = 1; }
    await phone.away();
  }
  await browser.end();
  site.closeAllConnections();
  site.close();
  console.log(passed + ' passed' + (process.exitCode ? ', some FAILED' : ''));
})().catch((e) => { console.error('FAIL: ' + (e.stack || e)); process.exit(1); });
