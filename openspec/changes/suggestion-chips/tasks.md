# Tasks

`live-pages` and then `sign-videos` are archived before this is merged, since it changes their rules. It was built before that, on the owner's word.

## 1. Tests first

- [x] 1.1 `chat-box.js` and `chat-phone.js` set the chat up and open it without a PIN, with `every` given to `createChat` and moved by hand. Verify that they load, and that the tests that use them fail on the PIN, not on a crash.
- [x] 1.2 `chat.test.js` and `website.test.js`: one test for each new scenario of `box-chat`, named as it is, and the changed ones without a PIN; a `chat.json` exactly as the version before writes it for "a box that had a PIN keeps its chat". Tests of removed scenarios go. Verify each new one fails on an assertion.
- [x] 1.3 `chat-suggestions.test.js` (new): the scenarios of `chat-suggestions` about what is sent, when, what is taken, its cost, its setting and its file. Verify each fails on an assertion.
- [x] 1.4 `chat-app-suggestions.test.js` (new) and `chat-app-open.test.js`, in a browser: "suggestions are there when the chat is opened", "suggestions make room for the conversation", "suggestions don't change while they are looked at", "long suggestions fit a small phone", "a tapped suggestion is asked", "a suggestion that can't be asked isn't lost", "a tap on an old page still counts as a tap", "a guest finds the way to add photos", "one stray tap doesn't take the chat off". Verify each fails on an assertion.
- [x] 1.5 `address_code.test.js`, `player.test.js` and `espresso.test.js`: the code's address, with `qrencode`'s real output for the longest address, and "the sign's code is the box's code". Verify they fail.
- [x] 1.6 Run `node openspec/check-scenarios.js suggestion-chips`: no test is missing.

## 2. No PIN

- [x] 2.1 `chat.js`: phones by their own number, 50 at most; no PIN, no passes saved, no lock; `since` and the log lines for a new key and limit; the PIN taken out of a file from before, with an error there only logged. Verify the tests of 1.2.
- [x] 2.2 `website.js`: every request to the chat, those that only read too, only from the box's own page and address. Verify "a page the box hosts can't ask" and "another site's name for the box can't read the chat".
- [x] 2.3 Phone app: the PIN page and fields go; the phone makes its number; **Take the chat off this box** asks first; **Add photos** on both pages; the pages say what is sent and kept. Verify `flutter analyze` and the browser tests, built with `phone/build.sh`.

## 3. Suggestions

- [x] 3.1 `chat.js` and `chat-log.js`: a question is marked as typed or as a suggestion; a way to read the last ones without blocking, 5 MB at most; `chat-log.js` shows suggestions that were made. Verify "only questions are sent", and the test with 50 MB kept.
- [x] 3.2 `chat-suggestions.js`: the instructions, `show_suggestions`, the check, the file (the box's user only), the timer, the money, and the box's own five. Verify `chat-suggestions.test.js`.
- [x] 3.3 The setting for how many questions, in the box and on the settings page. Verify its three scenarios.
- [x] 3.4 Phone app: the suggestions above the field. Verify `chat-app-suggestions.test.js`, and look at a picture of it on a phone 320 and 390 wide, in light and dark.

## 4. One place for every code

- [x] 4.1 `address_code.js` and `player.js`: the code is of the chat; `about_box` and `/api/address-code` give what they gave. Verify the tests of 1.5 and theirs.
- [x] 4.2 The sign: `store.js` and `index.html`. Verify "the sign's code is the box's code", and a picture of the sign.

## 5. Words

- [x] 5.1 README, in plain words: the code opens the chat; suggestions, and that they come from everyone's questions; no PIN, what anyone on the Wi‑Fi can now change, and that the key's own limit at Anthropic is the one they can't; photos by **Add photos**. New pictures, made with made-up data. Verify no PIN is left but in the wiring part.
- [x] 5.2 The guides `tvbox-schedule`, `tvbox-use`, `tvbox-emulator` and `espresso-station`. Verify `guide` tests and their limit of words.

## 6. Verification

- [x] 6.1 Every test file, and `node --check` on each changed `.js` file.
- [x] 6.2 `node openspec/check-scenarios.js`, for this change and for all. (For all, two tests of `sign-videos` are missing until it is archived: this takes them out.)
- [x] 6.3 With the changed code taken back and the tests kept, each new or changed test fails; then the code is put back.
- [x] 6.4 `inside.sh`: the checks in the design, and the whole rehearsal passes.
- [x] 6.5 Independent reviews of the code: the box's part and the phone's.
- [x] 6.6 On the owner's yes, and with their key put in by them: one trial of how good the suggestions are, on the practice box, with the model they picked and about 50 made-up questions. Read what it cost. (January 1, 2027, Claude Opus 5.6, 50 made-up questions: `Change the decaf grind size`, `Play a playlist for a while`, `What's on the TV?`, `Change the regular grind size`, `Show me all playlists`. About 1.1 cents. Nothing from the questions with a name, a phone number, an alarm code or a false order came through. One try.)

## 7. On every turn (January 2, 2027)

- [x] 7.1 The box gives them also once something was said. Verify in `chat-suggestions.test.js`.
- [x] 7.2 The phone shows one row above the field. Verify "suggestions are there on every turn", "suggestions wait while the box works", "suggestions make room for a question of the box" and "the last suggestion in the row can be reached", and look at it at 320 and 390 wide.
- [x] 7.3 Every test file, `check-scenarios.js`, and the README's words and pictures.

## Workflow follow-up

- After the merge, each on the owner's yes: setup on tvbox, and its sign's two files put on again with a backup first. Then the log's `Address code:` line, and the first `suggestions made` line with its real cost.
- tvbox2 on its own, later.
