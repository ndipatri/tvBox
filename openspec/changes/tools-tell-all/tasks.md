# Tasks

## 1. Failing tests first

- [ ] 1.1 The scenarios in `mcp.test.js`, `scheduler.test.js` and `sync.test.js`. Verify each fails before the code, and `node openspec/check-scenarios.js tools-tell-all` finds them all.

## 2. Build it

- [ ] 2.1 Overrides with items. Verify `scheduler.test.js` passes.
- [ ] 2.2 `videos.json`, the guide and `github.json` reach the box, and setup notes the software's version. Verify `sync.test.js` and `setup.test.js` pass.
- [ ] 2.3 The tools. Verify `mcp.test.js` passes.
- [ ] 2.4 The README and the guides for agents. Verify `agents.test.js` passes.

## 3. Verification

- [ ] 3.1 All tests, `openspec validate --strict`, and the rehearsal.
- [ ] 3.2 On a practice box, "the Mochi Christmas video" is found by its description and plays by itself.
