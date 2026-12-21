## 1. Tests first

- [x] 1.1 Tests in `scheduler/tests/player.test.js`: "a website whose first picture fails is tried again within a minute" (`webBox(60)`, `pageFails`, moving `b.now`); after the review, "a website with no picture is tried again a minute after the failed load ended" (a webshot that fails when told) and "a website whose picture fails after the TV is turned keeps its old picture"
- [x] 1.2 Run it: it fails on an assertion ("loaded again a minute later, not after 60 minutes"), not a crash; `node openspec/check-scenarios.js retry-missing-picture` reports no missing tests

## 2. The retry (player.js)

- [x] 2.1 `takePicture` records `st.tried.ended`; `keepSitePictures`'s `dueAt` gives a site with no picture `tried.ended + MISSING_RETRY_MS` (verified by the new test passing, and the two existing failure tests still passing)
- [x] 2.2 Comments over the Websites section and `keepSitePictures`; the tvbox-schedule skill's "Websites in filters" (README unchanged: nothing the person sees or types changes)

## 3. Verification

- [x] 3.1 Every test file passes (`cards.test.js` with the yaml venv on PATH; `sync.test.js` fails on the Mac only, which has no `flock`), and `node --check scheduler/player.js`
- [x] 3.2 `node openspec/check-scenarios.js retry-missing-picture`: all 272 scenarios have a test of the same name
- [x] 3.3 Disable check: with `player.js` from origin/main, the first new test fails; counting from `t.at` instead of `t.ended` fails "…a minute after the failed load ended"; counting an old-shape picture as missing fails "…after the TV is turned keeps its old picture"; restored, 80 passed
- [x] 3.4 Scenario table

  | Scenario | Test file |
  |---|---|
  | a website whose first picture fails is tried again within a minute | `scheduler/tests/player.test.js` |
  | a website with no picture is tried again a minute after the failed load ended | `scheduler/tests/player.test.js` |
  | a website whose picture fails after the TV is turned keeps its old picture | `scheduler/tests/player.test.js` |

- [x] 3.5 Rehearsal: no new check (a failed first load can't be made on demand; design.md); on the existing tvbox-e2e image: 121 passed, 0 failed (rerun after the review fixes: 121 passed, 0 failed)
- [x] 3.6 `openspec validate retry-missing-picture --strict` (valid)
- [x] 3.7 Implementation review: `review-orchestrator`, full report, on the whole change against `origin/main`. Round 1: no BLOCKING findings from architecture, testing, performance or style; the warnings taken are listed in design.md's Design review (two new scenarios and tests, comments, the risk of several failing sites); every test file rerun: player 80 passed

## Workflow follow-up

- Archive `sites-in-the-mix` in this PR (done: `2026-12-07-sites-in-the-mix`).
- After the merge, on each box: `cd ~/tvBox && git pull && sudo bash scheduler/setup.sh`; check the website's status line, the first lines of `~/video-scheduler/scheduler.log`, and that ABC News still shows its page.
