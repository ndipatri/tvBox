# Tasks

## 1. Failing tests first

- [x] 1.1 A test for each scenario, in `pages.test.js`, `mcp.test.js` and `espresso.test.js`. Verify each fails before the code where it can, and `node openspec/check-scenarios.js pages-say-what-they-are` finds them all.

## 2. Build it

- [x] 2.1 `about` in `pages.js`. Verify `pages.test.js` passes.
- [x] 2.2 The introduction and `list_pages` in `mcp.js`. Verify `mcp.test.js` passes.
- [x] 2.3 The sign's line. Verify `espresso.test.js` passes.
- [x] 2.4 The guides, and a check in the rehearsal. Verify `agents.test.js` passes.

## 3. Verification

- [ ] 3.1 All tests, `openspec validate --strict`, and the rehearsal on the final code.
- [ ] 3.2 On the emulator, ask Claude Code "Set decaf grind to 6.5", the words that failed. Verify it changes the sign with `change_page_data`.
- [ ] 3.3 An independent review.
