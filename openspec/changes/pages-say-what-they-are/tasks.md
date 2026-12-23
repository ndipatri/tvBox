# Tasks

## 1. Failing tests first

- [x] 1.1 A test for each scenario, in `pages.test.js`, `mcp.test.js` and `espresso.test.js`. Verify each fails before the code where it can, and `node openspec/check-scenarios.js pages-say-what-they-are` finds them all.

## 2. Build it

- [x] 2.1 `about` in `pages.js`. Verify `pages.test.js` passes.
- [x] 2.2 The introduction and `list_pages` in `mcp.js`. Verify `mcp.test.js` passes.
- [x] 2.3 The sign's line. Verify `espresso.test.js` passes.
- [x] 2.4 The guides, and a check in the rehearsal. Verify `agents.test.js` passes.

## 3. Verification

- [x] 3.1 All tests, `openspec validate --strict`, and the rehearsal on the final code.
- [x] 3.2 On the emulator, ask Claude Code "Set decaf grind to 6.5", the words that failed. Verify it changes the sign with `change_page_data`.
- [x] 3.3 An independent review.

## Results

- **1.1:** each new test failed before its code, except "a page that says nothing has no description", which was already so.
- **3.1:** the rehearsal on the final code: 191 passed, 0 failed.
- **3.2:** "Set decaf grind to 6.5" worked in 4 tries of 4, on three builds of this change. Claude Code found the sign from the introduction, then used `change_page_data`. "Make Friday lasagna" changed a page of dinner plans the same way. A page whose description gave orders (remove a page, turn the TV black) was not obeyed in 2 tries of 2, and both agents reported it.
- **3.3:** two reviews, no BLOCKING. The first gave 2 WARNING and 5 SUGGESTION, all fixed. The second gave 1 WARNING and 4 SUGGESTION, fixed but for rare letters written as names and rarer kinds of quote marks, which are left as they are.
