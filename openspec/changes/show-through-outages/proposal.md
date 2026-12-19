## Why

The home network drops out now and then (tvbox2 was off it all evening on 18 Dec 2026, and played on). The person wants the boxes to keep showing pictures through network errors. Checked against that, two things fail:

- A website that only half loads counts as loaded. With `beans.json` or the photos cut off, Chromium still saves a picture and exits 0, so a sign with blank bags and an error line replaces the good one.
- A box that starts with no network (a power cut that takes the router too) stays black until the network sets its clock, even for a pick that needs no clock. Its websites' last pictures, on `/run`, are gone too.

## What Changes

- **A half-loaded page doesn't replace a good picture.** It is tried again a minute later. The same for a site that answers with a refusal or an error. After an hour of nothing better, what it gives is shown.
- **Websites' last good pictures are kept on the card** and shown when a page can't be loaded and there is no picture yet.
- **A box with no network waits 2 minutes for the time**, then goes by its own clock. A pick until cleared plays without waiting.

## Capabilities

### Modified Capabilities

- `website-filters`: half-loaded pages, refusals over a good picture, pictures kept across restarts.
- `box-player`: what plays before the clock is set.

## Assumed product decisions

- **A show at slightly the wrong time beats a black window.** The Pi's own clock starts from the time it last saved, so it is behind by as long as the power was out. Rejected: staying black; a clock battery only (a help, but a part to buy for each box).
- **An hour**, then the half-loaded page or the note is shown: a page may really be like that now, and an old picture shouldn't stay for good.
- **Only pieces from the page's own host count as missing.** Ads and trackers on news sites fail all the time.
- **The kept picture is shown only when the page can't be loaded**, so with the network up an old one never flashes by. It may be up to an hour older than the last one shown.

## Impact

- **Code:** `scheduler/webshot.js`, `player.js`, `logic.js`.
- **Tests:** `webshot.test.js`, `player.test.js`.
- **Docs:** README, the tvbox-schedule skill.
- **Boxes:** needs an update (setup, with sudo) on each box.
- **Archive** after `retry-missing-picture` and `keep-tv-on`.
