## Why

A web page can carry its own QR code, for example a cafe sign whose code opens the phone page that changes it. The box's own QR code (its address, bottom-right) is drawn on top and covers or competes with it. Switching the box's code off under TV would remove it from everything else in the same filter too, such as the videos and photos that take turns with the page, where it is still wanted.

## What Changes

- **A website in a filter can hide the box's QR code while its page is on screen.** A new tick on each website row, "Hide the box's QR code while this page shows", off by default.
- **The code comes back for everything else.** When the next item that isn't such a page starts, the box's code is drawn again straight away.
- **Saved with the website** as `"hideAddressCode": true`, so it also works in GitHub filters.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `website-filters`: a website may hide the box's address code; the filter editor has a tick for it, and a filter's row says so.
- `box-player`: the address code is taken down while a page that hides it is on screen, and drawn again for the next item.

## Assumed product decisions

- **Per website, not per filter or per box.** Only the page that has its own code needs the box's out of the way; other websites in the same filter, and everything else, keep it.
- **Nothing site-specific in tvBox.** It is an ordinary setting any website can use.
- **Hidden if any filter playing hides it.** When two filters playing together name the same page, one tick is enough.
- **The box-wide switch under TV is unchanged.** Off still means no code anywhere.

## Impact

- **Code:** `scheduler/logic.js` (checking and reading websites), `scheduler/website.js` (the editor and a filter's row), `scheduler/player.js` (the address code).
- **Tests:** `scheduler.test.js`, `website.test.js`, `player.test.js`.
- **Docs:** README (Websites), the tvbox-schedule skill.
- **Boxes:** needs an update (setup, with sudo) on each box. A box not yet updated ignores the setting and keeps its code up.
