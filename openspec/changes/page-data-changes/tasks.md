# Tasks

## 1. Failing tests first

- [x] 1.1 `hosted-pages` scenarios in `pages.test.js`, and the address in `website.test.js` or `mcp.test.js`; `agent-tools` in `mcp.test.js`. Verify each fails before the code, and `node openspec/check-scenarios.js page-data-changes` finds them all.

## 2. Build it

- [x] 2.1 `pages.change` and `POST /api/pages/change`. Verify `pages.test.js` passes.
- [x] 2.1b `ETag`, `If-Match` and `If-None-Match` on the pages server. Verify `pages.test.js` passes.
- [x] 2.1c The phone app's `store.js` saves with it. Verify `espresso.test.js` passes.
- [x] 2.2 `change_page_data`, and `list_pages`. Verify `mcp.test.js` passes.
- [x] 2.3 The guides. Verify `agents.test.js` passes.

## 3. Verification

- [ ] 3.1 All tests, `openspec validate --strict`, and the rehearsal with the new check.
- [x] 3.2 On the emulator, ask Claude Code in plain words to change a grind. Verify it uses the tool.
- [x] 3.3 An independent review.

## Results

- **1.1:** every new test failed before its code. The box's list of tools and "tools that delete are marked" failed too, as they name every tool.
- **3.2:** asked "I want to update the decaf beans to a grind size of 7.5 instead of 7", Claude Code read `beans.json`, then called `change_page_data` with the grind and the coffee's name to check. Only that number changed. Before this change it had rewritten the whole file.
- **3.3:** no BLOCKING; 4 WARNING and 4 SUGGESTION, all fixed: very long numbers elsewhere in the file were rounded, a file could grow past the limit, two guides read wrongly, `null` couldn't be given for `was`, and the same value could be given twice.
