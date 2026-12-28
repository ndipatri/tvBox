# Tasks

Each scenario's test has the scenario's name, and is seen to fail on an assertion before the code is written.

## 1. The box puts the buttons on

- [ ] 1.1 Tests for "The box puts the buttons on a list" and "The chat calls things by their names", in `list.test.js` and `chat.test.js`; the scenarios of the requirement that goes lose their tests. Use the very list Haiku sent, with made-up names.
- [ ] 1.2 `list.js`: `of`, `buttonsFor`, `calledOf`; `chat.js`: looking the things up, `FIRST.remove_uploads`, and which item a tap was on. Verify 1.1 passes, and that a list message still fits A2UI 1.0's schemas, checked once outside the repo.

## 2. Play at once

- [ ] 2.1 Tests for "Play from a list always ends", by the scheduler's own override tests and in `chat.test.js`. Then `orSchedule` in `logic.js`, and `playNow` in `website.js`, split from `show()`. Verify they pass, and that every older override test does.
- [ ] 2.2 Tests for "Play on a list is done by the box". Then Play in `tap`, what the AI is told, a full conversation, and `chat-log.js`. Verify they pass.

## 3. Days and times

- [ ] 3.1 Tests for "A form can ask for a time" and "A form can ask for a day of the year". Then `DateTimeInput` and `DayPicker` in `form.js`, `chat-form.js` and `chat-page.js`. Verify they pass, and that a form with a `DateTimeInput` fits A2UI 1.0's schemas.
- [ ] 3.2 Look at both at phone size on a practice box with the stand-in AI: empty, filled in, February, half filled in and reloaded.
- [ ] 3.3 The README in plain words, and the tvbox-schedule guide. Verify `agents.test.js` passes.

## 4. Verification

- [ ] 4.1 Every test file, and `node --check` on every changed file.
- [ ] 4.2 `node openspec/check-scenarios.js chat-taps`.
- [ ] 4.3 Take the code back out, not the tests, and see each new test fail. Then the table of scenarios and their test files here.
- [ ] 4.4 The rehearsal with its new check (see the design). Record its result.
- [ ] 4.5 `openspec validate chat-taps --strict`.
- [ ] 4.6 The trial on a practice box with a real key, with **Haiku first** and then Opus, only after the owner's yes to its cost; the owner puts in the key. Lists of playlists, photos and pages, five times each with Haiku: every item has its buttons. Play, Edit, Delete and Turn off from a list; Edit on a playlist that ends `11-4thu`. Record what each did, its cost and its seconds.
- [ ] 4.7 The implementation review, until nothing is blocking.

## Workflow follow-up

- Before the merge, on a real iPhone or Android phone: pick a time, open and close an empty one, clear one, pick a day.
- After the merge, the owner runs setup on both boxes, then asks the cafe's box `Show me all my playlists`: each has its buttons, and Play answers at once.
