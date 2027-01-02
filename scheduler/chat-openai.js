// The chat's adapter for OpenAI (GPT): the Port's words (chat-port.js) into
// the Responses API's and back. Checked against
// https://developers.openai.com/api/docs on December 26, 2026.
'use strict';
const { FREE, reach, waitOf, isPlain } = require('./chat-port.js');

const AT = 'https://api.openai.com/v1';

// Prices: https://developers.openai.com/api/docs/pricing. Thinking counts
// toward maxTokens, so there is more room than an answer needs.
const MODELS = [
  { id: 'gpt-6.1-terra', name: 'GPT-6.1 Terra', about: 'The more capable of these.', effort: 'medium', maxTokens: 8000, prices: { in: 1, keep: 1.25, reuse: 0.05, out: 5 } },
  { id: 'gpt-6-luna', name: 'GPT-6 Luna', about: 'The cheapest of these.', effort: 'medium', maxTokens: 8000, prices: { in: 0.1, keep: 0.125, reuse: 0.01, out: 0.5 } },
];

const headersFor = (key) => ({ authorization: 'Bearer ' + key, 'content-type': 'application/json' });

// A call's arguments are text here: the object in it, or null.
function readArgs(text) {
  try { const v = JSON.parse(text); return isPlain(v) ? v : null; } catch (e) { return null; }
}

// ---- Into OpenAI's words ----

const partOf = (p) => (p.type === 'image'
  ? { type: 'input_image', image_url: 'data:' + p.mimeType + ';base64,' + p.data, detail: 'auto' }
  : { type: 'input_text', text: p.text });

function resultOf({ id, parts, error }) {
  const output = parts.map(partOf);
  // There is no mark for an error, so it is said.
  if (error) output.unshift({ type: 'input_text', text: 'Error:' });
  return { type: 'function_call_output', call_id: id, output };
}

function itemsOf(turn) {
  if (turn.answered) {
    // As it came, thinking included, but for arguments that weren't an object.
    return turn.answered.map((item) => (item.type === 'function_call' && !readArgs(item.arguments) ? Object.assign({}, item, { arguments: '{}' }) : item));
  }
  const content = turn.shown ? [...turn.shown, { type: 'text', text: turn.said }].map(partOf) : turn.said;
  return [...turn.results.map(resultOf), ...(turn.said ? [{ role: 'user', content }] : [])];
}

// ---- And back ----

const NO_CREDIT = /^(credit_balance_exhausted|insufficient_quota|billing_not_active|.*_(spend|usage)_limit_exceeded)$/;

function troubleOf({ status, headers, json }) {
  const error = (json && json.error) || {};
  const trouble = (kind, again = false) => ({
    trouble: kind, again: again && headers.get('x-should-retry') !== 'false', after: waitOf(headers), used: FREE, status,
  });
  if (status === 401 || status === 403) return trouble('key');
  if (status === 429) return NO_CREDIT.test(error.code) || NO_CREDIT.test(error.type) ? trouble('credit') : trouble('slow', true);
  if (status === 400 || status === 413) return trouble('conversation');
  if (status === 503) return trouble('busy', true);
  return status >= 500 ? trouble('other', true) : trouble('request');
}

// Tokens reused and kept are inside input_tokens: taken off, so none counts twice.
function usedOf(usage) {
  if (!isPlain(usage)) return undefined;
  const { cached_tokens: reused = 0, cache_write_tokens: kept = 0 } = usage.input_tokens_details || {};
  return { in: usage.input_tokens - reused - kept, kept, reused, out: usage.output_tokens };
}

function endOf(json, calls, content) {
  if (json.status === 'incomplete') {
    return { max_output_tokens: 'cut', content_filter: 'declined' }[json.incomplete_details && json.incomplete_details.reason] || null;
  }
  if (json.status !== 'completed') return null;
  if (content.some((c) => c.type === 'refusal')) return 'declined';
  return calls.length ? 'tools' : 'done';
}

function answerOf(json) {
  const used = isPlain(json) ? usedOf(json.usage) : undefined;
  if (!isPlain(json) || !Array.isArray(json.output)) return { trouble: 'other', again: false, used };
  const calls = json.output.filter((i) => i.type === 'function_call').map((i) => {
    const args = readArgs(i.arguments);
    return { id: i.call_id, name: i.name, args, bad: args === null };
  });
  const messages = json.output.filter((i) => i.type === 'message' && Array.isArray(i.content));
  const end = endOf(json, calls, messages.flatMap((m) => m.content));
  if (!end) return { trouble: 'other', again: false, used };
  // What it says on the way (its commentary) only when there is nothing else.
  const last = messages.filter((m) => m.phase !== 'commentary');
  const words = (last.length ? last : messages).flatMap((m) => m.content).filter((c) => c.type === 'output_text').map((c) => c.text).join('\n\n');
  return { calls, words, end, raw: json.output, used };
}

function createOpenAI({ fetch }) {
  return {
    id: 'openai',
    name: 'OpenAI',
    keysPage: 'https://platform.openai.com/settings/organization/api-keys',
    limitHint: 'There, make a key called tvBox with a monthly spend limit of its own.',
    dataPage: 'https://developers.openai.com/api/docs/guides/your-data',
    models: MODELS,

    async check({ key, model, signal }) {
      const r = await reach(fetch, AT + '/models/' + model, { headers: headersFor(key), signal });
      if (r.trouble || r.status === 200) return r.trouble ? r : { ok: true };
      return troubleOf(r);
    },

    async ask({ key, model, effort, maxTokens, instructions, tools, turns, signal }) {
      const r = await reach(fetch, AT + '/responses', {
        method: 'POST',
        headers: headersFor(key),
        signal,
        body: {
          model,
          store: false, // nothing of the conversation is kept there for later
          include: ['reasoning.encrypted_content'], // so its thinking can be sent back
          max_output_tokens: maxTokens,
          reasoning: { effort },
          instructions,
          // Not strict: the box's tools have arguments that may be left out.
          tools: tools.map((t) => ({ type: 'function', name: t.name, description: t.description, parameters: t.input, strict: false })),
          input: turns.flatMap(itemsOf),
        },
      });
      if (r.trouble) return r;
      return r.status === 200 ? answerOf(r.json) : troubleOf(r);
    },
  };
}

module.exports = { createOpenAI };
