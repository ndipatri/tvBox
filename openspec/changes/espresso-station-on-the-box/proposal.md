# Proposal

## Why

The cafe sign lives in a second repo, `ndipatri/espresso-station`, as a GitHub Pages site. Anyone who wants one has to copy that repo, turn on Pages and make a GitHub key. Now the box can host pages itself (`box-hosted-pages`), so the sign can live on the box and everything about it can live in tvBox. Then the espresso-station repo can be deleted.

## What Changes

- **A sign ready to put on a box:** tvBox gets `pages/espresso-station/`, a page made of the sign (`index.html`), its phone app (`grind.html`, its manifest and icons), `qr.js` with Project Nayuki's MIT notice, and `store.js`. It has no `cafe.json`, `beans.json` or photos: the sign shows its stand-ins until the owner's first save from the phone, and putting a newer version on a page never touches the owner's coffees. A skill puts it on a box as a hosted page.
- **The phone app saves to the box:** it changes the coffees, grind settings, and the cafe's name and picture with `PUT` to its own page, using the page's key. It no longer talks to GitHub or needs a GitHub key. It still refuses to save over a change another phone made since it opened.
- **Old pictures go:** after a save that replaces a photo, the replaced one is deleted from the page unless something still names it.
- **Copies of a page:** `node scheduler/page-copy.js` copies a whole page from a box into a folder (a backup), and puts a folder on a page (a restore, or the first install of the sign). It runs on the Mac, needs no SSH, and needs the key only to put.
- **Skills:** the `espresso-station` skill (setting up someone's own sign) and the `mochi-cafe` skill (looking after this one) move into tvBox's `.claude/skills/`, rewritten for a page on the box: no GitHub repo, Pages or key.
- **README:** the cafe section says the sign is a page on the box and links to the skill, not to espresso-station. The phone app's picture moves into `docs/images/`.
- **Mochi Cafe moves:** its name, coffees and photos go onto tvbox as the page `mochi-cafe`, and the filter Mochi Cafe shows `http://tvbox.local:8090/mochi-cafe/`. The owner puts the page's key into the phone app, deletes the GitHub key, and then deletes the espresso-station repo themselves.
- **BREAKING for the sign's owner:** the sign and its phone app work only on the box's Wi‑Fi. There's no public address to share any more, and the phone app needs adding to the home screen again.
- Nothing changes in the player, the website or setup. Nothing cafe-specific goes into `scheduler/`, except the copy tool, which knows nothing about cafes.

## Capabilities

### New Capabilities
- `espresso-sign`: the sign and its phone app as a page on a box: what the phone app saves, with what key, which photos it removes, and what it says when it can't save.
- `page-copies`: copying a hosted page from a box into a folder, and putting a folder on a hosted page.

### Modified Capabilities
None. The page server itself is `box-hosted-pages`, which this change builds on and doesn't alter.

## Impact

- **New:** `pages/espresso-station/` (the page and `store.js`, the phone app's saving logic shared with the tests), `scheduler/page-copy.js`, `scheduler/tests/espresso.test.js`, `scheduler/tests/page-copy.test.js`, `.claude/skills/espresso-station/`, `.claude/skills/mochi-cafe/`, `docs/images/phone-app.jpg`.
- **Changed:** `README.md` (the cafe section and its link), `.claude/skills/tvbox-schedule/SKILL.md` (copies of a page), `NOTICE` (qr.js), and `scheduler/tests/e2e/inside.sh` (the template working as a page on the box).
- **Depends on** `box-hosted-pages` (ndipatri/tvBox#129) being merged and installed on tvbox.
- **On tvbox:** a new page `mochi-cafe` and a changed Mochi Cafe filter. No setup rerun beyond the one `box-hosted-pages` needs.
- **Outside tvBox:** the owner deletes their GitHub key for the sign and then the `ndipatri/espresso-station` repo, after one more confirmation. Its GitHub Pages address stops working.

## Product decisions

- **Backup:** a command Claude runs from the Mac (`page-copy.js`), with nothing new in the phone app. (The user's choice.)
- **Old photos:** deleted from the box once nothing names them; a backup keeps older ones. (The user's choice.)
- **Where it works:** only on the box's Wi‑Fi, phone app included. The user was told this before choosing to delete the repo.

## Assumed product decisions

- The live sign's page is called `mochi-cafe` (not `cafe`), so its address says which sign it is.
- The Mochi Cafe filter refreshes every 60 minutes, not every minute. A save from the phone shows within a minute anyway, because the box retakes a page's picture 5 seconds after it changes.
- A filter's existing option to hide the box's QR code stays on for Mochi Cafe, since the sign draws its own.
- `page-copy.js` reads the key from the `TVBOX_PAGE_KEY` environment variable, never from its arguments, so the key doesn't show in the list of running commands.
