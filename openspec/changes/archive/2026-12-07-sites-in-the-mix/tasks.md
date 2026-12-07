# Tasks

## 1. Tests first

- [x] 1.1 `scheduler/tests/scheduler.test.js`: "a filter with tags and websites is usable", "a filter with the old single website is read as one site", "a filter with bad websites is skipped", "a GitHub filter edited to show only websites stays the box's edit" (read side); remove "a website filter is usable", "a filter with both tags and a website is skipped", "a website filter with a bad address or refresh is skipped"
- [x] 1.2 `scheduler/tests/player.test.js`: "a filter's websites take turns with its items", "a website with no picture yet is left out of the round", "a filter of only websites shows each in turn", "a refreshed website's next turn shows the new picture"; adapt the lone-site tests ("a website filter shows its page", "the page is loaded again on its refresh", "turning the TV loads the page at its new shape", "a page that stops loading keeps its last picture", "a page that never loads leaves the screen black", the two note tests) to `websites`, site entries queued `panscan=0,image-display-duration=inf`, and deletion a tick after the swap
- [x] 1.3 `scheduler/tests/website.test.js`: "the website plays a filter with websites together with other picks" (replacing "the website plays a website filter only on its own"), "the website saves a website filter", "the page offers website filters" (rewritten), the save side of "a GitHub filter edited to show only websites stays the box's edit"; `pickWith` with two arguments
- [x] 1.4 Run the tests: each new or changed test fails on an assertion, not a crash; `node openspec/check-scenarios.js sites-in-the-mix` reports no missing tests

## 2. Filters (logic.js)

- [x] 2.1 `filterError` / `compileFilter`: `websites` (at most 10, no address twice, `websiteError` for each), the old `website` read as one site, both refused, tags or websites required; both `isMarker` checks also test `websites`
- [x] 2.2 `sitesOf(playlist)` in place of `websiteOf`: every pick's sites in pick order, each address once, with its filter's name

## 3. The round (logic.js) and pictures (player.js)

- [x] 3.1 `playlistItems`: site entries spaced at ⌈k·n/m⌉, only sites with a picture (old shape kept until the new one arrives); no `none` message for a filter with websites
- [x] 3.2 Keys: `lastQueued` / `nowPlaying` / `resumeAt` by key and index; `nextVideo` by place; "showing <url>" logged on a key change; `siteOfFile`
- [x] 3.3 Player: `keepSitePictures` (one Chromium, most-needed site first, per-site warnings and notes, `oldPictures` deleted once out of mpv's playlist); remove `showPage` / `putUpPicture` / `page`; `refilterNow` by key; `turnFor` skips site pictures; drop all pictures on a filter change
- [x] 3.4 tvbox-schedule skill: the format, the round, the pictures

## 4. The website

- [x] 4.1 `tidyFilter` writes `websites`; `show()` mixes; `choices().websites` goes
- [x] 4.2 The page: tag ticks plus a Websites list (add, remove, address, refresh), `whatItShows`, `pickWith(picks, choice)`
- [x] 4.3 README: making a filter with photos and websites, in plain words

## 5. Verification

- [x] 5.1 Run every test file and `node --check` on every changed `.js` file
- [x] 5.2 `node openspec/check-scenarios.js sites-in-the-mix`: every scenario has its test
- [x] 5.3 Disable check: revert the changed code (not the tests), rerun the new and changed tests, confirm each fails, restore; fix any that pass either way (done in a copy with `logic.js`, `player.js` and `website.js` from origin/main: every new and changed test fails)
- [x] 5.4 Table of scenario → test file, each listed after it passed the disable check

| Scenario | Test file |
|---|---|
| a filter with tags and websites is usable | scheduler.test.js |
| a filter with bad websites is skipped | scheduler.test.js |
| a filter with the old single website is read as one site | scheduler.test.js |
| a GitHub filter edited to show only websites stays the box's edit | scheduler.test.js |
| a filter's websites take turns with its items | player.test.js |
| a filter of only websites shows each in turn | player.test.js |
| a refreshed website's next turn shows the new picture | player.test.js |
| a website with no picture yet is left out of the round | player.test.js |
| the website plays a filter with websites together with other picks | website.test.js |
| a website filter shows its page | player.test.js |
| the page is loaded again on its refresh | player.test.js |
| turning the TV loads the page at its new shape | player.test.js |
| a page that stops loading keeps its last picture | player.test.js |
| a page that never loads leaves the screen black | player.test.js |
| the website saves a website filter | website.test.js |
| the page offers website filters | website.test.js |
| the box takes a picture of a page at the TV's size | webshot.test.js (unchanged) |
- [x] 5.5 Rehearsal: `inside.sh` gets Weather as `upload` plus two sites (magenta, cyan), checking the log's `Weather: showing` for both and red, magenta and cyan frames in turn; run `bash scheduler/tests/e2e/box.e2e.sh` (or the existing image if Docker Hub is unreachable) and record `N passed, 0 failed` (121 passed, 0 failed, on the existing tvbox-e2e image; rerun after the review fixes: 121 passed, 0 failed)
- [x] 5.6 `openspec validate sites-in-the-mix --strict` (valid)
- [x] 5.7 Implementation review: `review-orchestrator` on the whole change against `origin/main`, full report; fix every BLOCKING finding, rerun the tests (and the rehearsal if it is affected), and repeat until none are left; record each round
  - Round 1 (architecture, tests, performance, style). BLOCKING:
    - stale comments in logic.js: fixed;
    - the spacing rule wasn't pinned by a test where rounding up matters: 5/2, 7/3, 1/3 and 0/2 added.
  - Round 1 warnings, all fixed:
    - removing the site on screen resumed from the last queued entry: now from the on-screen one's place;
    - Chromium starved later sites: now the one due longest;
    - an extra mpv call every tick: now only when the queue changed;
    - `filesById` grew without bound: pruned;
    - pictures were deleted before mpv stopped: now after;
    - player state was undeclared: now in `createPlaylist`;
    - `fill()` was nested: now `queueMore`;
    - the GitHub scenario was split across names, and a test was weak: both fixed;
    - new tests for a site taken out, a failing site in a mix, and the `except` error.
  - Suggestions taken: retake a site only when it has no picture at the shape; `/run/tvbox/web` is cleared at start.
  - All tests pass after round 1, and no BLOCKING finding is left.

## Workflow follow-up

- Archive `sites-in-the-mix` in a later PR, once it is on both boxes.
- After the PR is merged, update both boxes: `git pull` in `~/tvBox`, then `sudo bash ~/tvBox/scheduler/setup.sh` (the person types sudo).
- Check the website's status line and the log's first lines after the restart.
- Check that tvbox's CNN filter (old `website` format) still shows ABC News.
- Save a filter with tags and two websites, play it, and see them take turns.
