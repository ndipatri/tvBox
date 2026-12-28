#!/usr/bin/env node
// What was said in the chat (chat.js), kept so the owner can look back at it
// and make the box better: the questions, the AI's words, the tools it used
// with what they answered, the taps, and what each request cost. On the box:
//
//   node ~/tvBox/scheduler/chat-log.js             the last day with a chat
//   node ~/tvBox/scheduler/chat-log.js 2026-12-27  that day
//   node ~/tvBox/scheduler/chat-log.js all         every day kept
//
// `full` at the end shows what the tools answered whole, not its start only.
// One file a day, <date>.jsonl, a line for each thing said or done. Only the
// box's own user can read them. No web address and no tool gives them:
// anyone on the Wi-Fi can use those. Pictures and keys aren't kept.
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');

const DAYS = 90;
const MOST_BYTES = 50 * 1024 * 1024; // all the days together
const LONGEST = 4000; // letters of one text: a tool can answer with a whole page
const START = 200; // letters of a tool's answer, when it is read
const DAY_FILE = /^(\d{4}-\d{2}-\d{2})\.jsonl$/;
const ANY_KEY = /\bsk-[A-Za-z0-9_-]{16,}/g; // one typed in the chat by mistake

const dateOf = (d) => [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
// The days kept, oldest first.
function daysIn(dir) {
  try { return fs.readdirSync(dir).filter((f) => DAY_FILE.test(f)).sort(); } catch (e) {
    if (e.code === 'ENOENT') return [];
    throw e;
  }
}

// Gives write(talk, what): `talk` has the conversation's id and its key, which
// is taken out of whatever is written. It never throws: the chat goes on.
function createChatLog({ dir, now, log }) {
  let failing = false; // so a full card is logged once, not for every line
  function safely(work) {
    try { work(); failing = false; } catch (e) {
      if (!failing) log('ERROR: Chat: the conversations couldn\'t be kept: ' + e.message);
      failing = true;
    }
  }
  function tidy() {
    const oldest = new Date(now());
    oldest.setDate(oldest.getDate() - DAYS);
    let left = MOST_BYTES;
    for (const f of daysIn(dir).reverse()) {
      const file = path.join(dir, f);
      left -= fs.statSync(file).size;
      if (f.slice(0, 10) < dateOf(oldest) || left < 0) fs.rmSync(file, { force: true });
    }
  }
  const short = (k, v) => (typeof v === 'string' && v.length > LONGEST ? v.slice(0, LONGEST) + '… (' + (v.length - LONGEST) + ' letters more)' : v);
  if (dir) {
    safely(tidy);
    setInterval(() => safely(tidy), 24 * 60 * 60 * 1000).unref();
  }
  return function write({ id, key }, what) {
    if (!dir) return;
    safely(() => {
      const at = now();
      // The key first, whole: a text cut short could end in half of it.
      const hide = (k, v) => (typeof v === 'string' ? short(k, v.split(key).join('[the key]').replace(ANY_KEY, '[a key]')) : v);
      const line = JSON.stringify(Object.assign({ at: at.toISOString(), talk: id }, what), hide);
      fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
      fs.appendFileSync(path.join(dir, dateOf(at) + '.jsonl'), line + '\n', { mode: 0o600 });
    });
  };
}

// ---- Reading it ----

// The lines of a day as text, one conversation after the other.
function inWords(lines, full) {
  const talks = new Map();
  for (const line of lines) {
    let one;
    try { one = JSON.parse(line); } catch (e) { continue; } // the power went while it was written
    if (!talks.has(one.talk)) talks.set(one.talk, []);
    talks.get(one.talk).push(one);
  }
  const start = (text) => {
    const flat = text.replace(/\s+/g, ' ');
    return full ? text : flat.length > START ? flat.slice(0, START) + '…' : flat;
  };
  const said = (o) => {
    if (o.tool) return 'AI used ' + o.tool + ' ' + JSON.stringify(o.args);
    if (o.answered !== undefined) return (o.wrong ? 'The box refused: ' : 'The box answered: ') + start(o.answered);
    if (o.cost !== undefined) return '(' + o.model + ', ' + o.answers + (o.answers === 1 ? ' answer' : ' answers') + ', $' + o.cost.toFixed(4) + ', ' + o.seconds + ' s)';
    if (o.list) return 'Box showed a list: ' + o.list + ': ' + o.items.join(', ');
    if (o.tapped) return 'Person tapped: ' + o.text;
    if (o.trouble) return '(' + o.trouble + ')';
    return { you: 'Person: ', ai: 'AI: ', box: 'Box: ' }[o.who] + o.text + (o.pictures ? ' [' + o.pictures + (o.pictures === 1 ? ' picture]' : ' pictures]') : '');
  };
  const time = (o) => new Date(o.at).toLocaleTimeString('en-US');
  return [...talks].map(([id, all]) => '== ' + new Date(all[0].at).toLocaleString('en-US') + ', conversation ' + id + '\n' +
    all.map((o) => time(o) + '  ' + said(o)).join('\n')).join('\n\n')
    // Nothing in it may steer the terminal it is read in.
    .replace(/[\x00-\x08\x0b-\x1f\x7f-\x9f]/g, '');
}

function main(asked, dir = path.join(os.homedir(), 'video-scheduler', 'chat-log')) {
  const full = asked.includes('full');
  const [which] = asked.filter((a) => a !== 'full');
  const days = daysIn(dir);
  const picked = which === 'all' ? days : which ? days.filter((f) => f === which + '.jsonl') : days.slice(-1);
  if (!picked.length) return 'No conversations ' + (which && which !== 'all' ? 'on ' + which : 'kept') + '.';
  return inWords(picked.flatMap((f) => fs.readFileSync(path.join(dir, f), 'utf8').split('\n').filter(Boolean)), full);
}

module.exports = { createChatLog, main };
if (require.main === module) console.log(main(process.argv.slice(2)));
