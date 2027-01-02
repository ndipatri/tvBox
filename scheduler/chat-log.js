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
// anyone on the Wi-Fi can use those. Pictures, keys and the PIN aren't kept.
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');

const DAYS = 90;
const MOST_BYTES = 50 * 1024 * 1024; // all the days together
const LONGEST = 4000; // letters of one text: a tool can answer with a whole page
const START = 200; // letters of a tool's answer, when it is read
const MOST_READ = 5 * 1024 * 1024; // bytes, to find the last questions
const CHUNK = 256 * 1024;
const DAY_FILE = /^(\d{4}-\d{2}-\d{2})\.jsonl$/;
const SAID = ['text', 'args', 'answered', 'suggested', 'list', 'items']; // what may have a PIN someone typed
const ANY_KEY = /\bsk-[A-Za-z0-9_-]{16,}/g; // one typed in the chat by mistake

const dateOf = (d) => [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
// The days kept, oldest first.
function daysIn(dir) {
  try { return fs.readdirSync(dir).filter((f) => DAY_FILE.test(f)).sort(); } catch (e) {
    if (e.code === 'ENOENT') return [];
    throw e;
  }
}

// Only a number that is the PIN, not one with it inside: chat-suggestions.js
// has to hide the same from an AI, whether a guess was right or not.
function withoutPin(what, pin) {
  if (!pin) return what;
  const number = new RegExp('(?<![0-9])' + pin + '(?![0-9])', 'g');
  const hide = (k, v) => (typeof v === 'string' ? v.replace(number, '[the PIN]') : typeof v === 'number' && String(v) === pin ? '[the PIN]' : v);
  const said = Object.entries(what).filter(([k]) => SAID.includes(k));
  return Object.assign({}, what, JSON.parse(JSON.stringify(Object.fromEntries(said), hide)));
}

// Gives write(talk, what): `talk` has the conversation's id and its key, which
// is taken out of whatever is written. So is the PIN for the settings, pin(), from
// what was said. It never throws: the chat goes on.
function createChatLog({ dir, now, log, pin = () => null }) {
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
      // Both whole, before a text is cut short, or it could end in half of one.
      const hide = (k, v) => (typeof v === 'string' ? v.split(key).join('[the key]').replace(ANY_KEY, '[a key]') : v);
      const line = JSON.stringify(Object.assign({ at: at.toISOString(), talk: id }, withoutPin(JSON.parse(JSON.stringify(what, hide)), pin())), short);
      fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
      fs.appendFileSync(path.join(dir, dateOf(at) + '.jsonl'), line + '\n', { mode: 0o600 });
    });
  };
}

// ---- The last questions ----

// The last `most` questions that were typed, or tapped as a suggestion, none
// from before `since`, oldest first: { asked: [{ at, text, asked }], bytes (read) }.
// Each day is read from its end, and no more than is needed, without holding up
// the player.
async function lastAsked(dir, { most, since = '' }) {
  const asked = [];
  let bytes = 0;
  // Whether that was enough.
  function take(line) {
    if (!line.includes('"asked":"')) return false;
    let one;
    try { one = JSON.parse(line); } catch (e) { return false; } // the power went while it was written
    if (one.who !== 'you' || !['typed', 'suggestion'].includes(one.asked) || typeof one.text !== 'string' || typeof one.at !== 'string') return false;
    if (one.at < since) return true;
    asked.push({ at: one.at, text: one.text, asked: one.asked });
    return asked.length >= most;
  }
  async function readDay(name) {
    let file;
    try { file = await fs.promises.open(path.join(dir, name)); } catch (e) {
      if (e.code === 'ENOENT') return false; // just tidied away
      throw e;
    }
    try {
      let left = (await file.stat()).size;
      let rest = Buffer.alloc(0); // of a line that starts further up
      while (left > 0) {
        const size = Math.min(CHUNK, left, MOST_READ - bytes);
        if (!size) return true;
        const { buffer, bytesRead } = await file.read(Buffer.alloc(size), 0, size, left - size);
        bytes += bytesRead;
        left -= size;
        const all = Buffer.concat([buffer, rest]);
        const from = left ? all.indexOf('\n') + 1 : 0;
        rest = left && !from ? all : all.subarray(0, from);
        if (left && !from) continue;
        if (all.toString('utf8', from).split('\n').reverse().some(take)) return true;
      }
      return false;
    } finally { await file.close(); }
  }
  for (const name of dir ? daysIn(dir).reverse() : []) if (await readDay(name)) break;
  return { asked: asked.reverse(), bytes };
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
    if (o.suggested) return 'AI suggested, from ' + o.questions + ' questions: ' + o.suggested.join(' / ') + ' (' + o.model + ', $' + o.cost.toFixed(4) + ')';
    if (o.cost !== undefined) return '(' + o.model + ', ' + o.answers + (o.answers === 1 ? ' answer' : ' answers') + ', $' + o.cost.toFixed(4) + ', ' + o.seconds + ' s)';
    if (o.list) return 'Box showed a list: ' + o.list + ': ' + o.items.join(', ');
    if (o.asked === 'suggestion') return 'Person tapped the suggestion: ' + o.text;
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

module.exports = { createChatLog, lastAsked, main };
if (require.main === module) console.log(main(process.argv.slice(2)));
