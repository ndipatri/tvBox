## 1. Tests

- [x] 1.1 `website.test.js`: one test for each scenario in the table below. The other tests that save filters send the version
- [x] 1.2 Each new test fails on an assertion before its code is written (the one about turning a GitHub filter off passes either way: it keeps the off list out of the version, and fails with it in)

## 2. The website

- [x] 2.1 `GET /api/filters` gives `version`; `POST /api/filters` checks it, refuses (409) and logs, and answers with what it saved
- [x] 2.2 The page keeps the version and sends it, one save at a time, given up after 30 seconds

## 3. Docs

- [x] 3.1 README and the tvbox-schedule skill

## 4. Verification

- [x] 4.1 Every test file passes on the box's Debian; `node --check`
- [x] 4.2 `node openspec/check-scenarios.js refuse-stale-filter-saves`
- [x] 4.3 Disable check: 18 one-line breakages of the code, each caught by a test
- [x] 4.4 The rehearsal, with a refused save in `inside.sh`: 156 passed, 0 failed
- [x] 4.5 `openspec validate refuse-stale-filter-saves --strict`
- [x] 4.6 Implementation review
  - Round 1: 1 BLOCKING (a second change saved during a save was lost), 4 WARNING. Fixed, each with a test.
  - Round 2: no BLOCKING, 4 WARNING, most from sending a lost save again by itself, which was taken out. The 30-second limit was added.
  - Round 3: no BLOCKING, 2 WARNING (a weak test, and docs that promised too much). Fixed. One rare loss accepted, in the proposal.

| Scenario | Test |
| --- | --- |
| the website refuses filters from an out-of-date page | `website.test.js` |
| the website refuses filters from before GitHub's changed | `website.test.js` |
| saving the same filters again is not refused | `website.test.js` |
| turning a GitHub filter off does not make the page out of date | `website.test.js` |
| the page saves with the version it was given | `website.test.js` |
| a change made on the page during a save is kept | `website.test.js` |
| another page saving while a filter is open in the editor is not undone | `website.test.js` |
| a save that gets no answer can be tapped again | `website.test.js` |

## Workflow follow-up

- After the PR is merged, on each box: `cd ~/tvBox && git pull && sudo bash scheduler/setup.sh`, then reload any page still open and check that Save filters works.
