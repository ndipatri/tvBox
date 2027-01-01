// What the sign (index.html) reads from its page on the box: beans.json and
// cafe.json. No page code here, so it also runs under Node
// (scheduler/tests/espresso.test.js). The box's chat changes them.
(function (root) {
  'use strict';
  const WAIT = 15000; // for the box, in ms
  const within = (ms) => (AbortSignal.timeout ? { signal: AbortSignal.timeout(ms) } : {}); // not on an older phone

  // The form that changes the sign, in the chat on the box the sign was opened
  // from: by the same name or number, on the website's own port.
  function codeAddress(href) {
    const { protocol, hostname, pathname } = new URL(href);
    return protocol + '//' + hostname + '/chat#edit=' + (pathname.split('/').filter(Boolean)[0] || '');
  }

  // One of the page's JSON files, {} when it isn't there yet. `base` is the
  // page's address, ending in /; `fetch` is the browser's.
  async function readFile(base, name, fetch) {
    const cant = (why) => new Error("Couldn't read " + name + ' (' + why + ').');
    let r, text;
    try {
      r = await fetch(base + name, { cache: 'no-store', ...within(WAIT) });
      text = await r.text();
    } catch (e) { throw cant(e.message); }
    if (r.status === 404) return {};
    if (!r.ok) throw cant('the box answered ' + r.status);
    let data;
    try { data = JSON.parse(text); } catch (e) { throw cant(e.message); }
    if (data === null) return {};
    if (typeof data !== 'object' || Array.isArray(data)) throw cant('it has the wrong shape');
    return data;
  }

  const store = { codeAddress, readFile };
  if (typeof module === 'object' && module.exports) module.exports = store;
  else root.espressoStore = store;
})(this);
