// The chat's adapter for Anthropic (Claude): the Port's words (chat-port.js)
// into the Messages API's and back. Checked against
// https://platform.claude.com/docs on December 26, 2026.
'use strict';
const { FREE, reach, waitOf, isPlain } = require('./chat-port.js');

const AT = 'https://api.anthropic.com/v1';
const VERSION = '2026-10-21';

// Prices: https://platform.claude.com/docs/en/about-claude/pricing
// The page starts on the first. Each has room to write a long form.
const MODELS = [
  { id: 'claude-opus-5-6', name: 'Claude Opus 5.6', about: 'The most capable, and the best with forms and pages. About 50 times the price of Haiku.', effort: 'medium', maxTokens: 8000, prices: { in: 4, keep: 5, reuse: 0.2, out: 20 } },
  { id: 'claude-haiku-5-5', name: 'Claude Haiku 5.5', about: 'The cheapest and quickest of these.', effort: 'medium', maxTokens: 8000, prices: { in: 0.1, keep: 0.125, reuse: 0.01, out: 0.5 } },
  { id: 'claude-sonnet-5-6', name: 'Claude Sonnet 5.6', about: 'About 20 times the price of Haiku.', effort: 'medium', maxTokens: 8000, prices: { in: 2, keep: 2.5, reuse: 0.1, out: 10 } },
];

const headersFor = (key) => ({ 'x-api-key': key, 'anthropic-version': VERSION, 'content-type': 'application/json' });

// ---- Into Anthropic's words ----

const partOf = (p) => (p.type === 'image'
  ? { type: 'image', source: { type: 'base64', media_type: p.mimeType, data: p.data } }
  : { type: 'text', text: p.text });

function messageOf(turn) {
  if (turn.answered) {
    // As it came, thinking included, but for arguments that weren't an object.
    return { role: 'assistant', content: turn.answered.map((b) => (b.type === 'tool_use' && !isPlain(b.input) ? Object.assign({}, b, { input: {} }) : b)) };
  }
  // Results come first, or the message is refused.
  const content = turn.results.map((r) => ({ type: 'tool_result', tool_use_id: r.id, content: r.parts.map(partOf), is_error: r.error }));
  content.push(...(turn.shown || []).map(partOf));
  if (turn.said) content.push({ type: 'text', text: turn.said });
  return { role: 'user', content };
}

// ---- And back ----

const ENDS = {
  end_turn: 'done', stop_sequence: 'done', tool_use: 'tools', max_tokens: 'cut', model_context_window_exceeded: 'cut', refusal: 'declined',
};

function troubleOf({ status, headers, json }) {
  const error = (json && json.error) || {};
  const says = String(error.message || '');
  const code = (error.details && error.details.error_code) || '';
  const trouble = (kind, again = false) => ({
    trouble: kind, again: again && headers.get('x-should-retry') !== 'false', after: waitOf(headers), used: FREE, status,
  });
  if (status === 401 || status === 403) return trouble('key');
  if (status === 402 || code === 'enforced_spend_limit_reached') return trouble('credit');
  if (status === 400 && /usage limits|credit balance/i.test(says)) return trouble('credit');
  if (status === 400 || status === 413) return trouble('conversation');
  if (status === 429) return trouble('slow', true);
  if (status === 529) return trouble('busy', true);
  return status >= 500 ? trouble('other', true) : trouble('request');
}

// Tokens reused and kept are counted apart from input_tokens.
function usedOf(usage) {
  if (!isPlain(usage)) return undefined;
  return { in: usage.input_tokens, kept: usage.cache_creation_input_tokens || 0, reused: usage.cache_read_input_tokens || 0, out: usage.output_tokens };
}

function answerOf(json) {
  const used = isPlain(json) ? usedOf(json.usage) : undefined;
  if (!isPlain(json) || !Array.isArray(json.content) || !ENDS[json.stop_reason]) return { trouble: 'other', again: false, used };
  return {
    calls: json.content.filter((b) => b.type === 'tool_use').map((b) => ({ id: b.id, name: b.name, args: b.input, bad: !isPlain(b.input) })),
    words: json.content.filter((b) => b.type === 'text').map((b) => b.text).join('\n\n'),
    end: ENDS[json.stop_reason],
    raw: json.content,
    used,
  };
}

function createAnthropic({ fetch }) {
  return {
    id: 'anthropic',
    name: 'Anthropic',
    keysPage: 'https://platform.claude.com/keys/api-keys',
    limitHint: 'There, make a workspace called tvBox with a monthly spend limit, and a key in it.',
    dataPage: 'https://platform.claude.com/docs/en/manage-claude/api-and-data-retention',
    models: MODELS,

    async check({ key, model, signal }) {
      const r = await reach(fetch, AT + '/models/' + model, { headers: headersFor(key), signal });
      if (r.trouble || r.status === 200) return r.trouble ? r : { ok: true };
      return troubleOf(r);
    },

    async ask({ key, model, effort, maxTokens, instructions, tools, turns, signal }) {
      const r = await reach(fetch, AT + '/messages', {
        method: 'POST',
        headers: headersFor(key),
        signal,
        body: {
          model,
          max_tokens: maxTokens,
          output_config: { effort },
          cache_control: { type: 'ephemeral' }, // so the start costs less when sent again
          system: instructions,
          tools: tools.map((t) => ({ name: t.name, description: t.description, input_schema: t.input })),
          messages: turns.map(messageOf),
        },
      });
      if (r.trouble) return r;
      return r.status === 200 ? answerOf(r.json) : troubleOf(r);
    },
  };
}

module.exports = { createAnthropic };
