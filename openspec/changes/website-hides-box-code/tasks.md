## 1. Reading and checking websites

- [x] 1.1 In `logic.js`, accept `hideAddressCode` on a website only as `true` (or left out) in `websiteError()`, keep it in `websitesOf()`, and have `sitesOf()` mark a site as hiding when any filter playing hides it. Verify: `node --test scheduler/tests/scheduler.test.js`, with new tests `a website that hides the address code is kept` and `a website's hide setting is true or left out` (the box part).

## 2. The filter editor

- [x] 2.1 In `website.js`, add the tick "Hide the box's QR code while this page shows" to each website row (unticked for a new row), save it from `sitesFrom()` and keep it in `tidyFilter()` as `hideAddressCode: true` only when ticked, refuse anything else through the shared check, and add `, without the box's QR code` to the website in a filter's row. Verify: `node --test scheduler/tests/website.test.js`, with new tests `the page saves a website that hides the address code` and the website part of `a website's hide setting is true or left out`.

## 3. The address code

- [x] 3.1 In `player.js`, when `followCode()` sees a new current entry whose file is the picture of a site that hides the code, call `hideCode()`; when the next entry isn't one, draw it again as now. Verify: `node --test scheduler/tests/player.test.js`, with new tests `the address code steps aside for a page that hides it`, `a page that doesn't hide the address code keeps it` and `a page shown with another filter that hides it`, and the existing address code tests still passing.

## 4. Words

- [x] 4.1 README (Websites, and the paragraph about the QR code): one plain sentence each on the tick. tvbox-schedule skill: the `hideAddressCode` field in a filter's websites. Verify: read both; `node --test scheduler/tests/specs.test.js` still passes.

## 5. Checking it all

- [x] 5.1 All unit tests (`node --test scheduler/tests/`), `node openspec/check-scenarios.js` and `openspec validate website-hides-box-code` pass on Linux in `tvbox-e2e:latest`. Verify: their output.
- [x] 5.2 The rehearsal `bash scheduler/tests/e2e/box.e2e.sh` passes (run in the background). Verify: its summary, 0 failed.
- [x] 5.3 On the emulator, a filter of an upload and a website with the tick: the TV picture on 8081 shows the code over the upload and not over the page, then over the upload again. Verify: screenshots of each.

## Workflow follow-up

- Open the PR with `gh api`; merge on the user's OK.
- Run setup on tvbox and tvbox2 (the user types the sudo password).
- On tvbox, tick the setting for the Mochi Cafe filter's website once the sign has its own QR code (Espresso Station).
- Archive the change once it's on the boxes.
