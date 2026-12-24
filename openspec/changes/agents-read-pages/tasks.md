# Tasks

## 1. Failing tests first

- [ ] 1.1 `hosted-pages` scenarios in `pages.test.js`, `agent-tools` in `mcp.test.js`. Verify each fails before the code, and `node openspec/check-scenarios.js agents-read-pages` finds them all.

## 2. Build it

- [ ] 2.1 `pages.read` and `GET /api/pages/read`. Verify `pages.test.js` passes.
- [ ] 2.2 `read_page`, and what names it. Verify `mcp.test.js` passes.
- [ ] 2.3 The guides, and a rehearsal check. Verify `agents.test.js` passes.

## 3. Verification

- [ ] 3.1 All tests, `openspec validate --strict`, and the rehearsal.
- [ ] 3.2 On the emulator, an agent with only the box's tools is asked what a grind is, then to change it. Verify it answers right and changes it with no refused call.
- [ ] 3.3 An independent review.
