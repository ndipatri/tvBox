// Runs in every page the box takes a picture of (webshot.js), as nobody can
// touch the TV. It looks for a cookie notice and presses its Deny or Reject.
// It never presses anything that allows: a notice with no such button stays.
'use strict';

// The refusing button of the common notices.
const KNOWN = [
  '#CybotCookiebotDialogBodyButtonDecline', '#onetrust-reject-all-handler', '.ot-pc-refuse-all-handler',
  '#didomi-notice-disagree-button', '.osano-cm-denyAll', '#truste-consent-required', '.cmplz-deny',
  '.cky-btn-reject', '.fc-cta-do-not-consent', '[data-testid="uc-deny-all-button"]',
].join();

// For the others: a button that says only this. Unless it names cookies
// itself, it must be in something that lies over the page and is about them.
const REFUSES = new RegExp('^(' + [
  '(deny|reject|decline|refuse|disagree)( all)?( (optional|non-essential|unnecessary|additional))?( cookies)?',
  '(i )?(do not|don\'t) (accept|agree|consent)', 'no,? thanks', 'continue without (accepting|agreeing|consent)',
  // Keeping to the cookies a site can't do without. Not a bare "Necessary": that is a tab or a switch.
  '(use|accept|allow) (only )?(strictly )?(necessary|essential|required)( cookies)?( only)?',
  'only (strictly )?(necessary|essential|required)( cookies)?', '(strictly )?(necessary|essential|required)( cookies)? only',
].join('|') + ')$', 'i');
const ABOUT = /cookie|consent|personal data|your privacy|privacy (choices|preferences|settings)/i;
const BUTTONS = 'button, a, [role="button"], input[type="button"], input[type="submit"]';
const MOST = 3; // presses in a page

const seen = (el) => {
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden';
};
const wordsOf = (el) => (el.value || el.innerText || el.getAttribute('aria-label') || '').replace(/\s+/g, ' ').replace(/’/g, '\'').trim();
const parentOf = (el) => el.parentElement || (el.getRootNode() instanceof ShadowRoot ? el.getRootNode().host : null);

// The document and every shadow root in it, closed ones too.
function rootsOf(root, found = [root]) {
  for (const el of root.querySelectorAll('*')) {
    const inner = el instanceof HTMLElement && chrome.dom.openOrClosedShadowRoot(el); // it throws for a drawing
    if (inner) { found.push(inner); rootsOf(inner, found); }
  }
  return found;
}

// A link to another page would leave the one to be shown.
const leaves = (el) => el.matches('a[href]') && !/^(#|javascript:)/i.test(el.getAttribute('href').trim());

function inNotice(button) {
  if (/cookies/i.test(wordsOf(button))) return true;
  if (window !== window.top && ABOUT.test(document.body.innerText)) return true; // a notice in a frame of its own
  for (let el = button; el && el !== document.body; el = parentOf(el)) {
    const over = ['fixed', 'sticky'].includes(getComputedStyle(el).position) || el.matches('dialog, [role="dialog"], [role="alertdialog"], [aria-modal="true"]');
    if (over && ABOUT.test(el.innerText || el.shadowRoot?.textContent || '')) return true;
  }
  return false;
}

function refusal() {
  const roots = rootsOf(document);
  for (const root of roots) for (const el of root.querySelectorAll(KNOWN)) if (seen(el)) return el;
  for (const root of roots) for (const el of root.querySelectorAll(BUTTONS)) {
    if (REFUSES.test(wordsOf(el)) && !leaves(el) && seen(el) && inNotice(el)) return el;
  }
  return null;
}

let pressed = 0;
const looking = setInterval(() => {
  const el = document.body && refusal();
  if (!el) return;
  el.click();
  pressed += 1;
  if (pressed >= MOST) clearInterval(looking);
}, 500);
