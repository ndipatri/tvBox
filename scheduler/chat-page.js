// The chat's page, at http://<box>/chat: setting it up, the PIN, and the
// conversation. What it asks the box for is in chat.js. Everything from the
// box, the AI or the person goes in as text, never as HTML.
'use strict';
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const STYLE = `
  :root { color-scheme: dark; --bg: #121212; --card: #1e1e1e; --text: #f2f2f2; --dim: #a0a0a0; --accent: #ff8a1f; }
  * { box-sizing: border-box; }
  [hidden] { display: none !important; }
  body { margin: 0; font: 18px/1.4 system-ui, -apple-system, sans-serif; background: var(--bg); color: var(--text); }
  main { max-width: 480px; margin: 0 auto; padding: 24px 16px 40px; }
  h1 { font-size: 26px; margin: 0 0 6px; }
  h2 { font-size: 19px; margin: 24px 0 6px; }
  .card h2:first-child { margin-top: 0; }
  .lead, .hint { color: var(--dim); }
  .lead { margin: 0 0 20px; }
  .hint { font-size: 14px; margin: 6px 0 0; }
  .card { background: var(--card); border-radius: 14px; padding: 16px; }
  a { color: var(--accent); }
  label { display: block; font-size: 15px; color: var(--dim); margin: 14px 0 6px; }
  input, select, textarea { font: inherit; color: var(--text); background: #2c2c2c; border: 1px solid #3a3a3a; border-radius: 10px; padding: 14px; width: 100%; }
  textarea { resize: none; display: block; }
  button { font: inherit; font-weight: 600; width: 100%; margin-top: 16px; padding: 14px; border-radius: 12px; border: none; background: var(--accent); color: #1a1a1a; cursor: pointer; }
  button:disabled { opacity: .45; cursor: default; }
  button.plain { background: #2c2c2c; color: var(--text); border: 1px solid #3a3a3a; }
  .two { display: flex; gap: 10px; }
  #said { min-height: 1.4em; margin-top: 14px; color: var(--accent); font-weight: 600; }
  #said.error { color: #ff6b6b; }
  #messages { display: flex; flex-direction: column; gap: 10px; margin: 16px 0; }
  .m { max-width: 88%; padding: 10px 14px; border-radius: 14px; background: var(--card); white-space: pre-wrap; overflow-wrap: anywhere; align-self: flex-start; }
  .m.you { align-self: flex-end; background: #4a3113; }
  .m.box { color: var(--dim); }
  canvas { display: block; max-width: 100%; max-height: 60vh; border-radius: 8px; margin-top: 8px; }
  #doing { color: var(--dim); min-height: 1.4em; margin: 0 0 10px; }
  #asking { border: 2px solid var(--accent); margin-bottom: 16px; overflow-wrap: anywhere; }
  #shown { display: flex; flex-wrap: wrap; align-items: flex-start; gap: 8px; }
  #shown canvas { max-height: 24vh; }
  #foot { display: flex; justify-content: space-between; gap: 12px; margin-top: 16px; font-size: 14px; color: var(--dim); }
  #foot button { width: auto; margin: 0; padding: 0; background: none; color: var(--dim); font-weight: 400; text-decoration: underline; }
`;

const BODY = `<main>
  <section id="setup" hidden>
    <h1 id="setuptitle">Set up the chat</h1>
    <p class="lead">Ask this TV box for things in your own words, such as "Play Christmas for an hour".</p>
    <div class="card">
      <h2>1. Pick the AI</h2>
      <label for="provider">Company</label>
      <select id="provider"></select>
      <label for="model">Model</label>
      <select id="model"></select>
      <p class="hint" id="modelabout"></p>
      <p class="hint">What you type, what the box answers, and pictures of the TV and of the photos on the box can be sent to this company. <a id="datapage" target="_blank" rel="noopener noreferrer">What it keeps</a></p>
      <p class="hint">The company charges your account there for use: from under a cent to about 15 cents a request, by model.</p>
      <h2>2. Get a key</h2>
      <p class="hint"><a id="keyspage" target="_blank" rel="noopener noreferrer"></a>. <span id="limithint"></span> The key should have a limit of its own there, so it can never cost more than that.</p>
      <label for="key">The key</label>
      <input id="key" type="password" autocomplete="off" autocapitalize="off" spellcheck="false">
      <p class="hint" id="keyhint" hidden>Leave this empty to keep the key the box has.</p>
      <p class="hint">The key is sent over your home Wi-Fi to the box once, without the encryption websites use. Do this at home, not on a Wi-Fi you share with strangers.</p>
      <h2>3. Choose a PIN and a limit</h2>
      <div id="wasrow" hidden>
        <label for="was">The PIN now</label>
        <input id="was" type="password" inputmode="numeric" autocomplete="off" maxlength="12">
      </div>
      <label for="pin" id="pinlabel">PIN, 6 to 12 digits</label>
      <input id="pin" type="password" inputmode="numeric" autocomplete="off" maxlength="12">
      <p class="hint">Any other phone needs it to use the chat.</p>
      <label for="limit">The most to spend a day, in dollars</label>
      <input id="limit" type="number" inputmode="decimal" min="0.5" max="50" step="0.5" value="2">
      <button id="save">Set up the chat</button>
      <button id="cancel" class="plain" hidden>Back to the chat</button>
      <button id="off" class="plain" hidden>Take the chat off this box</button>
    </div>
  </section>
  <section id="enter" hidden>
    <h1>Ask the box</h1>
    <p class="lead">Type the chat's PIN. If you opened this from your Home Screen, it asks once more.</p>
    <div class="card">
      <label for="given">PIN</label>
      <input id="given" type="password" inputmode="numeric" autocomplete="off" maxlength="12">
      <button id="open">Open the chat</button>
    </div>
  </section>
  <section id="talk" hidden>
    <h1>Ask the box</h1>
    <div id="messages" role="log" aria-live="polite"></div>
    <p id="doing" role="status"></p>
    <div id="asking" class="card" hidden>
      <div id="question"></div>
      <div id="shown"></div>
      <div class="two"><button id="yes">Yes</button><button id="no" class="plain">No</button></div>
    </div>
    <textarea id="text" rows="2" maxlength="2000" aria-label="What would you like?" placeholder="What would you like?"></textarea>
    <div class="two"><button id="ask">Ask</button><button id="again" class="plain">Start again</button></div>
    <div id="foot"><span id="spent"></span><button id="change">Settings</button></div>
  </section>
  <div id="said" role="status" aria-live="polite"></div>
</main>`;

const SCRIPT = `
  const PASS = 'tvbox-chat-pass';
  const $ = (id) => document.getElementById(id);
  let pass = null;
  try { pass = localStorage.getItem(PASS); } catch (e) { /* asked for each time */ }
  let providers = [];
  let begun = false;     // the box has said how things stand
  let now = null;        // the conversation, as the box last gave it
  let talk = null;       // which conversation is on the page
  let drawn = 0;         // how many of its messages are on the page
  let timer = null;
  let reads = 0;         // which read is the latest
  let asked = null;      // the id of the question on the page
  let unread = false;    // it has only just come: a second tap on the one before mustn't answer it
  const tapped = new Set(); // the buttons whose work isn't done

  function say(text, error) { $('said').textContent = text; $('said').className = error ? 'error' : ''; }
  function keep(value) {
    pass = value;
    try { if (value) localStorage.setItem(PASS, value); else localStorage.removeItem(PASS); } catch (e) { /* this visit only */ }
  }
  function show(id) {
    for (const s of ['setup', 'enter', 'talk']) $(s).hidden = s !== id;
    if (id !== 'talk') clearTimeout(timer);
  }

  // The answer, or an error with the box's words and its status.
  async function box(path, body) {
    const headers = { 'Content-Type': 'application/json' };
    if (pass) headers['X-Chat-Pass'] = pass;
    let r;
    try { r = await fetch('/api/chat' + path, body === undefined ? { headers } : { method: 'POST', headers, body: JSON.stringify(body) }); }
    catch (e) { throw new Error('Can\\'t reach the box. Is this phone on the home Wi-Fi?'); }
    const value = await r.json();
    if (!r.ok) throw Object.assign(new Error(value.error), { status: r.status });
    return value;
  }
  // Runs one tap's work with its button off, and says what went wrong.
  function tap(id, work) {
    $(id).onclick = async () => {
      if (tapped.has(id)) return;
      tapped.add(id);
      buttons(id);
      say('');
      try { await work(); } catch (e) { say(e.message, true); }
      tapped.delete(id);
      buttons(id);
    };
  }
  // Which buttons can be tapped now.
  function buttons(id) {
    if (id) $(id).disabled = tapped.has(id);
    $('ask').disabled = tapped.has('ask') || Boolean(now && (now.doing || now.full));
    for (const b of ['yes', 'no']) $(b).disabled = unread || tapped.has('yes') || tapped.has('no');
  }

  // ---- Setting up ----

  const companyNow = () => providers.find((p) => p.id === $('provider').value) || providers[0];
  function options(select, items, chosen) {
    select.replaceChildren(...items.map(({ id, label }) => {
      const o = document.createElement('option');
      o.value = id;
      o.textContent = label;
      return o;
    }));
    select.value = items.some((i) => i.id === chosen) ? chosen : items[0].id;
  }
  function about() { $('modelabout').textContent = companyNow().models.find((m) => m.id === $('model').value).about; }
  function company(model) {
    const p = companyNow();
    options($('model'), p.models.map((m) => ({ id: m.id, label: m.name })), model);
    about();
    $('keyspage').textContent = 'Open ' + p.name + "'s page for keys";
    $('keyspage').href = p.keysPage;
    $('datapage').href = p.dataPage;
    $('limithint').textContent = p.limitHint;
    $('keyhint').hidden = !now || now.provider !== p.id;
  }
  function setup() {
    options($('provider'), providers.map((p) => ({ id: p.id, label: p.name })), now && now.provider);
    company(now && now.model);
    for (const id of ['key', 'pin', 'was']) $(id).value = '';
    $('limit').value = now ? now.limit : 2;
    $('setuptitle').textContent = now ? 'Settings' : 'Set up the chat';
    $('save').textContent = now ? 'Save' : 'Set up the chat';
    $('pinlabel').textContent = now ? 'A new PIN, 6 to 12 digits, or empty to keep it' : 'PIN, 6 to 12 digits';
    for (const id of ['wasrow', 'cancel', 'off']) $(id).hidden = !now;
    show('setup');
  }
  $('provider').onchange = () => company();
  $('model').onchange = about;
  tap('save', async () => {
    const given = { provider: $('provider').value, model: $('model').value, limit: Number($('limit').value) };
    if ($('key').value.trim()) given.key = $('key').value;
    if ($('pin').value || !now) given.pin = $('pin').value;
    if (now) given.was = $('was').value;
    say('Checking…');
    const r = await box('/setup', given);
    for (const id of ['key', 'pin', 'was']) $(id).value = '';
    if (r.pass) keep(r.pass);
    await start();
    say(r.message);
  });
  tap('cancel', start);
  tap('off', async () => {
    const r = await box('/off', { pin: $('was').value });
    keep(null);
    await start();
    say(r.message);
  });

  // ---- The PIN ----

  tap('open', async () => {
    const r = await box('/pin', { pin: $('given').value });
    $('given').value = '';
    keep(r.pass);
    await start();
  });
  $('given').onkeydown = (e) => { if (e.key === 'Enter') $('open').onclick(); };

  // ---- The conversation ----

  const down = () => $('text').scrollIntoView({ block: 'nearest' });
  // A picture, fetched with the pass and turned upright.
  async function picture({ id, turned }, into) {
    const canvas = document.createElement('canvas');
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', 'A picture from the box');
    into.append(canvas);
    try {
      const r = await fetch('/api/chat/picture/' + id, { headers: { 'X-Chat-Pass': pass } });
      if (!r.ok) throw new Error('gone');
      const image = await createImageBitmap(await r.blob());
      const side = turned % 180 !== 0;
      canvas.width = side ? image.height : image.width;
      canvas.height = side ? image.width : image.height;
      const pen = canvas.getContext('2d');
      pen.translate(canvas.width / 2, canvas.height / 2);
      pen.rotate(-turned * Math.PI / 180);
      pen.drawImage(image, -image.width / 2, -image.height / 2);
      down(); // it is taller now
    } catch (e) { canvas.remove(); }
  }
  function draw(m) {
    const at = document.createElement('div');
    at.className = 'm ' + m.who;
    at.textContent = m.text;
    for (const p of m.pictures || []) picture(p, at);
    $('messages').append(at);
  }
  function drawTalk() {
    if (now.id !== talk) { $('messages').replaceChildren(); drawn = 0; talk = now.id; }
    const more = now.messages.slice(drawn);
    more.forEach(draw);
    drawn = now.messages.length;
    const { asking } = now;
    $('asking').hidden = !asking;
    if ((asking && asking.id) !== asked) {
      asked = asking && asking.id;
      $('question').textContent = asking ? asking.words : '';
      $('shown').replaceChildren();
      unread = Boolean(asking);
      if (asking) setTimeout(() => { if (asked === asking.id) { unread = false; buttons(); } }, 1200);
      for (const p of (asking && asking.pictures) || []) picture(p, $('shown'));
    }
    $('doing').textContent = now.doing || '';
    buttons();
    $('spent').textContent = now.today === null ? '' : 'About $' + now.today.toFixed(2) + ' of $' + now.limit.toFixed(2) + ' today · key …' + now.key;
    if (more.length || asking) down();
  }
  async function read() {
    clearTimeout(timer);
    const mine = ++reads;
    let got;
    try { got = await box('/talk'); } catch (e) {
      if (mine !== reads) return;
      if (e.status === 403) return void start().catch((x) => say(x.message, true));
      say(e.message, true);
      timer = setTimeout(read, 5000);
      return;
    }
    if (mine !== reads) return;
    now = got;
    drawTalk();
    if (now.doing) timer = setTimeout(read, 1000);
  }
  tap('ask', async () => {
    await box('/ask', { text: $('text').value });
    $('text').value = '';
    await read();
  });
  $('text').onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); if (!$('ask').disabled) $('ask').onclick(); } };
  async function answer(yes) {
    // The one on the page, so a tap is never for another.
    try { await box('/answer', { id: asked, yes }); } finally { await read(); }
  }
  tap('yes', () => answer(true));
  tap('no', () => answer(false));
  tap('again', async () => { await box('/again', {}); await read(); });
  $('change').onclick = () => { say(''); setup(); };

  async function start() {
    const { ready, allowed, providers: given } = await box('');
    providers = given;
    begun = true;
    if (!allowed) { now = null; talk = null; drawn = 0; asked = null; $('messages').replaceChildren(); }
    if (!ready) { keep(null); return setup(); }
    if (!allowed) { keep(null); return show('enter'); }
    show('talk');
    return read();
  }
  function begin() { return start().catch((e) => say(e.message, true)); }
  // A phone that was locked finds what it missed. One that couldn't reach the
  // box tries again: as an app, the page has no button to load it again.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    if (!begun) { say(''); begin(); } else if (!$('talk').hidden) read();
  });
  begin();
`;

// What a phone needs to keep the chat as an app: its name, which says which
// box it asks, its icons, and that it opens without the browser's own bars.
const nameOf = (hostname) => 'Ask ' + hostname;
const ICONS = [180, 192, 512];
function manifest(hostname) {
  const icon = (n, purpose) => ({ src: '/chat-' + n + '.png', sizes: n + 'x' + n, type: 'image/png', purpose });
  return {
    id: '/chat', start_url: '/chat', scope: '/chat', display: 'standalone',
    name: nameOf(hostname), short_name: nameOf(hostname),
    description: 'Ask this TV box for things in your own words.',
    background_color: '#121212', theme_color: '#121212',
    icons: [icon(192, 'any'), icon(512, 'any'), icon(512, 'maskable')],
  };
}

// The page and what goes with it, or null when `at` is none of them.
function chatFile(at, hostname) {
  if (at === '/chat') return chatPage(hostname);
  const headers = { 'X-Content-Type-Options': 'nosniff' };
  if (at === '/chat.webmanifest') return { status: 200, type: 'application/manifest+json', headers, body: JSON.stringify(manifest(hostname)) };
  const n = ICONS.find((size) => at === '/chat-' + size + '.png');
  if (!n) return null;
  try {
    return { status: 200, type: 'image/png', headers, body: fs.readFileSync(path.join(__dirname, 'icons', 'chat-' + n + '.png')) };
  } catch (e) { return null; }
}

const escaped = (text) => text.replace(/[&<>"]/g, (c) => '&#' + c.charCodeAt(0) + ';');

// The page, as the website gives it. Its script and style are the only ones
// that run (a new nonce each time), and no page can show it in a frame.
function chatPage(hostname) {
  const name = escaped(nameOf(hostname));
  const nonce = crypto.randomBytes(16).toString('base64');
  return {
    status: 200,
    type: 'text/html',
    headers: {
      'X-Frame-Options': 'DENY',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'same-origin',
      'Content-Security-Policy': [
        "default-src 'none'", "script-src 'nonce-" + nonce + "'", "style-src 'nonce-" + nonce + "'", "connect-src 'self'",
        "img-src 'self' blob:", "manifest-src 'self'", "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'",
      ].join('; '),
    },
    body: `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="${name}">
<meta name="apple-mobile-web-app-status-bar-style" content="black">
<meta name="theme-color" content="#121212">
<link rel="manifest" href="/chat.webmanifest">
<link rel="icon" href="/chat-192.png">
<link rel="apple-touch-icon" href="/chat-180.png">
<title>${name}</title>
<style nonce="${nonce}">${STYLE}</style>
</head>
<body>
${BODY}
<script nonce="${nonce}">${SCRIPT}</script>
</body>
</html>
`,
  };
}

module.exports = { chatFile };
