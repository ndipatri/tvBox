// The chat's Port: the box's own words for what an AI is sent and what comes
// back. chat.js speaks only these. An adapter (chat-anthropic.js,
// chat-openai.js) puts them into one company's words and back. Nothing here,
// or in chat.js, names a company.
//
// An adapter: { id, name, keysPage, limitHint, models, check(), ask() }
//   models: [{ id, name, about, effort, maxTokens, prices: { in, keep, reuse, out } }]
//     prices in dollars for a million tokens: read, kept for reuse, reused, written
//   check({ key, model, signal }) -> promise of { ok: true } or trouble
//   ask(what buildAsk() gives)    -> promise of an answer or trouble
// It makes one request each time and keeps nothing.
//
// An answer: { calls: [{ id, name, args, bad }], words, end, raw, used }
//   bad: its arguments can't be read as an object
//   end: done | tools | cut (ran out of room) | declined
//   raw: the answer as the company sent it, for ask() to send back unchanged
// Trouble: { trouble, after, again, used, status }
//   trouble: one of TROUBLES; again: a second try is right; after: seconds to wait
// used: { in, kept, reused, out }, no token counted twice. Missing means that
//   nobody knows, and the most it could have cost counts. FREE means nothing.
'use strict';

const TROUBLES = ['unreachable', 'key', 'credit', 'slow', 'busy', 'conversation', 'request', 'other'];
const ENDS = ['done', 'tools', 'cut', 'declined'];
const FREE = Object.freeze({ in: 0, kept: 0, reused: 0, out: 0 });

const isPlain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

// ---- What is sent ----

// `turns`: the conversation, in order:
//   { said (the person's words, or null), results: [{ id, parts, error }] }
//     results of the tools the answer before asked for; parts is what the
//     tool gave: { type: 'text', text } and { type: 'image', data, mimeType }
//     `shown`, when there is one: pictures that go with what is said, as such parts
//   { answered: raw }
function buildAsk({ key, model, instructions, tools, turns, signal }) {
  return {
    key,
    model: model.id,
    effort: model.effort,
    maxTokens: model.maxTokens,
    instructions,
    tools: tools.map((t) => ({ name: t.name, description: t.description, input: t.inputSchema })),
    turns,
    signal,
  };
}

// A tool's result as it is sent: empty words are refused by some companies.
function resultOf(id, { content, isError }) {
  const parts = content.filter((p) => p.type !== 'text' || p.text.trim());
  return { id, parts: parts.length ? parts : [{ type: 'text', text: '(nothing)' }], error: Boolean(isError) };
}
const wordsResult = (id, text) => resultOf(id, { content: [{ type: 'text', text }], isError: true });

// ---- What comes back ----

function usedOf(used) {
  if (!isPlain(used)) return undefined;
  const fine = Object.keys(FREE).every((k) => Number.isFinite(used[k]) && used[k] >= 0);
  return fine ? { in: used.in, kept: used.kept, reused: used.reused, out: used.out } : undefined;
}

// What an adapter gave, checked. Anything else is trouble of the kind `other`.
function readBack(given) {
  if (!isPlain(given)) return { trouble: 'other', again: false };
  const used = usedOf(given.used);
  if (given.trouble !== undefined) {
    return {
      trouble: TROUBLES.includes(given.trouble) ? given.trouble : 'other',
      again: given.again === true,
      after: Number.isFinite(given.after) && given.after >= 0 ? given.after : undefined,
      status: given.status,
      used,
    };
  }
  const { calls, words, end, raw } = given;
  const fits = Array.isArray(calls) && typeof words === 'string' && ENDS.includes(end) && raw !== undefined &&
    calls.every((c) => isPlain(c) && typeof c.id === 'string' && typeof c.name === 'string' && (c.bad === true || isPlain(c.args))) &&
    !(end === 'tools' && !calls.length) && !(end === 'done' && calls.length);
  return fits ? { calls, words: words.trim(), end, raw, used } : { trouble: 'other', again: false, used };
}

function costOf(prices, used) {
  return (used.in * prices.in + used.kept * prices.keep + used.reused * prices.reuse + used.out * prices.out) / 1e6;
}

// ---- The one way an adapter reaches its company ----

// Never sent, so free: no such name, no route, or nobody listening.
const NEVER_SENT = ['ENOTFOUND', 'EAI_AGAIN', 'ECONNREFUSED', 'ENETUNREACH', 'EHOSTUNREACH', 'UND_ERR_CONNECT_TIMEOUT'];
// Nor when whoever answered couldn't show that they are the company.
const NOT_THEM = /^(CERT_|ERR_TLS_CERT_|UNABLE_TO_|DEPTH_ZERO_|SELF_SIGNED_)/;

// Gives { status, headers, json (null when it isn't) }, or trouble. A redirect
// isn't followed: the key would go with it. Each request has a connection of
// its own: one kept from before may be closed just as it is used again, and
// nobody would know whether the request was taken. An error's own words are never
// passed on: Node puts a badly pasted key in them.
async function reach(fetch, url, { method = 'GET', headers, body, signal }) {
  let r;
  let text;
  try {
    r = await fetch(url, { method, headers: Object.assign({ connection: 'close' }, headers), body: body === undefined ? undefined : JSON.stringify(body), signal, redirect: 'manual' });
    text = await r.text();
  } catch (e) {
    const code = e && e.cause && e.cause.code;
    const unsent = !r && NEVER_SENT.includes(code);
    return { trouble: 'unreachable', again: unsent, used: unsent || (!r && NOT_THEM.test(code)) ? FREE : undefined };
  }
  if (r.status < 200 || (r.status >= 300 && r.status < 400)) return { trouble: 'other', again: false, used: FREE, status: r.status };
  let json = null;
  try { json = JSON.parse(text); } catch (e) { /* said by whoever reads it */ }
  return { status: r.status, headers: r.headers, json };
}

// Seconds to wait, as the answer's headers say, or undefined.
function waitOf(headers) {
  const number = (name) => {
    const v = headers.get(name);
    return v !== null && v.trim() !== '' && Number.isFinite(Number(v)) ? Number(v) : undefined;
  };
  const ms = number('retry-after-ms');
  return ms === undefined ? number('retry-after') : ms / 1000;
}

module.exports = { TROUBLES, FREE, buildAsk, resultOf, wordsResult, readBack, costOf, reach, waitOf, isPlain };
