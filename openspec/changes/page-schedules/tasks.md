# Tasks

## 1. Make room for it

- [x] 1.1 Archive `mcp-server` with its specs. Verify `node openspec/check-scenarios.js` passes for the main specs and `openspec validate page-schedules --strict` has no refusal for `agent-tools`.

## 2. Failing tests first

- [x] 2.1 `filters`: the box's own filters off, and saves keeping the switch, in `scheduler.test.js` and `website.test.js`.
- [x] 2.2 `hosted-pages`: the filter a page gets, in `website.test.js`, with the changed "making a page gives its addresses" where it is now.
- [x] 2.3 `override-website`: the switch on every filter, answers and page, in `website.test.js`, with a helper that runs the real `drawFilters`. "the page offers turning GitHub filters off" checks exact source and changes too. The test for refusing one not from GitHub is replaced.
- [x] 2.4 `agent-tools`: `switch_filter`, `off` and `make_page`, in `mcp.test.js`.
- [x] 2.5 Run them. Verify each new or changed test fails on an assertion, and `node openspec/check-scenarios.js page-schedules` finds a test for every scenario.

## 3. The switch

- [x] 3.1 `logic.js`: `off` on own filters, and its check. Verify the `filters` scenarios in `scheduler.test.js` pass.
- [x] 3.2 `website.js`: `tidyFilter`, the version without `off`, `was`, a save keeping the switch, and `switchFilter`. Verify their scenarios pass.
- [x] 3.3 The page: the switch on own filters, and `applyEdit` keeping `off`. Verify "the page offers…" and "the page keeps…" pass.

## 4. A page's filter

- [x] 4.1 Move `hostedPage` from `player.js` to `logic.js`. Verify the player tests pass unchanged.
- [x] 4.2 Make the filter in `POST /api/pages`. Verify the `hosted-pages` scenarios pass.

## 5. The agent tools

- [x] 5.1 `switch_filter`, `off` in `save_filter`, and `make_page`'s answer. Verify `mcp.test.js` passes and no `switch_shared_filter` is left in `scheduler/`, `.claude/`, `AGENTS.md` or `README.md`.

## 6. The guides

- [x] 6.1 `espresso-station`: step 4 becomes hours, then turning the filter on; step 3 makes the page with `hideAddressCode`. `mochi-cafe`: how to turn it on and off. Both: how a pick ends while an all-day filter is on.
- [x] 6.2 `tvbox-use` (it is near its 1,500-word limit), `tvbox-schedule` and `README.md`: the switch, and that a new page has a filter. Verify `agents.test.js` passes.

## 7. Verification

- [x] 7.1 Run every test file and `node --check` on each changed `.js` file.
- [x] 7.2 Run `node openspec/check-scenarios.js page-schedules`.
- [x] 7.3 Put the old code back and run the new and changed tests: each fails. Restore the code.
- [x] 7.4 Add a table here of each scenario and its test file.
- [x] 7.5 Add the checks to `inside.sh`, change its `cafe` and `harbor` parts as design.md says, and run `bash scheduler/tests/e2e/box.e2e.sh`. Record the result line.
- [x] 7.6 On the emulator, at phone size: make a page, see its filter off, turn it on, and see it on the TV.
- [x] 7.7 Run `openspec validate page-schedules --strict`.
- [x] 7.8 Independent review of the whole change. Fix every BLOCKING finding and review again until none is left.

## Results

- **7.3:** on the old code each new test fails, but for "off written in a GitHub filter counts for nothing": the old code ignores `off` everywhere, so it only guards against getting this wrong. "the page offers turning GitHub filters off" passes on both too, since that didn't change; it now runs the switch in place of reading its source.
- **7.5:** the rehearsal on the final code: 187 passed, 0 failed.
- **7.6:** on the emulator, making `mochi-cafe` left the TV as it was, with Mochi Cafe at the top, off. Tapped on at phone size, the TV showed the sign. Claude Code turned it off and on again when asked in plain words.
- **7.8:** one independent reviewer covered all four areas. No BLOCKING; 4 WARNING and 4 SUGGESTION, all fixed: a page that moved on during a save could flip a renamed filter's switch, `make_page` didn't say when a shared filter was off, the rehearsal didn't turn the filter off, and the schedule guide contradicted itself.

Scenarios this change adds or changes:

| Scenario | Test file |
|---|---|
| an agent is told when a shared filter that shows the page is off | `mcp.test.js` |
| an agent makes a page and turns its filter on | `mcp.test.js` |
| an agent adds a filter that is off | `mcp.test.js` |
| an agent renames a filter that is off | `mcp.test.js` |
| an agent renaming a filter that is on can't turn it off | `mcp.test.js` |
| an agent turns one of the box's own filters on | `mcp.test.js` |
| a box's own filter turned off doesn't play on its schedule | `scheduler.test.js` |
| off written in a GitHub filter counts for nothing | `scheduler.test.js` |
| a save from before a filter was switched keeps the switch | `website.test.js` |
| a filter renamed while off stays off | `website.test.js` |
| a filter renamed to one just deleted keeps its own switch | `website.test.js` |
| a new filter with the name another just left is not off with it | `website.test.js` |
| an off that isn't true or false is refused | `website.test.js` |
| making a page gives its addresses | `website.test.js` |
| making a page makes its filter, turned off | `website.test.js` |
| a new page's filter turned on plays all day | `website.test.js` |
| a page made to hide the box's QR code | `website.test.js` |
| a page's filter takes a name that is free | `website.test.js` |
| a page made again keeps the filter it had | `website.test.js` |
| a page is made while the filters can't be read | `website.test.js` |
| a filter the box can't use doesn't stop a page's filter | `website.test.js` |
| the website turns one of the box's own filters off and on | `website.test.js` |
| turning on a filter with no days and times says so | `website.test.js` |
| the website refuses to turn off a filter it doesn't have | `website.test.js` |
| the page offers turning the box's own filters off | `website.test.js` |
| the page keeps a filter off when it is edited | `website.test.js` |
| a switch changed during a save stays as it was left | `website.test.js` |
| a filter renamed in a save the page has moved on from keeps its switch | `website.test.js` |

## Workflow follow-up

- Open a PR. Merge only on the owner's OK.
- The owner runs setup on both boxes. Check the status line and the log on each.
- On the cafe box, with the owner's OK: the schedule for Mochi Cafe, off, at the top. The owner turns it on.
- From `mcp-server`: connect Claude Code on the owner's Mac to both boxes, and compare `see_tv` with the real TV. The owner runs the boxes by agent for a while, then `remove-advanced-page` is written.
