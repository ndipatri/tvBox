# Tasks

## 1. Failing tests first

- [x] 1.1 `hosted-pages` scenarios in `pages.test.js`, `agent-tools` in `mcp.test.js`. Verify each fails before the code, and `node openspec/check-scenarios.js agents-read-pages` finds them all.

## 2. Build it

- [x] 2.1 `pages.read` and `GET /api/pages/read`. Verify `pages.test.js` passes.
- [x] 2.2 `read_page`, and what names it. Verify `mcp.test.js` passes.
- [x] 2.3 The guides, and a rehearsal check. Verify `agents.test.js` passes.

## 3. Verification

- [x] 3.1 All tests, `openspec validate --strict`, and the rehearsal.
- [x] 3.2 On the emulator, an agent with only the box's tools is asked what a grind is, then to change it. Verify it answers right and changes it with no refused call.
- [x] 3.3 An independent review.

## Results

- **1.1:** the new tests failed before the code, as did three older ones that name every tool or what `list_pages` says.
- **3.1:** all 20 test files pass, and the rehearsal on the final code: 192 passed, 0 failed.
- **3.2:** on a throwaway box with a copy of the sign, an agent with only the box's tools was asked "What's the decaf grind?", and to change each grind and a dinner on a plain page. It read the file and was right each time, with no refused call. Two of the changes were sent at once, and neither undid the other. It also read a 47 KB file and changed one of its 1,297 items.
- **3.3:** no BLOCKING; 3 WARNING and 5 SUGGESTION, all fixed: agents were steered away from the `ETag` a whole-file save needs, a scenario naming the read-only tools was left out, and a refused file's address wasn't given.
