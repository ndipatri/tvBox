// Tests for what the repo tells an AI agent that someone points at it
// (AGENTS.md and the tvbox-use guide), run with Node:
//   node scheduler/tests/agents.test.js
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { withBox } = require('./hosted_page.js');

const REPO = path.join(__dirname, '..', '..');
const GUIDE = '.claude/skills/tvbox-use/SKILL.md';

let passed = 0;
const tests = [];
function test(name, fn) { tests.push([name, fn]); }

function read(file) {
  assert.ok(fs.existsSync(path.join(REPO, file)), 'the repo has ' + file);
  return fs.readFileSync(path.join(REPO, file), 'utf8');
}
// The guide's part under this heading.
function part(heading) {
  const m = new RegExp('^## ' + heading + '\\n([\\s\\S]*?)(?=^## |(?![\\s\\S]))', 'm').exec(read(GUIDE));
  assert.ok(m, 'the guide has a part headed ' + heading);
  return m[1];
}

test('every guide an agent is sent to is there', () => {
  const links = [...read('AGENTS.md').matchAll(/\]\(([^)#]+)[^)]*\)/g)].map((m) => m[1]).filter((to) => !/^https?:/.test(to));
  assert.equal(links[0], GUIDE);
  for (const to of links) read(to);
  for (const job of ['espresso-station', 'tvbox-schedule']) assert.ok(links.some((to) => to.includes(job)), job);
});

test('nothing people read says filter', () => {
  const said = [];
  const look = (where, text) => { for (const m of text.matchAll(/.{0,40}\bfilters?\b.{0,40}/gi)) said.push(where + ': ' + m[0]); };
  // What the box says: the strings in its code, but for names and addresses.
  // (chat-openai.js has a word of OpenAI's, content_filter, which isn't one.)
  const dir = path.join(REPO, 'scheduler');
  for (const file of fs.readdirSync(dir).filter((f) => /\.(js|sh)$/.test(f))) {
    const code = fs.readFileSync(path.join(dir, file), 'utf8').replace(/^\s*(\/\/|#).*$/gm, '').replace(/\s\/\/ .*$/gm, '');
    for (const [quoted] of code.matchAll(/'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|`(?:\\[\s\S]|[^`\\])*`/g)) {
      const text = quoted.slice(1, -1);
      look(file, text.replace(/^filters?$/, '').replace(/[\w/~$.-]*filters?(-off)?\.json[\w.]*|\/api\/(github-)?filters/g, '')
        .replace(/\$\{[^}]*\}/g, '').replace(/\.filter\(/g, '').replace('If they say filter, they mean', '')
        .replace('bad "filters"', '').replace('{"filters":[]}', '')); // keys in the box's files
    }
  }
  // What the repo tells people and agents, but for its samples of code.
  for (const file of ['README.md', 'AGENTS.md', 'playlists/README.md', GUIDE, ...['espresso-station', 'mochi-cafe'].map((s) => '.claude/skills/' + s + '/SKILL.md')]) {
    look(file, read(file).replace(/^```[\s\S]*?^```/gm, '').replace(/`[^`\n]*`/g, '').replace(/filters\.json/g, ''));
  }
  // The tools' old names, which the box refuses, in code samples too.
  const guides = fs.readdirSync(path.join(REPO, '.claude', 'skills')).map((s) => '.claude/skills/' + s + '/SKILL.md');
  const code = fs.readdirSync(dir).filter((f) => f.endsWith('.js')).map((f) => 'scheduler/' + f);
  for (const file of ['README.md', 'AGENTS.md', 'playlists/README.md', ...guides, ...code]) {
    for (const [old] of read(file).matchAll(/\b(?:get|save|move|remove|switch)_filters?\b|\baddress_for_a_filter\b/g)) said.push(file + ': ' + old);
  }
  assert.deepEqual(said, []);
});

test('the guide names only what the box answers', async () => {
  const text = read(GUIDE);
  // Each is written as `GET /api/...` or `POST /api/...`, or as a curl command.
  const named = new Set([...text.matchAll(/\b(GET|POST) (\/api\/[a-z/-]+)/g)].map((m) => m[1] + ' ' + m[2]));
  for (const line of text.split('\n').filter((l) => /\bcurl\b/.test(l))) {
    for (const [, at] of line.matchAll(/(\/api\/[a-z/-]+)/g)) named.add((/ (-X POST|-d|--data\S*) /.test(line) ? 'POST ' : 'GET ') + at);
  }
  assert.ok(named.size >= 12, [...named].join(', '));
  for (const [, at] of text.matchAll(/(\/api\/[a-z/-]+)/g)) assert.ok([...named].some((n) => n.endsWith(' ' + at)), at + ' is named with how to ask it');
  await withBox(async (box) => {
    for (const each of named) {
      const [method, at] = each.split(' ');
      const r = await fetch(box.site + at, method === 'POST' ? { method, body: '{}' } : {});
      const said = await r.text();
      // Another 404, such as an upload that isn't there, is an answer.
      assert.ok(r.status !== 404 || !said.includes('"Not found."'), each + ': ' + said);
    }
  });
});

test('the guide to using a box is short', () => {
  const words = read(GUIDE).split(/\s+/).filter(Boolean).length;
  assert.ok(words <= 1500, words + ' words');
});

test('the guide says what to ask first and how to undo', () => {
  const ask = part('Ask first').toLowerCase();
  for (const what of [/remove a page/, /remove an upload/, /remove a playlist/, /turn off a playlist from github/]) assert.match(ask, what);
  const undo = part('Undo');
  for (const at of ['/api/pages/versions', '/api/pages/restore']) assert.ok(undo.includes(at), at);
});

test('the guide says how to connect', () => {
  const text = part('Connect');
  assert.match(text, /claude mcp add --scope user --transport http \S+ http:\/\/\S+\/mcp(\s|$)/);
  assert.match(text, /curl/, 'who the curl commands are for');
  const at = (heading) => read(GUIDE).indexOf('\n## ' + heading + '\n');
  assert.ok(at('Find the box') < at('Connect') && at('Connect') < at("See what's on"), 'after Find the box, before See what\'s on');
});

test('the guide names only tools the box has', async () => {
  const named = [...part('Connect').matchAll(/`([a-z_]+)`/g)].map((m) => m[1]);
  assert.ok(named.includes('see_tv'), 'names see_tv: ' + named.join(', '));
  await withBox(async (box) => {
    const r = await fetch(box.site + '/mcp', { method: 'POST', body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }) });
    assert.equal(r.status, 200);
    const has = (await r.json()).result.tools.map((t) => t.name);
    for (const name of named) assert.ok(has.includes(name), name);
  });
});

(async () => {
  for (const [name, fn] of tests) {
    try { await fn(); passed++; } catch (e) { console.error('FAIL: ' + name + '\n  ' + (e.stack || e.message).split('\n').slice(0, 4).join('\n  ')); process.exitCode = 1; }
  }
  console.log(passed + ' passed' + (process.exitCode ? ', some FAILED' : ''));
})();
