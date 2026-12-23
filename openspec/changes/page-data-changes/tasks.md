# Tasks

## 1. Failing tests first

- [ ] 1.1 `hosted-pages` scenarios in `pages.test.js`, and the address in `website.test.js` or `mcp.test.js`; `agent-tools` in `mcp.test.js`. Verify each fails before the code, and `node openspec/check-scenarios.js page-data-changes` finds them all.

## 2. Build it

- [ ] 2.1 `pages.change` and `POST /api/pages/change`. Verify `pages.test.js` passes.
- [ ] 2.2 `change_page_data`, and `list_pages`. Verify `mcp.test.js` passes.
- [ ] 2.3 The guides. Verify `agents.test.js` passes.

## 3. Verification

- [ ] 3.1 All tests, `openspec validate --strict`, and the rehearsal with the new check.
- [ ] 3.2 On the emulator, ask Claude Code in plain words to change a grind. Verify it uses the tool.
- [ ] 3.3 An independent review.
