# Tasks

Builds on `box-hosted-pages` (ndipatri/tvBox#129): merge `main` into this branch once that is merged.

## 1. Tests first

- [x] 1.1 In a new `scheduler/tests/espresso.test.js` (the existing `test()` helper and style), add a helper that starts a real pages server (`startWebsite` with `pagesRoot` in a temporary folder, ports 0, as `website.test.js`'s round-trip test does), makes a page and returns its address and key, and loads `pages/espresso-station/store.js` with `require`. Then add one test per `espresso-sign` scenario, named exactly:
  - the sign's template has no cafe's own names or pictures
  - the phone app saves the first coffee on a new sign
  - a new sign shows its stand-ins, not an error
  - a sign whose coffees can't be read says so
  - the phone app names no other host
  - two signs on one box keep their own keys
  - the phone app saves a new regular coffee (checks the photo's `PUT` came before the JSON's, by the server's order of saves)
  - the phone app saves the cafe's name and picture
  - a save after another phone switched the coffee is refused
  - a save after another phone changed the same grind is refused
  - a save keeps another phone's change to the other coffee
  - the photo a save replaces is removed from the box
  - a photo still named elsewhere is kept
  - another phone's new photo is never removed
  - a change saved while a photo is on its way is kept (added in review)
  - the phone app says why the box refused a save (added in review)
  - the phone app says when its key is wrong
  - the phone app says when it can't reach the box (a closed port)
  - the sign's code opens the phone app at the box's IP
- [x] 1.2 In a new `scheduler/tests/page-copy.test.js`, run `scheduler/page-copy.js` with `child_process.execFile` against the same kind of server, with a temporary folder and the key in its environment. Add one test per `page-copies` scenario, named exactly:
  - copying a page takes every file
  - copying a page that isn't there says so
  - a copy that stops partway leaves nothing (added in review)
  - a file listed outside the page is never written (added in review)
  - a file the box refuses stops the put and is named (added in review)
  - copying into a folder that exists is refused
  - a copy that can't reach the box says so
  - putting a folder on a page saves every file
  - files starting with a dot are left out
  - putting with a wrong key changes nothing
  - putting with no key is refused before sending anything
- [x] 1.3 Add an empty `store.js` (exporting nothing) and an empty `page-copy.js` so the tests load. Run both files in the `tvbox-e2e` image, and confirm every new test fails on an assertion, not a crash or a missing file. Confirm `node openspec/check-scenarios.js espresso-station-on-the-box` reports none missing.

  Result: all 25 failed on an assertion, and check-scenarios reported none missing. Both files share `scheduler/tests/hosted_page.js`, a real website and pages server in a temporary folder.

## 2. The sign as a page

- [x] 2.1 Copy `index.html`, `grind.html`, `grind.webmanifest`, `qr.js` and `icons/` from a fresh clone of espresso-station into `pages/espresso-station/`, with no `cafe.json`, `beans.json` or `photos/`. Verify "the sign's template has no cafe's own names or pictures" passes.
- [x] 2.2 Write `store.js` as design.md describes (`pageOf`, `keyName`, `loadKey`, `saveKey`, `codeAddress`, `readFile`, `photoName`, `saveBeans`, `saveCafe`, `dropReplaced`, and the three error wordings), with no DOM code, working both as a browser script and under `require`. Verify every `espresso.test.js` test except the template and host ones passes.
- [x] 2.3 Change `index.html` to load `store.js` and use `readFile` and `codeAddress`, so a missing file shows the stand-ins. Check it in the emulator with no data files (stand-ins, no "Couldn't read") and with the Mochi Cafe data (as it looks today).
- [x] 2.4 Change `grind.html` to load `store.js`: the key per page (setup text: "the key you were given for this sign", not GitHub), saves through `saveBeans` and `saveCafe` with photos as bytes, the content security policy from design.md, and no GitHub link, wording or 409 message. Verify "the phone app names no other host" passes. Then, in the emulator at phone size in the browser pane: put the key in, change a grind, a coffee with a photo, and the cafe's name and picture; check each reaches the TV; and check the console shows no policy errors.
- [x] 2.5 Add the `qr.js` line, and the line saying the pictures in `docs/` aren't covered, to tvBox's `NOTICE`. Verify `qr.js`'s MIT header is unchanged.

## 3. Copies of a page

- [x] 3.1 Write `scheduler/page-copy.js` as design.md describes (built-ins and global `fetch` only; `save` into a part folder renamed when complete; paths checked; `put` in the order design.md gives, with the dot rule; the wordings and exit codes from the spec). Verify every `page-copy.test.js` test passes, and `node --check` passes.
- [x] 3.2 Add "Copies of a page" to `.claude/skills/tvbox-schedule/SKILL.md`: the two commands, `TVBOX_PAGE_KEY="$(cat ~/tvbox-keys/<box>-<page>.key)"`, backups to a new `~/tvbox-backups/<page>-<date>/`, and that setup doesn't install it on the box. Verify each command in it runs as written against the emulator.

## 4. Skills and README

- [x] 4.1 Write `.claude/skills/espresso-station/SKILL.md` from espresso-station's, for a sign on the box: making the page, its key going straight to `~/tvbox-keys/` (never printed or put in the chat), putting the template, the filter with **Page on this box**, the phone app (on an iPhone, add it to the home screen before putting the key in), updating the sign by putting the template again, backups, and troubleshooting from the page to the TV. Remove every GitHub, Pages and fork step. Verify, by following it against the emulator, that it makes a working sign from nothing.
- [x] 4.2 Write `.claude/skills/mochi-cafe/SKILL.md` from espresso-station's, for the page `mochi-cafe` on tvbox: changing coffees with `store.js`'s rules by hand (`PUT`), or asking the owner to use the phone; backups; never printing the key; no town and no family pictures. Verify it names no GitHub step and no private detail.
- [x] 4.3 Update `README.md`'s cafe section: the sign is a page on the box, changed from a phone on the box's Wi‑Fi, and set up by asking an AI assistant to use the espresso-station skill. Drop the link to espresso-station, and add `docs/images/phone-app.jpg` (copied from espresso-station's `docs/`). Keep it plain, and verify every link and picture in it resolves in the branch.

## 5. Verification

- [x] 5.1 Run every test file (`for f in scheduler/tests/*.test.js; do node "$f" || exit 1; done`, in the `tvbox-e2e` image) and `node --check` on every changed `.js` file, and confirm they pass.
- [x] 5.2 Run `node openspec/check-scenarios.js espresso-station-on-the-box` and confirm every scenario has its test.
- [x] 5.3 Disable check: in a copy, put back the empty `store.js` and `page-copy.js` (not the tests), rerun `espresso.test.js` and `page-copy.test.js`, and confirm each new test fails. List and fix any that pass either way.
  Result: every test failed, except the template's and the "no other host" ones, which need no `store.js` and failed when the policy was weakened, a host was added or a cafe was named. Then 31 single changes to the code (each check, message, clean-up and argument in turn) were each caught; one, a backup written straight into its folder, only after the "stops partway" test was tightened.
- [x] 5.4 Add a table mapping each scenario to its test file, listing a scenario only after its test passed the disable check.

  | Scenario | Test file in `scheduler/tests/` |
  |---|---|
  | the sign's template has no cafe's own names or pictures | `espresso.test.js` |
  | the phone app saves the first coffee on a new sign | `espresso.test.js` |
  | a new sign shows its stand-ins, not an error | `espresso.test.js` |
  | a sign whose coffees can't be read says so | `espresso.test.js` |
  | the phone app names no other host | `espresso.test.js` |
  | two signs on one box keep their own keys | `espresso.test.js` |
  | the phone app saves a new regular coffee | `espresso.test.js` |
  | the phone app saves the cafe's name and picture | `espresso.test.js` |
  | a save after another phone switched the coffee is refused | `espresso.test.js` |
  | a save after another phone changed the same grind is refused | `espresso.test.js` |
  | a save keeps another phone's change to the other coffee | `espresso.test.js` |
  | a change saved while a photo is on its way is kept | `espresso.test.js` |
  | the photo a save replaces is removed from the box | `espresso.test.js` |
  | a photo still named elsewhere is kept | `espresso.test.js` |
  | another phone's new photo is never removed | `espresso.test.js` |
  | the phone app says when its key is wrong | `espresso.test.js` |
  | the phone app says when it can't reach the box | `espresso.test.js` |
  | the phone app says why the box refused a save | `espresso.test.js` |
  | the sign's code opens the phone app at the box's IP | `espresso.test.js` |
  | copying a page takes every file | `page-copy.test.js` |
  | copying a page that isn't there says so | `page-copy.test.js` |
  | copying into a folder that exists is refused | `page-copy.test.js` |
  | a copy that can't reach the box says so | `page-copy.test.js` |
  | a copy that stops partway leaves nothing | `page-copy.test.js` |
  | a file listed outside the page is never written | `page-copy.test.js` |
  | putting a folder on a page saves every file | `page-copy.test.js` |
  | files starting with a dot are left out | `page-copy.test.js` |
  | putting with a wrong key changes nothing | `page-copy.test.js` |
  | putting with no key is refused before sending anything | `page-copy.test.js` |
  | a file the box refuses stops the put and is named | `page-copy.test.js` |

- [x] 5.5 Add "== The espresso sign as a page" to `scheduler/tests/e2e/inside.sh` as design.md describes, run `bash scheduler/tests/e2e/box.e2e.sh`, and confirm every check passes. Record the result line here.
  Result: 175 passed, 0 failed. Run before round 2's fix to `grind.html`'s script, which the rehearsal copies but doesn't run.
- [x] 5.6 Run `openspec validate espresso-station-on-the-box --strict` and fix what it reports.
- [x] 5.7 Implementation review: run the review-orchestrator skill on the whole change against `origin/main` (code, tests, the page, scripts, README, skills and OpenSpec artifacts), asking for the full report. Tell its reviewers the project is Node (built-in modules only), bash, mpv and systemd on a Raspberry Pi, with a browser page for the sign, and a test per scenario. Fix every BLOCKING finding, then rerun the tests (and the rehearsal if a fix touched it). Repeat until none remain, and record each round here.

  **Round 1** (architecture, testing, performance, style):
  - BLOCKING, fixed: a failed "new key" command in both skills replaced the good key file with a blank line.
  - Fixed: another phone's save lost while a photo uploads (`beans.json` is read again after it); requests with no time limit; an old error left on the phone app's screen, and no retry; a slow read showing old values after a save; the cafe section left disabled; a conflict on one coffee dropping the change to the other; a half-finished save not explained; the box's reason not shown; a too-big GIF decoded first; key files misnamed when a box is reached by its number; the order `put` sends files in; wording.
  - Tests added: the two pages' own scripts run against a real page; copies that stop partway; listed paths outside the page; refusals other than the key; a blank grind.
  - Left: `page-copy.js` keeps its dash, like the repo's other commands (`check-scenarios.js`, `make-cards.js`); the sign's empty wrapper elements stay, as its look isn't changing here.

  **Round 2** (architecture, on the fixes): nothing blocking. Fixed, with a test: the phone app could stop retrying if a save or a picture overtook a failed read.

## Workflow follow-up

- After `box-hosted-pages` is merged: on tvbox, `ssh -t ndipatri@10.0.0.25 'cd ~/tvBox && git pull && sudo bash scheduler/setup.sh'` (the user types the password). Check the website's status line and that the log's first lines include `Pages: http://tvbox.local:8090/`. This change itself needs no setup rerun.
- After this change is merged, move Mochi Cafe from the Mac on the home Wi‑Fi, following design.md's steps 1–7: the starting folder, the page and its key file, putting the template and the data, the filter, checks on the TV and a phone, the phone app, and a backup.
- Box-only checks: the sign on the real TV (with Cabin Sketch, and without when the box is offline); the QR code scanned by an iPhone and an Android phone; Add to Home Screen on both, with the key put in afterwards.
- The owner deletes the GitHub key the old phone app used.
- Only after the user confirms once more: the owner deletes `ndipatri/espresso-station`. Then remove the `cafe-fresh` scratch clone.
- Archive the change once the sign has run from the box for a while.
