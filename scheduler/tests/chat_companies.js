// Stand-ins for the AI companies the chat can use, for chat.test.js and for
// trying the chat's page by hand. Not a test itself. Each takes a request as
// its company does, refuses what its company would (a tool's result with no
// call, a call with no result, thinking that was changed or left out), and
// answers in its company's own words. A new adapter needs one here.
'use strict';

// What an answer is, in no company's words, for every stand-in:
//   { words, calls: [[name, args]...], used: { in, kept, reused, out } or null, end: 'cut' | 'declined' }
//   { trouble: key | credit | slow | busy | broken | gone | conversation, after } or { redirect: address }
//   A call's args as text are sent as they are, to be unreadable.
const USED = { in: 1000, kept: 0, reused: 0, out: 100 };
let made = 0;
const newId = (start) => start + (made += 1);
const answer = (status, value, headers = {}) => new Response(value === null ? null : JSON.stringify(value), { status, headers });
const refuse = (why) => { throw Object.assign(new Error(why), { refused: true }); };

const anthropic = {
  host: 'https://api.anthropic.com',
  key: (headers) => headers['x-api-key'],
  give(step) {
    const u = step.used === undefined ? USED : step.used;
    const calls = step.calls || [];
    const content = [
      { type: 'thinking', thinking: '', signature: newId('signed-') },
      ...(step.words ? [{ type: 'text', text: step.words }] : []),
      ...calls.map(([name, input]) => ({ type: 'tool_use', id: newId('toolu_'), name, input })),
    ];
    return {
      type: 'message', role: 'assistant', content: step.words || calls.length ? content : [],
      stop_reason: { cut: 'max_tokens', declined: 'refusal' }[step.end] || (calls.length ? 'tool_use' : 'end_turn'),
      ...(u ? { usage: { input_tokens: u.in, cache_creation_input_tokens: u.kept, cache_read_input_tokens: u.reused, output_tokens: u.out } } : {}),
    };
  },
  gaveBack: (body) => body.content,
  trouble: (kind, headers) => {
    const [status, type, more] = {
      key: [401, 'authentication_error'], credit: [402, 'billing_error'], slow: [429, 'rate_limit_error'], busy: [529, 'overloaded_error'],
      broken: [500, 'api_error'], gone: [404, 'not_found_error'], conversation: [400, 'invalid_request_error'],
      'own limit': [400, 'invalid_request_error', { message: 'You have reached your specified API usage limits.' }],
    }[kind];
    return answer(status, { type: 'error', error: Object.assign({ type, message: 'No.' }, more) }, headers);
  },
  // What was sent, in no company's words. Throws what the company would refuse.
  read({ url, headers, body }) {
    if (url !== this.host + '/v1/messages') refuse('no such address: ' + url);
    if (headers['anthropic-version'] !== '2026-10-21' || headers['content-type'] !== 'application/json') refuse('headers');
    for (const k of ['temperature', 'thinking', 'tool_choice']) if (k in body) refuse('has ' + k);
    if (!body.model || !(body.max_tokens > 0) || !body.output_config.effort || body.cache_control.type !== 'ephemeral') refuse('fields');
    const turns = [];
    let open = [];
    body.messages.forEach((m, i) => {
      if (m.role !== (i % 2 ? 'assistant' : 'user') || !m.content.length) refuse('message ' + i);
      if (m.role === 'assistant') {
        for (const b of m.content) if (b.type === 'tool_use' && (!b.input || typeof b.input !== 'object')) refuse('a call\'s input is an object');
        open = m.content.filter((b) => b.type === 'tool_use').map((b) => b.id);
        turns.push({ answered: m.content });
        return;
      }
      const results = m.content.filter((b) => b.type === 'tool_result');
      if (results.some((b, at) => m.content[at] !== b)) refuse('results come first');
      const shown = m.content.filter((b) => b.type === 'image');
      if (shown.some((b, at) => m.content[results.length + at] !== b)) refuse('pictures come before the words');
      if (JSON.stringify(results.map((r) => r.tool_use_id).sort()) !== JSON.stringify([...open].sort())) refuse('each call has a result, and each result a call');
      open = [];
      const part = (p) => (p.type === 'image' ? { picture: Buffer.from(p.source.data, 'base64').toString(), type: p.source.media_type } : p.text || refuse('empty words'));
      turns.push({ results: results.map((r) => ({ parts: r.content.map(part), error: r.is_error === true })), said: m.content.filter((b) => b.type === 'text').map((b) => b.text || refuse('empty words')).join('') || null, ...(shown.length ? { shown: shown.map(part) } : {}) });
    });
    if (open.length) refuse('a call with no result');
    return { instructions: body.system, model: body.model, tools: body.tools.map((t) => ({ name: t.name, description: t.description, input: t.input_schema })), turns };
  },
};

const openai = {
  host: 'https://api.openai.com',
  key: (headers) => (headers.authorization || '').replace(/^Bearer /, ''),
  give(step) {
    const u = step.used === undefined ? USED : step.used;
    const said = step.end === 'declined' ? [{ type: 'refusal', refusal: 'I can\'t.' }] : step.words ? [{ type: 'output_text', text: step.words, annotations: [] }] : [];
    const output = [
      { type: 'reasoning', id: newId('rs_'), summary: [], encrypted_content: newId('sealed-') },
      ...(said.length ? [{ type: 'message', id: newId('msg_'), role: 'assistant', status: 'completed', phase: 'final_answer', content: said }] : []),
      ...(step.calls || []).map(([name, args]) => ({
        type: 'function_call', id: newId('fc_'), call_id: newId('call_'), name, status: 'completed', arguments: typeof args === 'string' ? args : JSON.stringify(args),
      })),
    ];
    return {
      object: 'response', status: step.end === 'cut' ? 'incomplete' : 'completed',
      incomplete_details: step.end === 'cut' ? { reason: 'max_output_tokens' } : null, error: null, output,
      ...(u ? { usage: { input_tokens: u.in + u.kept + u.reused, input_tokens_details: { cached_tokens: u.reused, cache_write_tokens: u.kept }, output_tokens: u.out } } : {}),
    };
  },
  gaveBack: (body) => body.output,
  trouble: (kind, headers) => {
    const [status, code] = {
      key: [401, 'invalid_api_key'], credit: [429, 'credit_balance_exhausted'], slow: [429, 'rate_limit_exceeded'], busy: [503, 'server_is_overloaded'],
      broken: [500, 'server_error'], gone: [404, 'model_not_found'], conversation: [400, 'context_length_exceeded'],
      'own limit': [429, 'project_spend_limit_exceeded'],
    }[kind];
    return answer(status, { error: { message: 'No.', type: 'error', code, param: null } }, headers);
  },
  read({ url, headers, body }) {
    if (url !== this.host + '/v1/responses') refuse('no such address: ' + url);
    if (headers['content-type'] !== 'application/json') refuse('headers');
    if (body.store !== false || !body.include.includes('reasoning.encrypted_content') || !body.model || !(body.max_output_tokens > 0) || !body.reasoning.effort) refuse('fields');
    const turns = [];
    const partIn = (p) => {
      if (p.type === 'input_text') return p.text || refuse('empty words');
      const [, type, data] = /^data:([^;]+);base64,(.*)$/.exec(p.type === 'input_image' ? p.image_url : refuse('a part: ' + p.type));
      return { picture: Buffer.from(data, 'base64').toString(), type };
    };
    let open = [];
    let now = null; // the turn being read
    for (const item of body.input) {
      const ours = item.type === 'function_call_output' || item.role === 'user';
      if (!now || ours !== Boolean(now.results)) turns.push(now = ours ? { results: [], said: null } : { answered: [] });
      if (!ours) {
        if (item.type === 'reasoning' && !item.encrypted_content) refuse('reasoning with nothing in it');
        if (item.type === 'function_call') { JSON.parse(item.arguments); open.push(item.call_id); }
        now.answered.push(item);
      } else if (item.role === 'user') {
        if (open.length) refuse('a call with no result');
        if (!Array.isArray(item.content)) { now.said = item.content || refuse('empty words'); continue; }
        const given = item.content.map(partIn);
        const words = given.pop();
        if (typeof words !== 'string' || !given.length || given.some((p) => typeof p === 'string')) refuse('pictures come before the words');
        Object.assign(now, { said: words, shown: given });
      } else {
        if (!open.includes(item.call_id)) refuse('a result with no call');
        open = open.filter((id) => id !== item.call_id);
        const parts = item.output.map(partIn);
        const error = parts[0] === 'Error:';
        now.results.push({ parts: error ? parts.slice(1) : parts, error });
      }
    }
    if (open.length) refuse('a call with no result');
    for (const t of body.tools) if (t.type !== 'function' || t.strict !== false) refuse('a tool');
    return { instructions: body.instructions, model: body.model, tools: body.tools.map((t) => ({ name: t.name, description: t.description, input: t.parameters })), turns };
  },
};

const COMPANIES = { anthropic, openai };

// A stand-in for fetch, in front of every company.
//   next(what was sent, as read() gives it) -> an answer as above, a promise of
//     one, 'offline' (not reached) or 'never' (no answer comes)
//   checks: the kind of trouble a key gets when it is checked, or null, or a
//   function of the key and the model that gives it, or a promise of it
// { fetch, sent: [{ url, options, headers, body, read }], checked: [the same], refused: [why] }
function standIn(next, state = { check: null }) {
  const sent = [];
  const checked = [];
  const refused = [];
  const gave = new Map(); // each answer's own words, to see that they come back unchanged
  const offline = () => Object.assign(new TypeError('fetch failed'), { cause: { code: 'ENOTFOUND' } });
  async function fetch(url, options = {}) {
    // As Node's own: a header it can't send is an error with all of it in it.
    for (const v of Object.values(options.headers || {})) if (/[^\t\x20-\x7e]/.test(v)) throw new TypeError('invalid header value: ' + v);
    const company = Object.values(COMPANIES).find((c) => url.startsWith(c.host + '/'));
    const one = { url, options, headers: options.headers, company, key: company && company.key(options.headers) };
    if (!company) { sent.push(one); return answer(200, {}); }
    if (options.method !== 'POST') {
      checked.push(one);
      const model = url.split('/').pop();
      const kind = typeof state.check === 'function' ? await state.check(one.key, model) : state.check;
      if (kind === 'offline') throw offline();
      return kind ? company.trouble(kind, {}) : answer(200, { id: model });
    }
    one.body = JSON.parse(options.body);
    sent.push(one);
    try {
      one.read = company.read(one);
      for (const [i, t] of one.read.turns.filter((x) => x.answered).entries()) {
        const text = JSON.stringify(t.answered);
        const same = [...gave.values()].some((g) => g === text);
        if (!same) refuse('answer ' + i + ' was changed');
      }
    } catch (e) {
      refused.push(e.message);
      return company.trouble('conversation', {});
    }
    const step = await next(one.read, one);
    if (step === 'offline') throw offline();
    if (step === 'never') return new Promise((resolve, reject) => { options.signal.addEventListener('abort', () => reject(new DOMException('stopped', 'AbortError'))); });
    if (step.redirect) return answer(307, null, { location: step.redirect });
    if (step.trouble) return company.trouble(step.trouble, step.after === undefined ? {} : { 'retry-after': String(step.after) });
    const body = company.give(step);
    // A call that can't be read may come back with an empty object in its place.
    const back = company.gaveBack(body).map((b) => (b.type === 'tool_use' && typeof b.input === 'string' ? Object.assign({}, b, { input: {} })
      : b.type === 'function_call' && !/^\s*\{[\s\S]*\}\s*$/.test(b.arguments) ? Object.assign({}, b, { arguments: '{}' }) : b));
    gave.set(gave.size, JSON.stringify(back));
    return answer(200, body);
  }
  return { fetch, sent, checked, refused, state };
}

module.exports = { COMPANIES, standIn };
