# Tasks

## 1. Tests first

- [x] 1.1 Create `scheduler/tests/pages.test.js`, loading `scheduler/pages.js` with a temporary root, fixed `hostname` `tvbox`, `readAddress` `10.0.0.25`, a fake `freeBytes` and log. Add one test per pages-server scenario, named exactly:
  - "a page's files are served"
  - "a page's address without its last slash is sent to it"
  - "no other site may write to a page"
  - "a file a page doesn't have is not found"
  - "the pages server doesn't answer for the box"
  - "a key holder saves a file to a page"
  - "a save without the page's key is refused"
  - "a save that stops partway leaves the old file"
  - "a path out of the page is refused" (raw URLs passed to `route`)
  - "a key holder removes a file from a page"
  - "a removal without the page's key is refused"
  - "a page's files are listed"
  - "a file over 20 MB is refused"
  - "a save that would leave under 2 GB free is refused" (both checking that the fake stream is never read)
- [x] 1.2 In `scheduler/tests/website.test.js`, add one test per website scenario, named exactly:
  - "making a page gives its key once"
  - "a page name already in use is refused"
  - "a bad page name is refused"
  - "a new key replaces the old one"
  - "the website lists the box's pages"
  - "the website removes a page"
  - "a hosted page's request to the box is refused"
  - "the box's own page and curl still change the box"
  - "a hosted page's upload is refused" (starts `startWebsite` on port 0 and posts to it)
  - "the box's page lists its pages", "the box's page says when there are no pages", "picking a page on the box fills in its address" and "the editor has no page list when the box has no pages" (through the existing page-script harness)
- [x] 1.3 In `scheduler/tests/player.test.js`, add one test per player scenario, named exactly (including "a changed page whose picture fails is tried again a minute later"). Extend the player's test loader with `hostname`, `readAddress` and `pageChanged` if it lacks them.
  - "the box opens its own page by its IP"
  - "the box with no IP opens its own page on itself"
  - "another site's address is left as it is" (each checking the address the fake webshot is given)
  - "saving to a page on the box takes its picture again"
  - "saving to another page leaves a website's refresh alone" (fake clock)
- [x] 1.4 Add an empty `scheduler/pages.js` exporting `createPages` that throws "not yet", so the tests load. Run all three test files and confirm each new test fails on an assertion or that "not yet", not on a missing module or a typo. Confirm `node openspec/check-scenarios.js box-hosted-pages` reports no missing tests.

## 2. Pages module

- [x] 2.1 Add `box.pagesPort: 8090` and `pages: { maxFileBytes: 20 MB, keepFreeBytes: 2 GB }` to `scheduler/config.js`. Verify with `node -e` printing them.
- [x] 2.2 In `scheduler/pages.js`, add the name rule, `make`, `newKey`, `remove` and `list`. Keys are random base64url, and only their sha256 is kept in `pages/.keys.json`, written by temp file and rename. Log `Pages: made / new key for / removed <name>`. Verify the pages tests for keys and the list pass.
- [x] 2.3 Add `route(method, rawUrl, headers)`, covering: the path rule on the decoded parts, serving with the type table plus `no-store` and `nosniff`, the `/cafe` → `/cafe/` redirect, 405 for `OPTIONS` with no `Access-Control-*` headers, `.files`, the key check with `timingSafeEqual`, and the room and size checks before any body. Verify every serving, path and room test in `pages.test.js` passes.
- [x] 2.4 Add `receive` (a dot-named part file, renamed when complete and deleted if cut off) and the DELETE pruning up to the page folder. `clearLeftovers` walks nested folders. `changed(name)` is called after each finished write or removal. Verify the save, removal and "stops partway" tests pass.

## 3. Website and server

- [x] 3.1 In `scheduler/website.js`, export `refusedOrigin(method, headers, webPort)`, an allowlist of the website's own port with `null` refused. Run it at the top of `handle` and first in `startWebsite`'s request callback. Verify the three Origin tests and the upload test pass, and the rest of `website.test.js` still passes.
- [x] 3.2 Add the `/api/pages` routes (list, make, new key, remove) through `createPages`. `createWebsite` takes `hostname` (default `os.hostname()`) and uses `readAddress` for IP addresses. Verify the website page-API tests pass.
- [x] 3.3 Start the pages server in `startWebsite` on `config.box.pagesPort`, using `route`/`receive` with streamed PUT bodies. A failure to listen is only logged (`ERROR: Pages on port 8090: …`), and listening logs `Pages: http://<box>.local:8090/`. Verify by hand with `node -e` against a temporary root: PUT, then GET with curl.
- [x] 3.4 Add the Pages section to the box's page (IP link, size, New key showing the key once, Remove, both asking for the key, `No pages on this box.`). In the filter editor, add the Page on this box `<select>`, hidden when the box has no pages. Verify the four page-script tests pass, and check the page at phone size in the emulator.
- [x] 3.5 Update the README with a short plain paragraph on pages and the Pages section. Update the tvbox-schedule skill with the page API (make, PUT/DELETE with `X-Page-Key`, `.files`), the shared-origin warning, and that keys go in a header only. Verify the skill's curl examples work against the emulator.

## 4. Player

- [x] 4.1 In `scheduler/player.js`, swap the box's own `.local` host for its current IP (or `127.0.0.1`) before calling `options.webshot` (`takePagePicture`, which checks the site with `checkSite` at that same address). Pass `hostname` and `readAddress` in through `createPlayer`. Verify the three address tests pass.
- [x] 4.2 Add `player.pageChanged(name)` and the "changed since tried, then 5 s quiet" due rule for sites on port 8090 of the box's name, IP or `127.0.0.1`. Wire `changed: player.pageChanged` in `main()`. Verify both refresh tests pass and the existing refresh tests still pass.
- [x] 4.3 In `scheduler/tests/e2e/emulate.sh`, add `--hostname tvbox` and `-p 8090:8090`. Verify the emulator starts and `http://localhost:8090/<page>/` serves a page made with curl.

## 5. Verification

- [x] 5.1 Run every test file (`for f in scheduler/tests/*.test.js; do node "$f" || exit 1; done`, in the `tvbox-e2e` image) and `node --check` on every changed `.js` file. Confirm they all pass.
- [x] 5.2 Run `node openspec/check-scenarios.js box-hosted-pages` and confirm every scenario has its test.
- [x] 5.3 Disable check: temporarily revert the changed code (not the tests), rerun only this change's tests, and confirm each fails. Then restore the code. List and fix any test that passes either way.
- [x] 5.4 Add a table below mapping each scenario to its test file, listing only scenarios whose tests passed the disable check.
- [x] 5.5 Add to `scheduler/tests/e2e/inside.sh`, reading `hostname` for the expected addresses:
  - make a page;
  - PUT `index.html` with its key on 8090, then GET it back;
  - play a website filter of its address, and check that a picture appears in `/run/tvbox/web/` and the log says `showing http://<box>.local:8090/<name>/`;
  - check that a `POST /api/filters` with a page's Origin gets 403.

  Run `bash scheduler/tests/e2e/box.e2e.sh` and record the `N passed, 0 failed` line here.
- [x] 5.6 Run `openspec validate box-hosted-pages --strict` and fix what it reports.
- [x] 5.7 Implementation review: run the review-orchestrator skill on the whole change against `origin/main` (code, tests, scripts, page, README, skill and OpenSpec artifacts), asking for the full report. Tell its reviewers the project is Node (built-in modules only), bash, mpv and systemd on a Raspberry Pi, with a test per scenario. Fix every BLOCKING finding, then rerun the tests (and the rehearsal if a fix touched it). Repeat until none remain, and record each round here.

### Scenario tests

Each failed with the code reverted (task 5.3). Two first passed either way, since they guard behaviour that was already there ("the box's own page and curl still change the box", "another site's address is left as it is"); each now also checks the hosted-page case beside it.

| Scenario | Test |
|---|---|
| making a page gives its key once | `scheduler/tests/website.test.js` |
| a page name already in use is refused | `scheduler/tests/website.test.js` |
| a bad page name is refused | `scheduler/tests/website.test.js` |
| a page's files are served | `scheduler/tests/pages.test.js` |
| a page's address without its last slash is sent to it | `scheduler/tests/pages.test.js` |
| no other site may write to a page | `scheduler/tests/pages.test.js` |
| a file a page doesn't have is not found | `scheduler/tests/pages.test.js` |
| the pages server doesn't answer for the box | `scheduler/tests/pages.test.js` |
| a key holder saves a file to a page | `scheduler/tests/pages.test.js` |
| a save without the page's key is refused | `scheduler/tests/pages.test.js` |
| a save that stops partway leaves the old file | `scheduler/tests/pages.test.js` |
| a path out of the page is refused | `scheduler/tests/pages.test.js` |
| a key holder removes a file from a page | `scheduler/tests/pages.test.js` |
| a removal without the page's key is refused | `scheduler/tests/pages.test.js` |
| a page's files are listed | `scheduler/tests/pages.test.js` |
| a file over 20 MB is refused | `scheduler/tests/pages.test.js` |
| a save that would leave under 2 GB free is refused | `scheduler/tests/pages.test.js` |
| a new key replaces the old one | `scheduler/tests/website.test.js` |
| a new key is refused without the page's key | `scheduler/tests/website.test.js` |
| a save under way when the key is replaced is refused | `scheduler/tests/pages.test.js` |
| a lost key is replaced on the box | `scheduler/tests/pages.test.js` |
| the website lists the box's pages | `scheduler/tests/website.test.js` |
| the website removes a page | `scheduler/tests/website.test.js` |
| a page isn't removed without its key | `scheduler/tests/website.test.js` |
| the box's page lists its pages | `scheduler/tests/website.test.js` |
| the box's page says when there are no pages | `scheduler/tests/website.test.js` |
| the box's website can't be framed | `scheduler/tests/website.test.js` |
| a hosted page's request to the box is refused | `scheduler/tests/website.test.js` |
| a hosted page's upload is refused | `scheduler/tests/website.test.js` |
| the box's own page and curl still change the box | `scheduler/tests/website.test.js` |
| picking a page on the box fills in its address | `scheduler/tests/website.test.js` |
| the editor has no page list when the box has no pages | `scheduler/tests/website.test.js` |
| the box opens its own page by its IP | `scheduler/tests/player.test.js` |
| the box with no IP opens its own page on itself | `scheduler/tests/player.test.js` |
| another site's address is left as it is | `scheduler/tests/player.test.js` |
| saving to a page on the box takes its picture again | `scheduler/tests/player.test.js` |
| a changed page whose picture fails is tried again a minute later | `scheduler/tests/player.test.js` |
| saving to another page leaves a website's refresh alone | `scheduler/tests/player.test.js` |

**Results.**
- Tests: every file in `scheduler/tests/` passes; all 421 scenarios have a test of the same name. Each new test failed on the code before this change (the two added in round 2 were checked the same way).
- Rehearsal (`box.e2e.sh`): 169 passed, 0 failed. An earlier run had one failure (a save reaching the TV) with the box logging nothing for 10 minutes; it passed on the emulator and on the next full run, and the check now prints what the TV shows if it fails.
- `openspec validate box-hosted-pages --strict`: valid.
- Review round 1 (architecture, testing, performance, style): blocking findings were the key's protection (New key and Remove now need the key; a lost key is replaced on the box), the Origin wording, and two tests that didn't run the page's own code. All fixed, with the warnings (framing, streaming, start-up sweep, key file, key checked again, retry after a failed picture, logged write failures).
- Review round 2: one blocking finding (a write failure over a real connection was blamed on the sender and not logged), fixed with an HTTP test on `/dev/full`; plus a delete/save race and the served length, both fixed. No blocking findings remain.

## Workflow follow-up

- After the PR is merged, on each box: `ssh -t <user>@<box> 'cd ~/tvBox && sudo bash scheduler/setup.sh'`. Then check that the log's first lines include `Pages: http://<box>.local:8090/`, that `/api/pages` answers `[]`, and that the website shows `No pages on this box.`
- Box-only check: from a phone on the Wi‑Fi (an Android one if possible), make a page with curl and open its IP link from the Pages list.
- Box-only check: play a filter showing the page, then `PUT` a change. The TV should update within a minute (5 s quiet, then Chromium's 10–40 s).
- Follow-up in the espresso-station repo (its own change): its skill writes the cafe page to a box with this API, and its phone page saves to the box with the page key instead of to GitHub.
