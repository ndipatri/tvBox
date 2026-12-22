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
  for (const what of [/remove a page/, /remove an upload/, /remove a filter/, /turn off a filter from github/]) assert.match(ask, what);
  const undo = part('Undo');
  for (const at of ['/api/pages/versions', '/api/pages/restore']) assert.ok(undo.includes(at), at);
});

(async () => {
  for (const [name, fn] of tests) {
    try { await fn(); passed++; } catch (e) { console.error('FAIL: ' + name + '\n  ' + (e.stack || e.message).split('\n').slice(0, 4).join('\n  ')); process.exitCode = 1; }
  }
  console.log(passed + ' passed' + (process.exitCode ? ', some FAILED' : ''));
})();
