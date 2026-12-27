// Tests for turning down cookie notices (scheduler/decline_cookies), run with Node:
//   node scheduler/tests/decline_cookies.test.js
// The page is a small stand-in; the rehearsal does it with real Chromium.
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const DIR = path.join(__dirname, '..', 'decline_cookies');
const CODE = fs.readFileSync(path.join(DIR, 'decline.js'), 'utf8');

let passed = 0;
function test(name, fn) { fn(); passed += 1; console.log('ok - ' + name); }

class ShadowRoot {}
class HTMLElement {
  constructor(tag, props = {}, children = []) {
    Object.assign(this, { tag, id: '', classes: [], attrs: {}, words: '', position: 'static', size: 10, children, parentElement: null, clicks: 0 }, props);
    for (const c of children) c.parentElement = this;
  }
  get innerText() { return [this.words, ...this.children.map((c) => c.innerText)].join(' ').trim(); }
  getAttribute(name) { return name in this.attrs ? this.attrs[name] : null; }
  matches(selectors) {
    return selectors.split(',').some((selector) => {
      const [, tag, id, cls, attr, value] = /^([a-z]*)(?:#([\w-]+))?(?:\.([\w-]+))?(?:\[([\w-]+)(?:="([^"]*)")?\])?$/.exec(selector.trim());
      return (!tag || tag === this.tag) && (!id || id === this.id) && (!cls || this.classes.includes(cls)) &&
        (!attr || (attr in this.attrs && (value === undefined || this.attrs[attr] === value)));
    });
  }
  all() { return this.children.flatMap((c) => [c, ...c.all()]); }
  querySelectorAll(selectors) { return this.all().filter((e) => selectors === '*' || e.matches(selectors)); }
  getBoundingClientRect() { return { width: this.size, height: this.size }; }
  getRootNode() { return this.root || (this.parentElement ? this.parentElement.getRootNode() : {}); }
  click() { this.clicks += 1; if (this.closes) this.closes.size = this.size = 0; }
}
const el = (tag, props, ...children) => new HTMLElement(tag, props, children);
const button = (words, props) => el('button', { words, ...props });

// Runs the extension's script on a page, `looks` times. Its buttons count their clicks.
function visit(body, { looks = 6, frame = false } = {}) {
  let look = null;
  const document = { body, querySelectorAll: (s) => body.querySelectorAll(s) };
  const window = {};
  window.top = frame ? {} : window;
  vm.runInNewContext(CODE, {
    document, window, HTMLElement, ShadowRoot, console,
    chrome: { dom: { openOrClosedShadowRoot: (e) => { if (!(e instanceof HTMLElement)) throw new TypeError('not an HTMLElement'); return e.shadow || null; } } },
    getComputedStyle: (e) => ({ position: e.position, visibility: 'visible' }),
    setInterval: (fn) => { look = fn; return 1; },
    clearInterval: () => { look = null; },
  });
  for (let i = 0; i < looks && look; i += 1) look();
}
const notice = (...buttons) => el('div', { position: 'fixed', words: 'We use cookies to process your personal data.' }, ...buttons);

test('a cookie notice is declined', () => {
  // A common notice, known by its button, whatever its language.
  const known = button('Ablehnen', { id: 'CybotCookiebotDialogBodyButtonDecline' });
  const allow = button('Alle zulassen');
  visit(el('body', {}, el('div', {}, known, allow)));
  assert.ok(known.clicks > 0);
  assert.equal(allow.clicks, 0);
  // Any other, by what its button says.
  for (const words of ['Deny', 'Reject all', 'REJECT ALL COOKIES', 'Decline optional cookies', 'I do not accept', 'Don’t accept', 'No, thanks', 'Continue without accepting', 'Only necessary cookies', 'Use necessary cookies only', 'Essential only']) {
    const no = button(words);
    const yes = button('Accept all');
    visit(el('body', {}, notice(yes, no)));
    assert.ok(no.clicks > 0, words);
    assert.equal(yes.clicks, 0);
  }
  // One in the page, not over it, when the button itself names cookies.
  const inPage = button('Reject additional cookies');
  visit(el('body', {}, el('div', {}, button('Accept additional cookies'), inPage)));
  assert.ok(inPage.clicks > 0);
  // Once it is gone, nothing more is pressed.
  const no = button('Deny');
  const box = notice(no);
  no.closes = box;
  visit(el('body', {}, box));
  assert.equal(no.clicks, 1);
  // One that never closes isn't pressed for ever.
  const stuck = button('Deny');
  visit(el('body', {}, notice(stuck)), { looks: 50 });
  assert.equal(stuck.clicks, 3);
});

test('a cookie notice in a part of the page of its own is declined', () => {
  // In a shadow root (closed ones too), on a page with a drawing, which has none.
  const no = button('Reject all');
  const shadow = Object.assign(new ShadowRoot(), { textContent: 'We use cookies', querySelectorAll: (s) => [no].filter((e) => s === '*' || e.matches(s)) });
  const host = el('div', { shadow, words: 'We use cookies', position: 'fixed' });
  shadow.host = host;
  no.root = shadow;
  const drawing = { matches: () => false, children: [], all: () => [], innerText: '' };
  visit(el('body', {}, drawing, host));
  assert.ok(no.clicks > 0);
  // In a frame.
  const framed = button('Reject');
  visit(el('body', { words: 'We value your privacy and use cookies.' }, framed), { frame: true });
  assert.ok(framed.clicks > 0);
});

test('a cookie notice is never accepted', () => {
  const buttons = ['Accept all', 'Allow all', 'Allow selection', 'OK', 'Got it', 'I agree', 'Accept', 'Manage choices', 'Save and exit', 'Necessary', 'Close'].map((words) => button(words));
  visit(el('body', {}, notice(...buttons)));
  for (const b of buttons) assert.equal(b.clicks, 0, b.words);
});

test('nothing else on a page is pressed', () => {
  const elsewhere = button('Decline'); // an invitation in the page, which mentions cookies too
  const about = el('div', { words: 'Bake cookies with us on Sunday' }, elsewhere);
  const other = button('No thanks'); // over the page, but about something else
  const offer = el('div', { position: 'fixed', words: 'Get our newsletter' }, other);
  const link = el('a', { words: 'Reject all', attrs: { href: 'https://example.com/choices' } }); // it would leave the page
  const hidden = button('Deny', { size: 0 });
  visit(el('body', {}, about, offer, notice(link, hidden)));
  for (const b of [elsewhere, other, link, hidden]) assert.equal(b.clicks, 0, b.words);
});

console.log(passed + ' passed');
