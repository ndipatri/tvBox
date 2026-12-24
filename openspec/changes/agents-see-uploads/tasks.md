# Tasks

## 1. Failing tests first

- [ ] 1.1 `photo-uploads` scenarios in `small_picture.test.js` and `website.test.js`, `agent-tools` in `mcp.test.js`. Verify each fails before the code, and `node openspec/check-scenarios.js agents-see-uploads` finds them all.

## 2. Build it

- [ ] 2.1 `small_picture.js`, `GET /api/uploads/picture`, and setup installs the file. Verify their tests pass.
- [ ] 2.2 `see_uploads`, and what names it. Verify `mcp.test.js` passes.
- [ ] 2.3 The guide, and rehearsal checks with a real photo, a sideways one and a video. Verify `agents.test.js` passes.

## 3. Verification

- [x] 3.1 All tests, `openspec validate --strict`, and the rehearsal.
- [x] 3.2 On the emulator, an agent with only the box's tools is asked which photo is of something. Verify it finds the right one.
- [x] 3.3 An independent review.
- [ ] 3.4 On a real box, after setup: how long a picture takes, and that the TV plays on smoothly meanwhile.
