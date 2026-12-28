# Tasks

## 1. The list

- [x] 1.1 `list.test.js`, new: what a list may have, each thing it is refused for, and the message it makes. Verify each test fails on an assertion.
- [x] 1.2 `list.js`: `show_list`, its checks and its A2UI message; in `setup.sh`'s list, `setup.test.js` and `inside.sh`. Verify `list.test.js` and `setup.test.js` pass, and that a message fits A2UI 1.0's own schemas, checked once outside the repo.

## 2. In the chat

- [x] 2.1 The `box-chat` scenarios for showing a list, in `chat.test.js`; then `show_list` in the loop and in what is owed to the AI. Verify they fail first and then pass.
- [x] 2.2 The scenarios for a tap; then `POST /api/chat/tap`. Verify they fail first and then pass, and that a delete from a tap waits for **Yes**.
- [x] 2.3 What the AI is told: when to show a list, which buttons fit what, and how to edit. Verify the scenario for it passes.
- [x] 2.4 Lists and taps in `chat-log.js`. Verify its scenario passes.

## 3. The page

- [x] 3.1 The scenarios for drawing; then the page draws lists, fetches small pictures one at a time and sends taps. Verify they fail first and then pass.
- [x] 3.2 Look at a list of playlists and one of photos at phone size on a practice box, with the stand-in AI: long names, no picture, four buttons, 30 items.
- [x] 3.3 The README in plain words, with a picture of a list; the tvbox-schedule guide. Verify `agents.test.js` passes.

## 4. Verification

- [x] 4.1 Every test file, and `node --check` on every changed file.
- [x] 4.2 `node openspec/check-scenarios.js chat-lists`, and `openspec validate chat-lists --strict`.
- [x] 4.3 Take the code back out, not the tests, and see each new test fail.
- [x] 4.4 New checks in the rehearsal (see the design), and run it. Record its result. Result at f39130e: 225 passed, 0 failed.
- [x] 4.5 The trial with Opus and a real key on a practice box, only after the owner's yes to its cost; the owner puts in the key. Show all playlists, photos and pages; delete, edit and play from a list; a short question that should stay a sentence. Record what each did, which buttons it had, its cost and its seconds. Result with Opus 5.6, on made-up playlists, photos and pages: 15 of 15 as they should be, 2 to 12 seconds and $0.01 to $0.10 each, $0.88 for the day with one more question.
  - Lists: 9 playlists (own: Play, Edit, Delete; GitHub: Play, Edit, Turn off, and Turn on once it was off), 4 uploads (Play, Edit, Delete, each with its picture) and 3 pages (Edit, Delete).
  - Taps: Delete asked first each time, No kept a playlist, a photo and a page, and Yes deleted a playlist. Edit opened a form for a playlist, a photo and a page, the playlist's and the photo's filled in with what was there. Play and Turn off did so.
  - Two short questions were answered in a sentence, with no list.
  - The form Edit opens was sent once, with a later end: the box asked for a Yes, then changed that and nothing else. $1.01 for the day in all.
- [x] 4.6 The implementation review, until nothing is blocking.

## Workflow follow-up

- After the merge, the owner runs setup on both boxes and tries a list on a real phone.
- Look at the log of conversations after a week: which buttons are tapped, and whether **Play** is worth doing without the AI.
