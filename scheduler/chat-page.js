// The chat's page, at http://<box>/chat: setting it up, the PIN, the
// conversation with its lists, and its forms. What it asks the box for is in chat.js. Everything from the
// box, the AI or the person goes in as text, never as HTML.
'use strict';
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const FORM = fs.readFileSync(path.join(__dirname, 'form.js'), 'utf8'); // the box's own checks, in the page too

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
  .m.list { max-width: 100%; width: 100%; padding: 14px; scroll-margin-top: 12px; }
  .list p { margin: 0; }
  .list > .words { margin-bottom: 12px; }
  .list .column { gap: 8px; }
  .list .all { gap: 10px; }
  .list .inner { background: #262626; padding: 12px; }
  .list .hint { overflow-wrap: anywhere; }
  .list .name { font-weight: 600; }
  .list .spaced { justify-content: space-between; align-items: baseline; }
  .list .spaced > * { flex: 0 1 auto; }
  .list .spaced > .hint { flex: none; max-width: 50%; color: var(--accent); }
  .list .row { align-items: flex-start; }
  .list .small { flex: none; width: 60px; min-height: 24px; }
  .list .small canvas { max-height: 96px; margin: 0; }
  .list .buttons { flex-wrap: wrap; gap: 8px; }
  .list button { flex: 1 1 auto; width: auto; margin: 0; padding: 11px 14px; font-size: 16px; }
  .list button.danger { color: #ff6b6b; border-color: #7a3a3a; }
  #doing { color: var(--dim); min-height: 1.4em; margin: 0 0 10px; }
  #asking { border: 2px solid var(--accent); margin-bottom: 16px; overflow-wrap: anywhere; }
  #shown { display: flex; flex-wrap: wrap; align-items: flex-start; gap: 8px; }
  #shown canvas { max-height: 24vh; }
  #form { border: 2px solid var(--accent); margin-bottom: 16px; overflow-wrap: anywhere; scroll-margin-top: 12px; }
  #form p { margin: 0; }
  #form .hint { margin: 0; }
  .column { display: flex; flex-direction: column; gap: 14px; }
  .row { display: flex; gap: 12px; align-items: flex-end; }
  .row > * { flex: 1; min-width: 0; }
  .inner { border: 1px solid #3a3a3a; border-radius: 12px; padding: 14px; }
  #form hr { width: 100%; border: none; border-top: 1px solid #3a3a3a; margin: 0; }
  #form label { margin-top: 0; }
  #form canvas { max-height: 30vh; }
  .files { display: flex; flex-direction: column; gap: 12px; }
  .files:not(:empty) { margin-top: 12px; }
  .file { border: 1px solid #3a3a3a; border-radius: 12px; padding: 10px; display: flex; align-items: center; gap: 12px; }
  .thumb { flex: none; width: 56px; }
  .thumb canvas, #form .thumb canvas { max-height: 72px; margin: 0 auto; border-radius: 4px; }
  .about { flex: 1; min-width: 0; }
  .about .wrong:empty { display: none; }
  #parts .file button { width: auto; flex: none; padding: 10px 12px; font-size: 15px; }
  input.several { color: transparent; }
  .tick { display: flex; align-items: center; gap: 10px; min-height: 40px; margin: 0; color: var(--text); font-size: 18px; }
  .tick input { width: 24px; height: 24px; flex: none; margin: 0; }
  .tiles { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
  summary { display: flex; align-items: center; gap: 10px; min-height: 48px; cursor: pointer; list-style: none; }
  summary::-webkit-details-marker { display: none; }
  summary::before { content: '\\25B8'; color: var(--accent); width: 18px; font-size: 26px; line-height: 1; }
  details[open] > summary::before { content: '\\25BE'; }
  #form summary .hint { margin-left: auto; }
  #form .tile { position: relative; display: block; aspect-ratio: 1; margin: 0; border: 3px solid #3a3a3a; border-radius: 12px; overflow: hidden; }
  #form .tile.on { border-color: var(--accent); }
  .tile input { position: absolute; top: 6px; left: 6px; width: 26px; height: 26px; margin: 0; z-index: 1; }
  .shows { width: 100%; height: 100%; display: flex; align-items: center; justify-content: center; font-size: 13px; text-align: center; }
  #form .tile canvas { width: 100%; height: 100%; max-height: none; object-fit: cover; margin: 0; border-radius: 0; }
  .kind { position: absolute; right: 6px; bottom: 6px; padding: 2px 7px; border-radius: 6px; background: rgba(0, 0, 0, .7); color: #fff; font-size: 12px; }
  input[type=range] { padding: 0; }
  input[type=time] { -webkit-appearance: none; appearance: none; display: block; min-height: 56px; color-scheme: dark; }
  input[type=file] { font-size: 15px; padding: 10px; }
  .wrong { color: #ff6b6b; font-size: 15px; margin: 6px 0 0; }
  .bad { border-color: #ff6b6b; }
  #parts button { margin-top: 0; }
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
      <p class="hint">What you type, what the box answers, and pictures of the TV, of the photos on the box and of the pages it hosts can be sent to this company. <a id="datapage" target="_blank" rel="noopener noreferrer">What it keeps</a></p>
      <p class="hint">The box keeps what is said in the chat for 90 days, so its owner can look back at it. Pictures aren't kept.</p>
      <p class="hint">The company charges your account there for use: from under a cent to about 20 cents a request, by model.</p>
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
      <div id="answers" class="two"><button id="yes">Yes</button><button id="both" hidden></button><button id="no" class="plain">No</button></div>
    </div>
    <div id="form" class="card" hidden>
      <div id="parts"></div>
      <p class="wrong" id="formsaid" role="alert"></p>
      <button id="notnow" class="plain">Not now</button>
      <p class="hint">Don't put a password, a key or a PIN in here: what you fill in goes to the AI.</p>
    </div>
    <textarea id="text" rows="2" maxlength="2000" aria-label="What would you like?" placeholder="What would you like?"></textarea>
    <div class="two"><button id="ask">Ask</button><button id="again" class="plain">Start again</button></div>
    <div id="foot"><span id="spent"></span><button id="change">Settings</button></div>
    <p class="hint">The box's owner can read what is said here, for 90 days.</p>
  </section>
  <div id="said" role="status" aria-live="polite"></div>
</main>`;

const SCRIPT = `
  const PASS = 'tvbox-chat-pass';
  const HELD = 'tvbox-chat-form'; // what is in the open form: { id, values, files: { name: { called, shape } } }
  const { tvboxForm } = globalThis;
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
  let form = null;       // the form on the page: { id, components, fields, values, sending }
  let unread = false;    // it has only just come: a second tap on the one before mustn't answer it
  let listButtons = [];  // the buttons of the lists on the page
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
  const ANSWERS = ['yes', 'both', 'no'];
  // Which buttons can be tapped now.
  function buttons(id) {
    if (id) $(id).disabled = tapped.has(id);
    $('ask').disabled = tapped.has('ask') || Boolean(now && (now.doing || now.full));
    // Play needs no AI, so it works in a conversation that is full.
    for (const { button, plays } of listButtons) button.disabled = tapped.has('list') || Boolean(now && (now.form || now.doing || (now.full && !plays)));
    formButtons();
    for (const b of ANSWERS) $(b).disabled = unread || ANSWERS.some((a) => tapped.has(a));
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

  // A list is the last thing said, and is read from its top.
  const atList = () => Boolean(now && !now.asking && now.messages.length && now.messages[now.messages.length - 1].list);
  const down = () => $('text').scrollIntoView({ block: 'nearest' });
  // A picture, fetched with the pass and turned upright.
  async function picture({ at, id, turned }, into) {
    const canvas = document.createElement('canvas');
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', 'A picture from the box');
    into.append(canvas);
    try {
      const r = await fetch('/api/chat' + (at || '/picture/' + id), { headers: { 'X-Chat-Pass': pass } });
      if (!r.ok) throw new Error('gone');
      const image = await createImageBitmap(await r.blob());
      const side = turned % 180 !== 0;
      canvas.width = side ? image.height : image.width;
      canvas.height = side ? image.width : image.height;
      const pen = canvas.getContext('2d');
      pen.translate(canvas.width / 2, canvas.height / 2);
      pen.rotate(-turned * Math.PI / 180);
      pen.drawImage(image, -image.width / 2, -image.height / 2);
      if (!form && !atList()) down(); // it is taller now
    } catch (e) { canvas.remove(); }
  }
  function clearTalk() { $('messages').replaceChildren(); drawn = 0; listButtons = []; }
  function draw(m) {
    if (m.list) return drawList(m);
    const at = document.createElement('div');
    at.className = 'm ' + m.who;
    at.textContent = m.text;
    for (const p of m.pictures || []) picture(p, at);
    $('messages').append(at);
    return at;
  }
  function drawTalk() {
    if (now.id !== talk) { clearTalk(); talk = now.id; }
    const more = now.messages.slice(drawn);
    const newest = more.map(draw).pop();
    drawn = now.messages.length;
    const { asking } = now;
    $('asking').hidden = !asking;
    if ((asking && asking.id) !== asked) {
      asked = asking && asking.id;
      $('question').textContent = asking ? asking.words : '';
      $('shown').replaceChildren();
      unread = Boolean(asking);
      const both = asking && asking.both;
      $('yes').textContent = both ? asking.only : 'Yes';
      $('both').textContent = both || '';
      $('both').hidden = !both;
      $('answers').className = both ? 'stack' : 'two';
      if (asking) setTimeout(() => { if (asked === asking.id) { unread = false; buttons(); } }, 1200);
      for (const p of (asking && asking.pictures) || []) picture(p, $('shown'));
    }
    $('doing').textContent = now.doing || '';
    buttons();
    $('spent').textContent = now.today === null ? '' : 'About $' + now.today.toFixed(2) + ' of $' + now.limit.toFixed(2) + ' today · key …' + now.key;
    // A new form is read from its top, and then left where the person has it.
    if (drawForm(now.form, now.picked)) $('form').scrollIntoView({ block: 'start' });
    else if (!form && more.length && atList()) newest.scrollIntoView({ block: 'start' }); // so is a list
    else if (!form && (more.length || asking)) down();
  }

  // ---- Lists ----
  // An A2UI message the box made (list.js). It is something said, so it stays
  // in the conversation, and a tap on it asks for something as typing does.

  // One after the other, as the box makes few at once: { url, name, into, still }.
  const waiting = [];
  let making = false;
  // still(): for a picture in a form, whether it is wanted yet. Those go first.
  // missed(): it didn't come.
  function smallPicture(url, name, into, still, missed) {
    const mine = talk;
    const one = { url, name, into, missed, inForm: Boolean(still), still: still || (() => talk === mine) }; // not started again since
    const at = one.inForm ? waiting.findIndex((w) => !w.inForm) : -1;
    waiting.splice(at < 0 ? waiting.length : at, 0, one);
    makePictures();
  }
  async function makePictures() {
    if (making) return;
    making = true;
    while (waiting.length) {
      const one = waiting.shift();
      if (one.still() && !(await getPicture(one)) && one.missed) one.missed();
    }
    making = false;
  }
  async function getPicture({ url, name, into }) {
    const get = () => fetch(url, { signal: AbortSignal.timeout && AbortSignal.timeout(20000) });
    try {
      let r = await get();
      if (r.status === 503) { // busy
        await new Promise((done) => setTimeout(done, 1500));
        r = await get();
      }
      if (!r.ok) return false;
      const image = await createImageBitmap(await r.blob());
      const canvas = el('canvas');
      canvas.setAttribute('role', 'img');
      canvas.setAttribute('aria-label', name);
      canvas.width = image.width;
      canvas.height = image.height;
      canvas.getContext('2d').drawImage(image, 0, 0);
      into.replaceChildren(canvas);
      return true;
    } catch (e) { return false; } // it does without
  }
  function drawList(m) {
    const { surfaceId, components } = m.list.createSurface;
    const box = el('div', 'm ' + m.who + ' list');
    if (m.text) box.append(el('p', 'words', m.text));
    const partOf = (id) => components.find((c) => c.id === id);
    const all = (part, className) => { const e = el('div', className); e.append(...part.children.map(drawOne)); return e; };
    const LIST = {
      Column: (p) => all(p, 'column'),
      List: (p) => all(p, 'column all'),
      Row: (p) => all(p, 'row' + (p.justify === 'spaceBetween' ? ' spaced' : partOf(p.children[0]).component === 'Button' ? ' buttons' : '')),
      Card: (p) => { const e = el('div', 'inner'); e.append(drawOne(p.child)); return e; },
      Text: (p) => el('p', p.variant === 'caption' ? 'hint' : 'name', p.text),
      Image: (p) => { const e = el('div', 'small'); smallPicture(p.url, p.description, e); return e; },
      Button: (p) => {
        const label = partOf(p.child).text;
        const b = el('button', /^delete$/i.test(label) ? 'plain danger' : 'plain', label);
        b.onclick = () => tapList(surfaceId, p.id);
        listButtons.push({ button: b, plays: p.action.event.name === 'play' });
        return b;
      },
    };
    function drawOne(id) { const p = partOf(id); return LIST[p.component](p); }
    box.append(drawOne('root'));
    $('messages').append(box);
    return box;
  }
  async function tapList(id, button) {
    if (tapped.has('list')) return;
    tapped.add('list');
    buttons();
    say('');
    try { await box('/tap', { id, button }); } catch (e) { say(e.message, true); down(); }
    await read();
    tapped.delete('list');
    buttons();
  }

  // ---- Forms ----
  // Each part of an A2UI message, drawn as text and fields. What may be in one
  // is in form.js, and the box has checked it.

  const LONGEST = 1600; // of the sides of a photo for a page, in pixels
  const TV_LONGEST = 1920; // and of one for the TV
  const el = (tag, className, text) => {
    const e = document.createElement(tag);
    if (className) e.className = className;
    if (text !== undefined) e.textContent = text;
    return e;
  };
  function holdValues() {
    try { sessionStorage.setItem(HELD, JSON.stringify({ id: form.id, values: form.values, files: form.files })); } catch (e) { /* not kept over a reload */ }
  }
  function heldValues(id) {
    try {
      const held = JSON.parse(sessionStorage.getItem(HELD));
      if (held && held.id === id) return held;
    } catch (e) { /* none */ }
    return { values: {} };
  }
  function set(part, value) {
    form.values[part.id] = value;
    form.fields[part.id].wrong.textContent = '';
    holdValues();
  }
  // What a text field holds is kept as it was typed; the rest as they are sent.
  const isTyped = (part) => part.component === 'TextField';
  // A time with only its hour typed has an empty value, and the browser says so.
  const halfTyped = ({ input }) => Boolean(input.validity && input.validity.badInput);
  const valueNow = (part) => (part.component === 'DateTimeInput' && halfTyped(form.fields[part.id]) ? null : isTyped(part) ? tvboxForm.valueOf(part, form.values[part.id]) : form.values[part.id]);

  // A field with its label above, and room for what is wrong with it below.
  function field(part, input, ...more) {
    const box = el('div');
    const label = el('label', '', part.label);
    input.id = 'field-' + part.id;
    label.htmlFor = input.id;
    const wrong = el('p', 'wrong');
    wrong.id = 'wrong-' + part.id;
    input.setAttribute('aria-describedby', wrong.id);
    form.fields[part.id] = { box, input, wrong };
    box.append(label, input, ...more, wrong);
    return box;
  }
  function tick(part, type, text, on, change) {
    const label = el('label', 'tick');
    const input = el('input');
    input.type = type;
    input.checked = on;
    input.onchange = () => change(input.checked);
    label.append(input, el('span', '', text));
    return { label, input };
  }
  const DRAW = {
    Column: (p) => { const e = el('div', 'column'); e.append(...p.children.map(drawPart)); return e; },
    Row: (p) => { const e = el('div', 'row'); e.append(...p.children.map(drawPart)); return e; },
    Card: (p) => { const e = el('div', 'inner'); e.append(drawPart(p.child)); return e; },
    Divider: () => el('hr'),
    Text: (p) => el('p', p.variant === 'caption' ? 'hint' : '', p.text),
    Image: (p) => {
      const e = el('div');
      const n = form.components.filter((c) => c.component === 'Image').indexOf(p);
      picture({ at: '/form/picture/' + n, turned: 0 }, e);
      if (p.description) e.append(el('p', 'hint', p.description));
      return e;
    },
    TextField: (p) => {
      const input = el(p.variant === 'longText' ? 'textarea' : 'input');
      if (p.variant === 'longText') input.rows = 3; else input.type = 'text';
      if (p.variant === 'number') input.inputMode = 'decimal';
      input.maxLength = 500;
      input.autocomplete = 'off';
      if (p.placeholder) input.placeholder = p.placeholder;
      input.value = form.values[p.id];
      input.oninput = () => set(p, input.value);
      return field(p, input);
    },
    CheckBox: (p) => {
      const { label, input } = tick(p, 'checkbox', p.label, form.values[p.id], (on) => set(p, on));
      const box = el('div');
      const wrong = el('p', 'wrong');
      form.fields[p.id] = { box, input, wrong };
      box.append(label, wrong);
      return box;
    },
    ChoicePicker: (p) => {
      if (p.variant === 'multipleSelection') {
        const all = el('div');
        for (const o of p.options) {
          all.append(tick(p, 'checkbox', o.label, form.values[p.id].includes(o.value), (on) => {
            const had = form.values[p.id].filter((v) => v !== o.value);
            set(p, on ? had.concat(o.value) : had);
          }).label);
        }
        return field(p, all);
      }
      const select = el('select');
      options(select, [{ id: '', label: 'Pick one' }, ...p.options.map((o) => ({ id: o.value, label: o.label }))], form.values[p.id][0]);
      select.onchange = () => set(p, select.value ? [select.value] : []);
      return field(p, select);
    },
    // Photos and videos, each as a small picture to tick. Its name shows until the
    // picture is there. Only those in view are asked for.
    MediaPicker: (p) => {
      const mine = form;
      // Uploads and GitHub's videos apart, when there are both. The title of
      // each counts its ticks, for when it is closed.
      const isUpload = (o) => o.value.startsWith('photos/');
      const parts = [['Added on this box', p.options.filter(isUpload)], ['From GitHub', p.options.filter((o) => !isUpload(o))]]
        .filter(([, options]) => options.length).map(([title, options]) => ({ title, options, tiles: el('div', 'tiles'), count: el('span', 'hint') }));
      const ticked = (part) => part.options.filter((o) => form.values[p.id].includes(o.value)).length;
      const counted = () => { for (const part of parts) part.count.textContent = ticked(part) + ' of ' + part.options.length + ' ticked'; };
      const views = new Map(); // what is in view, by its tile
      const ask = (tile) => {
        const v = views.get(tile);
        if (v.asked) return;
        v.asked = true;
        smallPicture('/api/uploads/picture?name=' + encodeURIComponent(v.option.value.replace(/^photos\\//, '')), v.option.label, v.into, () => {
          v.asked = form === mine && v.inView; // asked for again when it is scrolled back to
          return v.asked;
        }, () => { v.asked = false; }); // so is one that didn't come
      };
      mine.watch = typeof IntersectionObserver === 'function' ? new IntersectionObserver((seen) => {
        for (const { target, isIntersecting } of seen) {
          views.get(target).inView = isIntersecting;
          if (isIntersecting) ask(target);
        }
      }) : null;
      for (const { options, tiles } of parts) for (const o of options) {
        const tile = el('label', 'tile');
        const input = el('input');
        const into = el('div', 'shows');
        const on = () => { tile.className = input.checked ? 'tile on' : 'tile'; };
        input.type = 'checkbox';
        input.checked = form.values[p.id].includes(o.value);
        input.setAttribute('aria-label', o.label);
        input.onchange = () => {
          const rest = form.values[p.id].filter((v) => v !== o.value);
          set(p, input.checked ? rest.concat(o.value) : rest);
          on();
          counted();
        };
        on();
        into.append(el('span', '', o.label));
        tile.append(input, into);
        if (tvboxForm.kindOf(o.value) === 'video') tile.append(el('span', 'kind', 'Video'));
        tiles.append(tile);
        views.set(tile, { option: o, into, inView: !mine.watch, asked: false });
        if (mine.watch) mine.watch.observe(tile); else ask(tile);
      }
      if (parts.length < 2) return field(p, parts[0].tiles);
      counted();
      const all = el('div');
      for (const part of parts) {
        const section = el('details');
        const title = el('summary');
        title.append(el('span', '', part.title), part.count);
        section.open = ticked(part) > 0 || (part === parts[0] && !form.values[p.id].length);
        section.append(title, part.tiles);
        all.append(section);
      }
      return field(p, all);
    },
    Slider: (p) => {
      const input = el('input');
      const shows = el('span', 'hint', String(form.values[p.id]));
      input.type = 'range';
      input.min = p.min || 0;
      input.max = p.max;
      input.step = p.steps ? (p.max - (p.min || 0)) / p.steps : 'any';
      input.value = form.values[p.id];
      input.oninput = () => { set(p, Number(input.value)); shows.textContent = input.value; };
      return field(p, input, shows);
    },
    DateTimeInput: (p) => {
      const input = el('input');
      input.type = 'time';
      input.value = form.values[p.id];
      input.oninput = () => set(p, input.value);
      return field(p, input);
    },
    // Its value is 'MM-DD', or 'MM-' until the day is picked too.
    DayPicker: (p) => {
      const month = el('select');
      const day = el('select');
      const two = (n) => String(n).padStart(2, '0');
      const days = (chosen) => {
        const [, most] = tvboxForm.MONTHS[Number(month.value) - 1] || ['', 0];
        options(day, [{ id: '', label: 'Day' }, ...Array.from({ length: most }, (x, i) => ({ id: two(i + 1), label: String(i + 1) }))], chosen);
      };
      const [mm, dd] = form.values[p.id].split('-');
      options(month, [{ id: '', label: 'Month' }, ...tvboxForm.MONTHS.map(([name], i) => ({ id: two(i + 1), label: name }))], mm);
      days(dd);
      const picked = () => set(p, month.value ? month.value + '-' + day.value : '');
      month.onchange = () => { days(day.value); picked(); };
      day.onchange = picked;
      month.setAttribute('aria-label', p.label + ', month');
      day.setAttribute('aria-label', p.label + ', day');
      const both = el('div', 'row');
      both.append(month, day);
      return field(p, both);
    },
    PhotoPicker: (p) => {
      const input = el('input');
      const shows = el('div', 'hint', form.values[p.id] ? 'The photo you picked is on the box.' : '');
      input.type = 'file';
      input.accept = 'image/*';
      input.onchange = () => pick(p, input, shows);
      return field(p, input, shows);
    },
    FilePicker: (p) => {
      const input = el('input');
      const list = el('div', 'files');
      input.type = 'file';
      input.accept = 'image/*,video/*';
      input.multiple = true;
      input.className = 'several'; // the list says what was picked
      input.onchange = () => pickFiles(p, input, list);
      const box = field(p, input, list);
      for (const name of form.values[p.id]) list.append(fileRow(p, list, form.files[name] || { called: 'A file you picked' }, name).row);
      showShapes();
      return box;
    },
    Button: (p) => {
      const b = el('button', p.variant === 'primary' ? '' : 'plain', form.components.find((c) => c.id === p.child).text);
      b.onclick = () => sendForm(p);
      form.buttons.push(b);
      return b;
    },
  };
  function drawPart(id) {
    const part = form.components.find((c) => c.id === id);
    return DRAW[part.component](part);
  }
  function drawForm(message, picked) {
    const id = message && message.createSurface.surfaceId;
    if ((form && form.id) === (id || null)) return false;
    for (const line of (form && form.rows) || []) if (line.stop) line.stop();
    if (form && form.watch) form.watch.disconnect();
    form = null;
    $('form').hidden = !message;
    $('parts').replaceChildren();
    $('formsaid').textContent = '';
    if (!message) {
      try { sessionStorage.removeItem(HELD); } catch (e) { /* nothing was */ }
      return false;
    }
    const { components, dataModel } = message.createSurface;
    form = { id, components, fields: {}, values: {}, files: {}, buttons: [], busy: 0, sending: 0, going: false };
    const { values: held, files } = heldValues(id);
    // The box knows which files it has, also when this page was closed since.
    for (const f of picked || []) form.files[f.name] = (files || {})[f.name] || { called: f.called, shape: null };
    for (const p of components) {
      const path = tvboxForm.pathOf(p);
      if (!path) continue;
      const first = tvboxForm.at(dataModel, path);
      form.values[p.id] = p.component === 'FilePicker' ? (picked || []).filter((f) => f.part === p.id).map((f) => f.name) : held[p.id] !== undefined ? held[p.id] : isTyped(p) ? String(first) : first;
    }
    holdValues();
    $('parts').append(drawPart('root'));
    formButtons();
    return true;
  }
  function formButtons() {
    if (form) for (const b of form.buttons) b.disabled = form.busy > 0;
    $('notnow').disabled = tapped.has('notnow') || Boolean(form && form.busy > form.sending); // a long video can be given up
  }

  // Draws a photo afresh, at most that long on its long side, so nothing
  // hidden in the phone's file goes along: { canvas, body, width, height }.
  async function redraw(file, longest) {
    const unread = 'This phone can\\'t read that photo. Pick another.';
    let image;
    try { image = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch (e) { throw new Error(unread); }
    const scale = Math.min(1, longest / Math.max(image.width, image.height));
    const canvas = el('canvas');
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', 'The photo you picked');
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const pen = canvas.getContext('2d');
    pen.fillStyle = '#fff';
    pen.fillRect(0, 0, canvas.width, canvas.height);
    pen.drawImage(image, 0, 0, canvas.width, canvas.height);
    const body = await new Promise((done) => canvas.toBlob(done, 'image/jpeg', 0.85));
    if (!body) throw new Error(unread);
    return { canvas, body, width: canvas.width, height: canvas.height };
  }

  // ---- Photos and videos for the TV ----

  const shapeOf = (width, height) => (!(width > 0 && height > 0) ? null : width === height ? 'square' : width > height ? 'landscape' : 'portrait');
  // A video's shape, as this phone sees it, or null.
  function videoShape(file) {
    return new Promise((done) => {
      const video = el('video');
      const url = URL.createObjectURL(file);
      const end = (shape) => { URL.revokeObjectURL(url); done(shape); };
      video.preload = 'metadata';
      video.onloadedmetadata = () => end(shapeOf(video.videoWidth, video.videoHeight));
      video.onerror = () => end(null);
      setTimeout(() => end(null), 5000);
      video.src = url;
    });
  }
  // Says beside each file whether it will show, the way the TV faces now.
  async function showShapes() {
    const on = form;
    let way = null;
    try { way = (await (await fetch('/api/screen')).json()).orientation; } catch (e) { return; }
    for (const { file, note } of on.rows || []) {
      note.textContent = file.shape && file.shape !== 'square' && file.shape !== way ? 'It is ' + file.shape + ', and the TV faces ' + way + ', so it won\\'t show.' : '';
    }
  }
  // A picked file's line in the form. name is what the box calls it, once it
  // is there. Taking one out that is still being sent stops it.
  function fileRow(part, list, file, name) {
    const on = form;
    const row = el('div', 'file');
    const shows = el('div', 'thumb');
    const words = el('div', 'about');
    const said = el('p', 'hint', file.called);
    const note = el('p', 'wrong');
    const out = el('button', 'plain', 'Take out');
    out.setAttribute('aria-label', 'Take out ' + file.called);
    const line = { row, file, shows, said, note, name: name || null, ref: Math.random().toString(36).slice(2), stop: null, gone: false };
    out.onclick = async () => {
      if (on.going || line.gone) return;
      line.gone = true;
      row.remove();
      on.rows = on.rows.filter((r) => r !== line);
      if (line.stop) line.stop();
      if (line.name) {
        delete on.files[line.name];
        set(part, on.values[part.id].filter((n) => n !== line.name));
      }
      try { await box('/file/drop', { form: on.id, name: line.name || '', ref: line.ref }); } catch (e) { /* it goes with the form */ }
    };
    words.append(said, note);
    row.append(shows, words, out);
    (on.rows = on.rows || []).push(line);
    return line;
  }
  // Sends one, saying how far it is: the box's name for it.
  function sendFile(on, part, called, body, line) {
    return new Promise((done, failed) => {
      const x = new XMLHttpRequest();
      line.stop = () => x.abort();
      x.open('POST', '/api/chat/file?form=' + on.id + '&part=' + part.id + '&ref=' + line.ref + '&name=' + encodeURIComponent(called));
      x.setRequestHeader('X-Chat-Pass', pass);
      x.setRequestHeader('Content-Type', 'application/octet-stream');
      x.upload.onprogress = (e) => { if (e.lengthComputable) line.said.textContent = line.file.called + ': ' + Math.floor((e.loaded * 100) / e.total) + '%. Keep this page open.'; };
      x.onload = () => {
        let r = {};
        try { r = JSON.parse(x.responseText); } catch (e) { /* no answer */ }
        if (x.status === 200) done(r.name); else failed(new Error(r.error || 'The box refused it.'));
      };
      x.onerror = () => failed(new Error('It didn\\'t get to the box. Pick it again.'));
      x.onabort = () => failed(new Error(''));
      x.send(body);
    });
  }
  async function pickFiles(part, input, list) {
    const files = Array.from(input.files);
    const on = form;
    input.value = ''; // so the same one can be picked again
    if (!files.length || on.going) return;
    const { wrong } = on.fields[part.id];
    wrong.textContent = '';
    on.busy += 1;
    on.sending += 1;
    input.disabled = true;
    formButtons();
    const refused = [];
    const lines = files.map((f) => fileRow(part, list, { called: f.name || 'A file', shape: null }));
    list.append(...lines.map((l) => l.row));
    for (const [i, file] of files.entries()) {
      const line = lines[i];
      if (line.gone || form !== on) continue;
      try {
        if (on.values[part.id].length >= tvboxForm.MOST_FILES) throw new Error('A form takes at most ' + tvboxForm.MOST_FILES + ' files.');
        const photo = String(file.type).startsWith('image/') || tvboxForm.kindOf(line.file.called) === 'photo';
        let called = line.file.called;
        let body = file;
        if (photo) {
          const { canvas, ...drawn } = await redraw(file, TV_LONGEST);
          called = called.replace(/[.][^.]*$/, '') + '.jpg';
          body = drawn.body;
          line.file.shape = shapeOf(drawn.width, drawn.height);
          line.shows.replaceChildren(canvas);
        }
        const why = tvboxForm.fileWrong(called, body.size);
        if (why) throw new Error(why);
        if (!photo) line.file.shape = await videoShape(file);
        await showShapes();
        if (line.gone || form !== on) continue;
        line.said.textContent = line.file.called + ': waiting to be sent';
        const name = await sendFile(on, part, called, body, line);
        line.stop = null;
        if (form !== on) return;
        if (line.gone) { box('/file/drop', { form: on.id, name }).catch(() => {}); continue; }
        line.name = name;
        line.said.textContent = line.file.called;
        on.files[name] = line.file;
        set(part, on.values[part.id].concat(name));
      } catch (e) {
        if (line.gone) continue;
        line.gone = true;
        on.rows = on.rows.filter((r) => r !== line);
        line.row.remove();
        refused.push(line.file.called + ': ' + e.message);
      }
    }
    on.busy -= 1;
    on.sending -= 1;
    input.disabled = false;
    if (form !== on) return;
    if (refused.length) wrong.textContent = refused.join(' ');
    formButtons();
  }

  // Sends a photo for a page.
  async function pick(part, input, shows) {
    const file = input.files[0];
    const on = form;
    if (!file) return;
    // It goes with what was filled in at the tap, so nothing is added after.
    if (on.going) return void (input.value = '');
    const wrong = on.fields[part.id].wrong;
    const had = on.values[part.id];
    wrong.textContent = '';
    shows.textContent = 'Sending the photo…';
    on.busy += 1;
    input.disabled = true;
    formButtons();
    try {
      const { canvas, body } = await redraw(file, LONGEST);
      let r;
      try {
        r = await fetch('/api/chat/photo?form=' + on.id + '&part=' + part.id, { method: 'POST', headers: { 'X-Chat-Pass': pass, 'Content-Type': 'image/jpeg' }, body });
      } catch (e) { throw new Error('The photo didn\\'t get to the box. Pick it again.'); }
      const value = await r.json();
      if (!r.ok) throw new Error(value.error);
      if (form !== on) return;
      set(part, value.name);
      shows.replaceChildren(canvas);
    } catch (e) {
      shows.textContent = had ? 'The photo you picked before is still there.' : '';
      wrong.textContent = e.message;
      input.value = '';
    } finally {
      on.busy -= 1;
      input.disabled = false;
      formButtons();
    }
  }

  async function sendForm(button) {
    const on = form;
    if (!on || on.busy) return;
    $('formsaid').textContent = '';
    const values = {};
    let first = null;
    for (const p of tvboxForm.sendsOf(on.components, button.id)) {
      values[p.id] = valueNow(p);
      const { box, wrong } = on.fields[p.id];
      wrong.textContent = tvboxForm.wrongWith(p, values[p.id]) || '';
      if (wrong.textContent && !first) first = box;
    }
    if (first) return void first.scrollIntoView({ block: 'center' });
    on.busy += 1;
    on.going = true;
    formButtons();
    say('');
    let why = null;
    try {
      await box('/form', { id: on.id, message: tvboxForm.tapped(on.id, on.components, button.id, values, new Date()) });
    } catch (e) { why = e.message; }
    on.busy -= 1;
    on.going = false;
    formButtons();
    await read();
    // Beside the form while it is there, and below when it has gone.
    if (why && form === on) $('formsaid').textContent = why; else if (why) say(why, true);
  }
  tap('notnow', async () => {
    try { await box('/form/close', { id: form.id }); } finally { await read(); }
  });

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
  async function answer(yes, uploads) {
    // The one on the page, so a tap is never for another.
    try { await box('/answer', { id: asked, yes, uploads }); } finally { await read(); }
  }
  tap('yes', () => answer(true));
  tap('both', () => answer(true, true));
  tap('no', () => answer(false));
  tap('again', async () => { await box('/again', {}); await read(); });
  $('change').onclick = () => { say(''); setup(); };

  async function start() {
    const { ready, allowed, providers: given } = await box('');
    providers = given;
    begun = true;
    if (!allowed) { now = null; talk = null; asked = null; drawForm(null); clearTalk(); }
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

// ---- The app (its source is phone/, and phone/build.sh makes chat-app/ from it) ----

const KEEP = 'public, max-age=31536000, immutable';

// What is in the app's folder: { version, first (what it asks for before it draws), file(at, headers) }.
function readApp(folder, log) {
  let list = { version: null, first: ['flutter.js'], files: {}, empty: [] };
  try { list = JSON.parse(fs.readFileSync(path.join(folder, 'files.json'), 'utf8')); } catch (e) { log('ERROR: Chat: its app can\'t be read: ' + e.message); }
  const empty = new Set(list.empty);
  // The answer to an address under /chat-app/, or null for any other. A phone
  // keeps a file for good, as another version has another address.
  function file(at, headers) {
    if (at !== '/chat-app' && !at.startsWith('/chat-app/')) return null;
    const under = '/chat-app/' + list.version + '/';
    const name = list.version && at.startsWith(under) ? at.slice(under.length) : '';
    const good = { 'Cache-Control': KEEP, 'X-Content-Type-Options': 'nosniff' };
    if (Object.hasOwn(list.files, name)) {
      const { type } = list.files[name];
      try {
        const packed = fs.readFileSync(path.join(folder, name + '.gz'));
        const takes = /(^|,)\s*gzip\s*(,|$)/.test(headers['accept-encoding'] || '');
        return { status: 200, type, headers: { ...good, Vary: 'Accept-Encoding', ...(takes ? { 'Content-Encoding': 'gzip' } : {}) }, body: takes ? packed : zlib.gunzipSync(packed) };
      } catch (e) { log('ERROR: Chat: a file of its app can\'t be read: ' + e.message); }
    }
    if (empty.has(name)) return { status: 200, type: 'font/woff2', headers: good, body: '' };
    return { status: 404, type: 'application/json', headers: { 'Cache-Control': 'no-store' }, body: '{"error":"Not found."}' };
  }
  return { version: list.version, first: list.first, file };
}

// Gets the app and starts it. It runs in the page, with what it needs in `app`:
// { version, at (where its files are), first, nonce }.
function openApp(app) {
  globalThis.tvboxApp = app.version; // the app compares it with what the box has
  const words = document.getElementById('opening');
  const say = (text) => { words.textContent = text; };
  const nap = (ms) => new Promise((r) => { setTimeout(r, ms); });
  const AGAIN = 'The chat didn\'t load. Trying again…';
  const STOPPED = 20000; // with nothing coming
  const waitFor = (tries) => nap([5000, 10000, 30000][Math.min(tries, 2)]);
  const FAILED = 'tvbox-chat-failed'; // how often in a row it couldn't start
  const failedSoFar = () => { try { return Number(sessionStorage.getItem(FAILED)) || 0; } catch (e) { return 0; } };
  const failed = (times) => { try { if (times) sessionStorage.setItem(FAILED, String(times)); else sessionStorage.removeItem(FAILED); } catch (e) { /* then it starts at the first wait again */ } };

  try { new WebAssembly.Module(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0])); } catch (e) {
    return say('This browser is too old for the chat. Update the phone, or try another browser.');
  }

  // The page as the box gives it now, or null when it can't be had.
  const pageNow = async () => { try { const r = await fetch(location.pathname, { cache: 'no-store' }); return r.ok ? await r.text() : null; } catch (e) { return null; } };

  // Each file, read to its end, so the browser keeps it and Flutter finds it there.
  async function getAll() {
    const missing = new Set(app.first);
    for (let tries = 0; ; tries++) {
      const before = missing.size;
      const stop = new AbortController();
      let timer;
      const coming = () => { clearTimeout(timer); timer = setTimeout(() => stop.abort(), STOPPED); };
      let other = false; // the box has another version
      coming();
      await Promise.all([...missing].map(async (name) => {
        try {
          const r = await fetch(app.at + name, { signal: stop.signal });
          if (r.status === 404) other = true;
          if (!r.ok) return;
          const reader = r.body.getReader();
          while (!(await reader.read()).done) coming();
          missing.delete(name);
        } catch (e) { /* it stays missing */ }
      }));
      clearTimeout(timer);
      if (!missing.size) return;
      say(AGAIN);
      if (missing.size < before) tries = 0;
      if (other) {
        const page = await pageNow();
        if (page && !page.includes(app.at)) return void location.reload();
      }
      await waitFor(tries);
    }
  }

  async function start() {
    await getAll();
    let over = false;
    const wrong = async (e) => {
      if (over) return;
      over = true;
      say(AGAIN);
      const times = failedSoFar();
      failed(times + 1);
      await waitFor(times);
      while (!(await pageNow())) await waitFor(times);
      location.reload();
    };
    addEventListener('error', wrong, true);
    addEventListener('unhandledrejection', wrong);
    addEventListener('flutter-first-frame', () => {
      over = true;
      removeEventListener('error', wrong, true);
      removeEventListener('unhandledrejection', wrong);
      failed(0);
      words.remove();
    }, { once: true });
    const script = document.createElement('script');
    script.src = app.at + 'flutter.js';
    script.onload = () => _flutter.loader.load({
      config: {
        entrypointBaseUrl: app.at, assetBase: app.at, canvasKitBaseUrl: app.at + 'canvaskit/', canvasKitVariant: 'full',
        fontFallbackBaseUrl: app.at + 'letters/', nonce: app.nonce,
      },
    });
    document.body.append(script);
  }
  return start();
}

// The page that opens it. form.js is the box's own, so both always check alike.
function appPage(hostname, app) {
  const name = escaped(nameOf(hostname));
  const nonce = crypto.randomBytes(16).toString('base64');
  const given = { version: app.version, at: '/chat-app/' + app.version + '/', first: app.first, nonce };
  return {
    status: 200,
    type: 'text/html',
    headers: {
      'X-Frame-Options': 'DENY',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'same-origin',
      'Content-Security-Policy': [
        "default-src 'none'", "script-src 'nonce-" + nonce + "' 'strict-dynamic' 'wasm-unsafe-eval'",
        "style-src 'nonce-" + nonce + "' 'sha256-47DEQpj8HBSa+/TImW+5JCeuQeRkm5NMpJWZG3hSuFU='", // that of an empty style, which Flutter adds for selecting
        "connect-src 'self'", "font-src 'self'", "img-src 'self' blob: data:", "media-src blob:", "manifest-src 'self'", "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'",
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
<style nonce="${nonce}">html { background: #121212; color: #f2f2f2; font: 18px/1.4 system-ui, sans-serif; } #opening { margin: 24px 16px; }</style>
</head>
<body>
<p id="opening" role="status">Opening…</p>
<script nonce="${nonce}">${FORM}(${openApp})(${JSON.stringify(given)});</script>
</body>
</html>
`,
  };
}

// The page and what goes with it, or null when `at` is none of them.
function chatFile(at, hostname, app, headers) {
  if (at === '/chat') return chatPage(hostname);
  if (at === '/chat-new') return appPage(hostname, app);
  const ofApp = app.file(at, headers);
  if (ofApp) return ofApp;
  return withIt(at, hostname);
}
function withIt(at, hostname) {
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
        "img-src 'self' blob:", "media-src blob:", "manifest-src 'self'", "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'",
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
<script nonce="${nonce}">${FORM}${SCRIPT}</script>
</body>
</html>
`,
  };
}

module.exports = { chatFile, readApp };
