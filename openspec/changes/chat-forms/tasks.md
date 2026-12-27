# Tasks

## 1. Failing tests first

- [ ] 1.1 `form.test.js`, new: what a form may be made of, its checks, number fields, and what fits an answer.
- [ ] 1.2 The other `box-chat` scenarios in `chat.test.js`, the photos and the page's drawing among them, and the changed ones: the tools the AI is given, the first model, what the setup page says.
- [ ] 1.3 The `hosted-pages` scenarios in `pages.test.js` and `website.test.js`; the `agent-tools` ones in `mcp.test.js`; the sign and its design in `espresso.test.js`; the new files in `setup.test.js`.
- [ ] 1.4 Run them. Verify each new test fails on an assertion, and that `node openspec/check-scenarios.js chat-forms` finds none missing.

## 2. Pages

- [ ] 2.1 `pages/designs.json`, and `POST /api/pages` with a design. Setup and sync count and copy `pages/`. Verify `pages.test.js`, `espresso.test.js` and `setup.test.js` pass.
- [ ] 2.2 `POST /api/pages/picture`, and the picture maker's sizes. Verify `website.test.js` and `small_picture.test.js` pass.
- [ ] 2.3 `GET /api/pages/look`. Verify `website.test.js` passes.
- [ ] 2.4 `make_page` with a design, `put_picture`, `see_page` and the designs in `list_pages`. Verify `mcp.test.js` passes.

## 3. Forms

- [ ] 3.1 `form.js` and `chat-form.js`. Verify `form.test.js` passes, and that the messages fit A2UI 1.0's own schemas, checked once outside the repo.
- [ ] 3.2 `show_form` in the chat's loop, its addresses, and the photos. Verify `chat.test.js` passes.
- [ ] 3.3 The page draws forms, keeps what was typed, and sends photos. Verify `chat.test.js` passes, and look at a cafe form at phone size on a practice box.
- [ ] 3.4 The rules the AI is told, Opus first with more room, and what the setup page says is sent.
- [ ] 3.5 The README in plain words; the `espresso-station`, `mochi-cafe`, `tvbox-use` and `tvbox-schedule` guides. Verify `agents.test.js` passes.

## 4. Verification

- [ ] 4.1 Every test file, and `node --check` on every changed file.
- [ ] 4.2 `node openspec/check-scenarios.js chat-forms`.
- [ ] 4.3 Take the code back out, not the tests, and see each new test fail. Then add the table of scenarios and their tests here.
- [ ] 4.4 New checks in the rehearsal (see the design), and run it. Record its result.
- [ ] 4.5 `openspec validate chat-forms --strict`.
- [ ] 4.6 The trial with Opus and a real key on a practice box, only after the owner's yes to its cost. The owner puts in the key. Record what each request did and cost, and put the cost on the setup page and in the README.
- [ ] 4.7 The implementation review, until nothing is blocking.

## Workflow follow-up

- After the merge, the owner runs setup on both boxes, then looks at the log and the visitor page.
- On the cafe's box: pick Opus in the chat's **Settings** if it isn't picked.
- On the real phone: make a cafe screen with photos from the camera, and change one coffee on it. Note how long `see_page` takes while a video plays.
