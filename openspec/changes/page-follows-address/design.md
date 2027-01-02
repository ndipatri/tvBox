## Context

`ownAddress()` in `player.js` swaps the box's name for its IP when a page is loaded, and `changeDueAt()` says when a page is due because its files changed. Nothing looked at the address after that.

## Decisions

- **The player remembers the address of the last load that worked**, and compares it with the one it would give now, at each tick. Another one makes the page due at once, as a change to its files does: also while a video on it plays, as its code leads nowhere until then. A load that fails is tried again after a minute.
- **Without an IP nothing is due.** Else each dropout of the Wi‑Fi would load every page twice, and for a moment show a code that is wrong.
- **For every page the box hosts, not only the cafe sign.** A site's own address doesn't change with the box's, so those are left alone.
- *Turned down:* having the sign ask the box for its address. Each page with a code would need it, and those on a box now would have to be changed.
- *Turned down:* waiting for the network before a page is opened. The TV would be black without one.

## Tests

In `player.test.js`, one for each scenario. The one of a page that plays by itself is the case that was seen: a live page, alone in its playlist, with a video that goes round.
