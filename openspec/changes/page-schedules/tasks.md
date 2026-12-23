# Tasks

## 1. Make room for it

- [ ] 1.1 Archive `mcp-server` with its specs. Verify `node openspec/check-scenarios.js` passes for the main specs and `openspec validate page-schedules --strict` has no refusal for `agent-tools`.

## 2. Failing tests first

- [ ] 2.1 `filters`: the box's own filters off, and saves keeping the switch, in `scheduler.test.js` and `website.test.js`.
- [ ] 2.2 `hosted-pages`: the filter a page gets, in `website.test.js`, with the changed "making a page gives its addresses" where it is now.
- [ ] 2.3 `override-website`: the switch on every filter, answers and page, in `website.test.js`, with a helper that runs the real `drawFilters`. "the page offers turning GitHub filters off" checks exact source and changes too. The test for refusing one not from GitHub is replaced.
- [ ] 2.4 `agent-tools`: `switch_filter`, `off` and `make_page`, in `mcp.test.js`.
- [ ] 2.5 Run them. Verify each new or changed test fails on an assertion, and `node openspec/check-scenarios.js page-schedules` finds a test for every scenario.

## 3. The switch

- [ ] 3.1 `logic.js`: `off` on own filters, and its check. Verify the `filters` scenarios in `scheduler.test.js` pass.
- [ ] 3.2 `website.js`: `tidyFilter`, the version without `off`, `was`, a save keeping the switch, and `switchFilter`. Verify their scenarios pass.
- [ ] 3.3 The page: the switch on own filters, and `applyEdit` keeping `off`. Verify "the page offers…" and "the page keeps…" pass.

## 4. A page's filter

- [ ] 4.1 Move `hostedPage` from `player.js` to `logic.js`. Verify the player tests pass unchanged.
- [ ] 4.2 Make the filter in `POST /api/pages`. Verify the `hosted-pages` scenarios pass.

## 5. The agent tools

- [ ] 5.1 `switch_filter`, `off` in `save_filter`, and `make_page`'s answer. Verify `mcp.test.js` passes and no `switch_shared_filter` is left in `scheduler/`, `.claude/`, `AGENTS.md` or `README.md`.

## 6. The guides

- [ ] 6.1 `espresso-station`: step 4 becomes hours, then turning the filter on; step 3 makes the page with `hideAddressCode`. `mochi-cafe`: how to turn it on and off. Both: how a pick ends while an all-day filter is on.
- [ ] 6.2 `tvbox-use` (it is near its 1,500-word limit), `tvbox-schedule` and `README.md`: the switch, and that a new page has a filter. Verify `agents.test.js` passes.

## 7. Verification

- [ ] 7.1 Run every test file and `node --check` on each changed `.js` file.
- [ ] 7.2 Run `node openspec/check-scenarios.js page-schedules`.
- [ ] 7.3 Put the old code back and run the new and changed tests: each fails. Restore the code.
- [ ] 7.4 Add a table here of each scenario and its test file.
- [ ] 7.5 Add the checks to `inside.sh`, change its `cafe` and `harbor` parts as design.md says, and run `bash scheduler/tests/e2e/box.e2e.sh`. Record the result line.
- [ ] 7.6 On the emulator, at phone size: make a page, see its filter off, turn it on, and see it on the TV.
- [ ] 7.7 Run `openspec validate page-schedules --strict`.
- [ ] 7.8 Independent review of the whole change. Fix every BLOCKING finding and review again until none is left.

## Workflow follow-up

- Open a PR. Merge only on the owner's OK.
- The owner runs setup on both boxes. Check the status line and the log on each.
- On the cafe box, with the owner's OK: the schedule for Mochi Cafe, off, at the top. The owner turns it on.
- From `mcp-server`: connect Claude Code on the owner's Mac to both boxes, and compare `see_tv` with the real TV. The owner runs the boxes by agent for a while, then `remove-advanced-page` is written.
