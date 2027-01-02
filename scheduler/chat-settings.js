#!/usr/bin/env node
// The chat's own settings, as a form in the conversation (change_settings in
// chat-form.js), and the PIN they need. The AI only opens the form: what is
// typed in it goes to the box, which checks the PIN and saves (chat.js).
//
// The PIN is in a file only the box's own user can read, and is read anew each
// time. Setup makes one with `node chat-settings.js <file>`, which says
// nothing of what it is. To see it: cat ~/video-scheduler/chat-pin
'use strict';
const crypto = require('crypto');
const fs = require('fs');

const PIN = /^[0-9]{4,12}$/;
const MINUTE = 60 * 1000;
const TRIES = 5; // wrong ones, before the box takes none for a while
const LONGEST = 60; // minutes

const WRONG = 'That isn\'t the PIN. The box\'s owner has it.';
const NO_PIN = 'This box has no PIN that can be used. Run setup on it again.';

const sha = (text) => crypto.createHash('sha256').update(text).digest();

// The PIN in the file, null when there is none, or undefined for one that can't be used.
function readPin(file) {
  let text;
  try { text = fs.readFileSync(file, 'utf8').trim(); } catch (e) { return e.code === 'ENOENT' ? null : undefined; }
  return PIN.test(text) ? text : undefined;
}

// Gives { now() -> the PIN, or null with none that can be used, check(given) ->
// null when it is right, or { status, words } }. Wrong ones are counted for
// all phones together, as each makes up its own number. check() waits for
// nothing, so many at once are counted one by one.
function createPin({ file, log, tick }) {
  let wrong = 0;
  let notBefore = -Infinity;
  let warned = false; // so a bad file is logged once, not for every look

  function now() {
    const pin = file ? readPin(file) : null;
    if (pin === undefined && !warned) log('WARNING: Chat: the PIN in ' + file + ' can\'t be used: it has to be 4 to 12 digits. Setup makes a new one.');
    warned = pin === undefined;
    return pin || null;
  }
  function check(given) {
    const pin = now();
    if (!pin) return { status: 409, words: NO_PIN };
    // Before anything is compared, so the answer never says whether it was right.
    const left = Math.ceil((notBefore - tick()) / MINUTE);
    if (left > 0) return { status: 429, words: 'Too many wrong PINs. Try again in ' + left + (left === 1 ? ' minute.' : ' minutes.') };
    const typed = typeof given === 'string' ? given.trim() : '';
    if (!typed) return { status: 400, words: WRONG };
    if (crypto.timingSafeEqual(sha(typed), sha(pin))) {
      wrong = 0;
      return null;
    }
    wrong += 1;
    const wait = wrong < TRIES ? 0 : Math.min(LONGEST, 2 ** (wrong - TRIES));
    notBefore = wait ? tick() + wait * MINUTE : -Infinity;
    log('WARNING: Chat: a wrong PIN for the settings.' + (wait ? ' None is taken for ' + wait + (wait === 1 ? ' minute.' : ' minutes.') : ''));
    return { status: 400, words: WRONG };
  }
  return { now, check };
}

// Makes one of six digits when there is none that can be used. Whether it did.
function makePin(file) {
  if (readPin(file)) {
    fs.chmodSync(file, 0o600);
    return false;
  }
  fs.rmSync(file, { force: true });
  fs.writeFileSync(file, String(crypto.randomInt(1e6)).padStart(6, '0') + '\n', { mode: 0o600, flag: 'wx' });
  return true;
}

// ---- The forms, as show_form takes one ----

const text = (id, words, more) => Object.assign({ id, component: 'Text', text: words }, more);
const hint = (id, words) => text(id, words, { variant: 'caption' });
const button = (words) => [{ id: 'save', component: 'Button', child: 'save_words', event: { name: 'save' }, variant: 'primary' }, text('save_words', words)];
const PIN_FIELD = [{ id: 'pin', component: 'SecretField', label: 'PIN', path: '/pin' }, hint('pin_hint', 'The box\'s owner has it, in a file on the box.')];
const formOf = (parts, words, data) => {
  const all = [...parts, ...button(words)];
  return { components: [{ id: 'root', component: 'Column', children: all.map((p) => p.id).filter((id) => id !== 'save_words') }, ...all], data };
};

// One list of all companies' models, so no field depends on another.
const modelValue = (provider, model) => provider + '/' + model;
const modelIn = (value) => ({ provider: value.slice(0, value.indexOf('/')), model: value.slice(value.indexOf('/') + 1) });

// `providers`: [{ id, name, models: [{ id, name, about }] }], `setup`: what is
// saved, `questions`: { least, most }, `limit`: { least, most }.
function settingsForm({ providers, setup, limit, questions }) {
  const many = providers.length > 1;
  const models = providers.flatMap((p) => p.models.map((m) => ({ label: (many ? p.name + ': ' : '') + m.name, value: modelValue(p.id, m.id), about: m.name + ': ' + m.about })));
  return formOf([
    text('title', 'The chat\'s settings'),
    { id: 'model', component: 'ChoicePicker', label: 'Model', path: '/model', options: models.map(({ label, value }) => ({ label, value })), checks: [{ call: 'required', message: 'Pick a model.' }] },
    ...models.map((m, i) => hint('model_' + i, m.about)),
    hint('model_hint', 'Another model starts everyone\'s conversations again.'),
    { id: 'key', component: 'SecretField', label: 'A new key', path: '/key' },
    hint('key_hint', 'Leave this empty to keep the key the box has.'),
    { id: 'limit', component: 'TextField', variant: 'number', label: 'The most to spend a day, in dollars', path: '/limit' },
    hint('limit_hint', 'From ' + limit.least + ' to ' + limit.most + '.'),
    { id: 'questions', component: 'TextField', variant: 'number', label: 'Questions to make suggestions from', path: '/questions' },
    hint('questions_hint', 'How many of the last ones: ' + questions.least + ' to ' + questions.most + ', or 0 for no suggestions.'),
    ...PIN_FIELD,
  ], 'Save', { model: [modelValue(setup.provider, setup.model)], limit: setup.limit, questions: setup.questions });
}
const takeOffForm = () => formOf([
  text('title', 'Take the chat off this box?'),
  text('what', 'Its key is deleted, and nobody can ask until the chat is set up again with the PIN and a key.'),
  ...PIN_FIELD,
], 'Take it off', {});

// What of the settings' form was changed, as { provider, model, key, limit,
// questions } with only those. `shown`: what it held at first, `setup`: what
// is saved now, which another phone may have changed since.
function changesIn({ values, secrets }, shown, setup) {
  const [was, picked] = [shown.model[0], values.model[0]];
  const key = secrets.key.trim();
  const changes = {};
  // A key goes only to the company it was typed for.
  if (picked !== was || (key && modelIn(picked).provider !== setup.provider)) Object.assign(changes, modelIn(picked));
  if (key) changes.key = key;
  for (const k of ['limit', 'questions']) if (values[k] !== shown[k]) changes[k] = values[k];
  return changes;
}

module.exports = { createPin, makePin, settingsForm, takeOffForm, changesIn };
if (require.main === module) makePin(process.argv[2]);
