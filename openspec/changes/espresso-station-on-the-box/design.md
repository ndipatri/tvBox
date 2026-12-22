# Design

## Context

See proposal.md for why. What exists today:

- **espresso-station** (`ndipatri/espresso-station`, GitHub Pages): `index.html` (the poster; it reads `cafe.json` and `beans.json` and shows `photos/`), `grind.html` (the phone app: picks and shrinks photos on a canvas, which also drops where they were taken, then saves through GitHub's contents API with a fine-grained key kept in `localStorage` under `cafe-grind-key`), `qr.js` (Nayuki's QR generator, MIT), `grind.webmanifest`, three icons, `docs/` pictures, two skills, `LICENSE` (Apache 2.0) and `NOTICE`.
- **box-hosted-pages** (ndipatri/tvBox#129): pages on port 8090 at `/<page>/<path>`. `GET` needs no key; `PUT` and `DELETE` need `X-Page-Key`; `GET /<page>/.files` lists `[{ path, bytes }]`. All pages on a box share one origin, and the player retakes a page's picture 5 seconds after it changes.
- tvBox is already Apache 2.0 with a `NOTICE`, and `docs/images/cafe-scene.jpg` is already in tvBox.

## Goals / Non-Goals

**Goals:**
- The phone app behaves as it does today (same screens, same photo handling, same refusal to save over another phone's change), but against its own page on the box.
- The sign's logic that the specs talk about lives in `store.js`, which the page and the Node tests both load, so every scenario is a Node test.
- A backup and a restore that need only the Mac and the Wi‑Fi.

**Non-Goals:**
- No change to `scheduler/website.js`, `player.js`, `pages.js` or `setup.sh`. The box doesn't install the sign; Claude puts it on a page.
- No sign that works away from the box's Wi‑Fi, and no public address.
- No history of old versions. A backup is the history.
- The sign's look doesn't change.

## Decisions

### `pages/espresso-station/` is the template, with no data files
The template is copied from espresso-station as it is, except as noted here, and has no `cafe.json`, `beans.json` or `photos/`. *Why:* the same folder is put on a page to install the sign and again to update it, and neither may touch the owner's data. *Alternative:* data files named `*.example.json` that the skill renames on install. Rejected, because that's one more step to get wrong, and an update could still go wrong.

### `store.js`: the saving logic, in one file both sides load
`store.js` is a plain script that sets `window.espressoStore` in a browser and `module.exports` under Node. It has no DOM code, and it takes `fetch` and the storage it uses as arguments:
- `pageOf(location)` and `keyName(page)` (`tvbox-page-key:<page>`), plus `loadKey(storage, page)` and `saveKey(storage, page, key)`.
- `codeAddress(href)`: `new URL('grind.html', href).href`.
- `readFile(base, name, fetch)`: parsed JSON; `{}` for a 404; throws `Couldn't read <name> (...)` otherwise. Both the sign and the app use it.
- `saveBeans({ base, key, fetch, opened, changes, photos })` and `saveCafe(...)`. Each reads the file afresh and refuses with the existing wording if a coffee it is changing was switched, or a field it is changing differs from `opened` (for the cafe, any field: the position belongs to the picture). That's stricter than today's check of the name alone, so another phone's grind can't be silently overwritten. Then it `PUT`s each new photo's bytes, reads and checks the JSON again (a photo can take a while, and another phone may have saved meanwhile), `PUT`s the JSON, then calls `dropReplaced`.
- `dropReplaced(where, replaced)` (not exported): after the JSON is saved, for each picture name the save replaced (taken from the file as read just before saving), read both JSON files again and `DELETE` that picture only if neither names it. If either file can't be read (other than a 404), nothing is deleted. A failed delete is ignored: a leftover is only wasted space. Only the replaced picture is ever deleted, so another phone's photo that is uploaded but not yet named is safe.
- `photoName(slot, now, ext)`: `<slot>-<yyyy-mm-dd-hh-mm-ss>.<ext>`, as `grind.html`'s `prepare()` makes it today, moved here so a test can give the time.
- Errors: a 403 becomes `This key can't change the sign. Ask for a new one, then put it in again.`; a failed `fetch` becomes `Couldn't reach the box. Is this phone on the same Wi‑Fi?`; anything else shows the box's own reason, or `The box answered <status>. Try again.` Requests give up after 15 seconds, a photo's after 2 minutes, so the app never sits on "Working…".

`grind.html` keeps its UI, canvas and photo code, and calls `store.js` instead of GitHub. Its content security policy becomes `default-src 'none'; style-src 'unsafe-inline'; script-src 'self' 'unsafe-inline'; img-src 'self'; connect-src 'self'; manifest-src 'self'; base-uri 'none'; form-action 'none'` (a new photo is shown as a canvas, so `blob:` isn't needed). `'self'` in `script-src` is what lets `<script src="store.js">` load: without it the app is dead on the phone, which no Node test would see, so the spec checks the policy's text. GitHub's 409 retry message goes, since the box never sends 409 for a save. `index.html` uses `readFile` and `codeAddress`. *Alternative:* tests that pull functions out of `grind.html`'s inline script by name, as `website.test.js` does with its page. Rejected, because the app's saving is spread across closures over its UI state, and a separate file is clearer for both.

*Why not compare-and-swap?* GitHub's `sha` refused a write whose base had changed. Pages have no such check, so two saves in the same second can still race. The app reads afresh just before writing, which leaves a window of well under a second. For one home espresso bar that is acceptable, and the spec's refusal still covers the common case: a phone left open with old coffees.

### Photos are sent as bytes
`PUT photos/<photoName>` with the canvas's `Blob` (`image/jpeg`), or the GIF's own bytes as `image/gif` for a moving cafe picture. A damaged GIF is refused, as today. There's no base64 any more. Names stay to the second, as today, so a new photo never takes an old one's name.

### `scheduler/page-copy.js`: backup and restore over HTTP
It is a Node script (built-ins plus the global `fetch`, Node 18 or later) run on the Mac:
- `save <page address> <folder>`: refuses a folder that exists. `GET .files` first: a 404 says `There's no page <page> on that box.`, a failed request says `Couldn't reach <address>.`; both exit 1 and make nothing. Each listed path is checked again on the Mac (no `..`, no leading `/`, no empty part) before use. Files go into `<folder>.part-<random>` and it is renamed to the folder only when every file has arrived; on any failure the part folder is removed.
- `put <folder> <page address>`: refuses with exit 2 if `TVBOX_PAGE_KEY` is unset. Otherwise it walks the folder, skipping names that start with a dot, files in folders first and `index.html` last (so a put that stops partway doesn't leave the page naming what isn't there), and `PUT`s each file one at a time. It stops at the first refusal (a 403 says `That key can't change the page <page>.`) with exit 1. A wrong key is refused on the first file, so nothing changes.
- The page's name is the last part of the address's path. It knows nothing about cafes.
- It lives in `scheduler/` beside the other tools, but setup doesn't install it on the box: it's for the computer the backup goes to.

*Alternative:* `scp` over SSH. Rejected: it needs the box's password and SSH set up, the files land owned by the wrong user when put back, and it skips the page server's checks.

### Skills
- `.claude/skills/espresso-station/`: setting up someone's sign, rewritten. It covers making the page on the box's website or with `POST /api/pages`, putting the template with `page-copy.js put`, giving the owner the key for the phone app once, adding the filter with **Page on this box**, and backups. The GitHub, Pages and fork steps go.
- `.claude/skills/mochi-cafe/`: this sign. It covers the page `mochi-cafe` on tvbox, changing coffees with `PUT` (or by asking the owner to use the phone), the backup command, and the key rules. It names tvbox and the page, nothing private (no town, no family pictures).
- `tvbox-schedule` gets a short "Copies of a page" note pointing at `page-copy.js`.

### Licensing
tvBox's `NOTICE` gains the `qr.js` line from espresso-station's notice (based on Project Nayuki's library, MIT, notice at the top of the file) and the line saying the pictures in `docs/` are not covered. `qr.js` keeps its header. Cabin Sketch is still loaded from Google Fonts. Since the box may be offline, the sign falls back to its next font, as it does today when the font can't load.

## How each scenario is tested

| Spec | Test file | How |
|---|---|---|
| espresso-sign: template contents, no other host, MIT notice | `scheduler/tests/espresso.test.js` | Reads the files in `pages/espresso-station/` |
| espresso-sign: keys per page, code address | `espresso.test.js` | `require('../../pages/espresso-station/store.js')` with a fake storage object |
| espresso-sign: new sign, saves, refusals, photo removal | `espresso.test.js` | `store.js` against a real pages server: `startWebsite` with `pagesRoot` in a temporary folder, on port 0, as `website.test.js`'s round-trip test does. "Another phone" is a direct `PUT` between `opened` and the save. "Can't reach" uses a closed port |
| page-copies: all | `scheduler/tests/page-copy.test.js` | Runs `page-copy.js` with `child_process.execFile` against the same kind of real pages server; checks its output, exit code and files |

The tests run in the `tvbox-e2e` image like the rest, so `fetch` is there (Node 20).

### Keys and backups never reach the chat or a repo
- When Claude makes a page or a new key, the answer goes straight into a file with `0600` permissions outside every repo (`~/tvbox-keys/<box>-<page>.key`), without being printed. Commands use `TVBOX_PAGE_KEY="$(cat <file>)"`. The owner reads the key from that file to put it in the phone app.
- Backups go to `~/tvbox-backups/<page>-<yyyy-mm-dd-hhmm>/`, a new dated folder each time and outside every repo, so the cafe's own pictures are never committed and each backup is kept.

## Risks / Trade-offs

- [The phone app over plain HTTP] → Android Chrome won't *install* a web app without HTTPS, but **Add to Home screen** still makes an icon that opens it; iPhone's **Add to Home Screen** works as before. The skill says which to use. The key in `localStorage` is reachable by any page on the same box (one origin), as the tvbox-schedule skill already warns.
- [The key travels in plain HTTP on the Wi‑Fi] → The same as any box page. Someone who can watch the home Wi‑Fi could see it, and New key replaces it.
- [One copy on the SD card] → `page-copy.js save` by Claude, suggested after a big change and before an update; the skill says so. Losing the card loses changes since the last backup.
- [Editing only at home] → Accepted by the user before choosing to delete the repo.
- [Deleting the repo can't be undone] → It happens last, only after the sign has run from the box and a backup exists. Claude confirms once more, and the user deletes it.
- [A racing save from two phones] → See `store.js` above; accepted.
- [The template updated but not put on a box] → An existing sign keeps its old code until someone puts the template again. The skills say how, and that doing so never touches the coffees.

## Rehearsal

The change doesn't touch what the rehearsal installs or runs (setup, sync, units, player, website), but the template must work as a page on the real OS, so `scheduler/tests/e2e/inside.sh` gets one section, "== The espresso sign as a page":
- make a page, put `pages/espresso-station/` with `node scheduler/page-copy.js put`, check that `grind.html` and `qr.js` come back byte for byte, and that `.files` has no `beans.json`;
- show it through a filter, and check a picture of it reaches the TV (`/run/tvbox/web/*.png`);
- `page-copy.js save` it to a folder, check that it matches, then remove the page.

## Getting it onto the box

- **First** `box-hosted-pages` (ndipatri/tvBox#129) is merged and installed on tvbox: `ssh -t ndipatri@10.0.0.25 'cd ~/tvBox && git pull && sudo bash scheduler/setup.sh'` (the user types the password), then check the website's status line and that the log's first lines include `Pages: http://tvbox.local:8090/`.
- This change needs no setup rerun: nothing under `scheduler/` that the box runs changes.
- **Moving Mochi Cafe**, from the Mac on the home Wi‑Fi:
  1. Make the starting folder from a fresh clone of espresso-station, outside every repo: its `cafe.json`, `beans.json` and `photos/`. (`page-copy.js` reads only from a box.)
  2. Make the page `mochi-cafe` on tvbox, with its key going straight to `~/tvbox-keys/tvbox-mochi-cafe.key`, never printed or put in the chat.
  3. Put `pages/espresso-station/`, then that folder, on the page.
  4. Edit the filter Mochi Cafe: its website becomes `http://tvbox.local:8090/mochi-cafe/`, refresh 60, hide the box's code still ticked.
  5. Check on the TV (See the TV) and on a phone: the coffees, the name, the picture, and the QR code opening the phone app.
  6. The owner removes the old home-screen icon, opens the new phone app (from the sign's QR code), adds it to the home screen first, and only then puts the page's key in, inside the home-screen app: on an iPhone, the home-screen app may not see a key saved in Safari.
  7. Save a backup with `page-copy.js save` into `~/tvbox-backups/mochi-cafe-<date>/`.
  8. The owner deletes the GitHub key the old app used (GitHub → Settings → Developer settings).
  9. Only after the user confirms once more: the owner deletes `ndipatri/espresso-station`.
- **Box-only checks:** the sign as it looks on the real TV, with or without Cabin Sketch when the box is offline; the QR code scanned by an iPhone and an Android phone; Add to Home Screen on both.

## Design review

A fresh reviewer (review-opsx-design, read-only) checked the proposal, specs and design against the page server and the espresso-station code. No product decision was needed: each finding was settled as below.

- **BLOCKING: the app's content security policy would block `store.js`.** Settled: the policy gets `script-src 'self' 'unsafe-inline'`, and the "names no other host" scenario checks the policy's text, since no Node test runs a browser.
- **BLOCKING: photo names were misdescribed, and the dated name couldn't be tested.** Settled: names stay to the second as today. `photoName(slot, now, ext)` moves into `store.js` with the time given, and the scenario uses `regular-2026-12-21-14-03-22.jpg`. The "overwriting is fine" reasoning is dropped.
- **WARNING: removing unused photos could delete another phone's photo, or the cafe's picture after a bad read.** Settled: only the picture this save replaced is ever deleted, after reading both files again; nothing is deleted if either can't be read. There's a new scenario, "another phone's new photo is never removed".
- **WARNING: the conflict check only compared the coffee's name.** Settled: it also refuses when a field being changed differs, with a new scenario for the grind. GitHub's 409 message goes.
- **WARNING: keys could reach the chat.** Settled: keys go straight to `~/tvbox-keys/…` (0600), never printed, used through `TVBOX_PAGE_KEY="$(cat …)"`.
- **WARNING: no backup location.** Settled: a new dated folder under `~/tvbox-backups/` each time. `page-copy.js` refuses an existing folder, with a new scenario.
- **WARNING: on an iPhone, the key must be put in after adding the app to the home screen.** Settled in the move's step 6 and in the skills.
- **Suggestions taken:** a part folder renamed only when complete; paths checked on the Mac; "no such page" worded apart from "can't reach" (a new scenario); the `Content-Type` for a GIF.
- **Passed:** the QR address via the box's IP, reading files as empty on a 404, testability against a real pages server, `page-copy.js`'s request shape, the browser claims, and the move's ordering.
