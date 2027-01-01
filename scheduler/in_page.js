// What the box does inside a page on the TV (live_page.js puts it there), in
// a world of its own: the page sees neither this nor what it draws, except
// that there is one more, empty, element. Runs in every frame, before the
// page's own scripts.
'use strict';

/* global document, window, HTMLMediaElement, addEventListener, innerWidth, innerHeight, atob, ImageData */
function inPage() {
  const LEAST = 100; // pixels a side: a smaller video doesn't count as playing
  const LONGEST = 600; // seconds: a longer video, or one with no end, has no say in the page's turn
  const waiting = new Set(); // what plays again at the page's turn
  let held = false;

  const hold = (m) => { waiting.add(m); m.pause(); };
  const mediaIn = (root, found = []) => {
    for (const el of root.querySelectorAll('*')) {
      if (el instanceof HTMLMediaElement) found.push(el);
      if (el.shadowRoot) mediaIn(el.shadowRoot, found);
    }
    return found;
  };
  addEventListener('play', (e) => { if (held && e.target instanceof HTMLMediaElement) hold(e.target); }, true);

  const inView = (el) => {
    const r = el.getBoundingClientRect();
    return r.width >= LEAST && r.height >= LEAST && r.right > 0 && r.bottom > 0 && r.left < innerWidth && r.top < innerHeight;
  };

  // ---------- The address code and the strip ----------

  let over = null; // { host, root, key, others }
  const look = (el, styles) => { for (const [name, value] of Object.entries(styles)) el.style.setProperty(name, value, 'important'); return el; };
  const px = (n) => n + 'px';
  const onTop = () => [...document.querySelectorAll(':popover-open, :modal, :fullscreen')].filter((el) => el !== over.host).length;

  function drawCode({ pixels, size, side, margin }) {
    const canvas = look(document.createElement('canvas'), { position: 'fixed', right: px(margin), bottom: px(margin), width: px(side), height: px(side), 'image-rendering': 'pixelated' });
    canvas.width = canvas.height = size;
    const bytes = Uint8ClampedArray.from(atob(pixels), (c) => c.charCodeAt(0)); // B, G, R, A
    for (let i = 0; i < bytes.length; i += 4) [bytes[i], bytes[i + 2]] = [bytes[i + 2], bytes[i]];
    canvas.getContext('2d').putImageData(new ImageData(bytes, size, size), 0, 0);
    return canvas;
  }

  // As mpv draws it: a line's height is the size given, and the letters are as
  // big as fit in that.
  function drawStrip({ lines, size, margin, outline }) {
    const measure = document.createElement('canvas').getContext('2d');
    measure.font = '100px sans-serif';
    const m = measure.measureText('X');
    const letters = size * 100 / (m.fontBoundingBoxAscent + m.fontBoundingBoxDescent);
    const box = look(document.createElement('div'), {
      position: 'fixed', left: px(margin), bottom: px(margin), 'white-space': 'pre', 'text-align': 'left', direction: 'ltr',
      font: letters + 'px/' + px(size) + ' sans-serif', color: '#fff', opacity: '0.5',
      '-webkit-text-stroke': px(outline * 2) + ' #000', 'paint-order': 'stroke fill', 'font-variant-emoji': 'text',
    });
    for (const parts of lines) {
      const line = document.createElement('div');
      for (const { text, colour } of parts) line.append(look(Object.assign(document.createElement('span'), { textContent: text }), { color: colour }));
      box.append(line);
    }
    return box;
  }

  // Whether what is called `key` is up, over all that the page has.
  function isUp(key) {
    if (!over || over.key !== key || !over.host.isConnected || !over.host.matches(':popover-open')) return false;
    const others = onTop();
    if (others > over.others) { over.host.hidePopover(); over.host.showPopover(); }
    over.others = others;
    return true;
  }

  function draw(key, { code, strip }) {
    if (over) over.host.remove();
    const host = document.createElement('div');
    host.popover = 'manual';
    look(host, { all: 'initial', position: 'fixed', inset: '0', width: '100%', height: '100%', margin: '0', padding: '0', border: '0',
      background: 'transparent', overflow: 'hidden', display: 'block', visibility: 'visible', opacity: '1', 'pointer-events': 'none' });
    const root = host.attachShadow({ mode: 'closed' });
    if (code) root.append(drawCode(code));
    if (strip) root.append(drawStrip(strip));
    document.documentElement.append(host);
    host.showPopover();
    over = { host, key, others: 0 };
    over.others = onTop();
    return true;
  }

  window.tvbox = {
    // With `restart`, the videos in view play from their beginning at the next
    // go(), those that have ended too; one the page paused stays paused.
    hold(restart) {
      held = true;
      const media = mediaIn(document);
      media.filter((m) => !m.paused && !m.ended).forEach(hold);
      if (!restart) return;
      for (const m of media) {
        if (m.tagName !== 'VIDEO' || !(waiting.has(m) || m.ended) || !Number.isFinite(m.duration) || !inView(m)) continue;
        m.currentTime = 0;
        waiting.add(m);
      }
    },
    go() {
      held = false;
      for (const m of waiting) m.play().catch(() => {});
      waiting.clear();
    },
    plays: () => mediaIn(document).some((m) => m.tagName === 'VIDEO' && !m.paused && !m.ended && inView(m)),
    // The longest video in view, { seconds, or 0; known: none is still to say }.
    longest() {
      const shown = mediaIn(document).filter((m) => m.tagName === 'VIDEO' && inView(m));
      const lengths = shown.map((m) => m.duration).filter((d) => d > 0 && d <= LONGEST);
      return { seconds: Math.max(0, ...lengths), known: !shown.some((m) => Number.isNaN(m.duration) && !m.error && m.networkState !== m.NETWORK_NO_SOURCE) };
    },
    isUp,
    draw,
  };
}

const WORLD = 'tvbox';

module.exports = { WORLD, SOURCE: '(' + inPage + ')()' };
