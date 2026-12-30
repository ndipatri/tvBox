# Tasks

Each scenario's test has the scenario's name, and is seen to fail on an assertion before the code is written.

## 1. Form tests in a real browser, against today's drawing

- [ ] 1.1 `scheduler/tests/browser.js`: start Chromium or Chrome over a pipe with Node's own modules, a context for each phone, find a field by its label, tap, type, pick files, hold or fail an answer, and gather errors and anything blocked. Verify with a small page of its own on Linux (`tvbox-e2e`) and on the Mac, and that it says so when there is no browser.
- [ ] 1.2 Move the shared helpers to `scheduler/tests/chat-box.js`. Verify `chat.test.js` still has 261 passed.
- [ ] 1.3 Move the 34 tests listed below to `form-page.test.js`, with their names. Verify all pass with **today's** drawing, on Linux and the Mac, that both files together have 261, and that `form-page.test.js` takes under a minute. For five of them (a field, a time, a picked file, a reload, the pictures in view), break the code each is about and see it fail.

## 2. The library as one file

- [ ] 2.1 Tests for "the library is kept by the phone" in `chat.test.js`, and, with no scenario, that the built file has the hashes of its sources and of itself. See them fail.
- [ ] 2.2 `scheduler/a2ui/`: `package.json` and `package-lock.json` with exact versions, `parts.js` with Google's parts only, `build.sh`, `LICENSES.txt`; `.gitignore` and NOTICE. Verify that building twice gives the same file, and that every package in it has its license there.
- [ ] 2.3 Give it from `chatFile` and `website.js`, and copy it in `setup.sh` and in the lists of `setup.test.js` and `inside.sh`. Verify 2.1 passes, and `setup.test.js`.

## 3. Forms drawn by it

- [ ] 3.1 Tests for the other new scenarios in `form-page.test.js`. See each fail on an assertion.
- [ ] 3.2 `parts.js`: `open` and what it gives, our parts, and the paths of its own. `chat-page.js`: loading, waiting and failed; `drawForm`, `sendForm` and uploads through the door; `DRAW` and what only it used are taken out. Verify 3.1 and the 34 pass, and `chat.test.js`.
- [ ] 3.3 The page's style for the parts. Look at a form with every part at phone size, beside today's, on a practice box: empty, filled in, wrong, and with files being sent. Measure the sizes in the design.
- [ ] 3.4 The tvbox-schedule guide: what `scheduler/a2ui/` is, how to change the version, that the box runs no packages, and that tests need a browser. Verify `agents.test.js` passes.

## 4. Verification

- [ ] 4.1 Every test file on Linux in `tvbox-e2e`, and `node --check` on every changed file.
- [ ] 4.2 `node openspec/check-scenarios.js google-forms`.
- [ ] 4.3 Take the code back out, not the tests, and see each new test fail. Then the table of scenarios and their test files here.
- [ ] 4.4 The rehearsal, with its new checks that the file is on the box and that the page's address gives it compressed. Record its result.
- [ ] 4.5 `openspec validate google-forms --strict`.
- [ ] 4.6 On the owner's phone, on a practice box, before the merge: a form with text, a number, a time, a day, a choice and photos to pick from; pick a photo and a video; load the page again half way; the keyboard doesn't zoom the page. No real AI is needed, so it costs nothing.
- [ ] 4.7 The implementation review, until nothing is blocking. It also builds the file again and compares it with the one committed.

## Workflow follow-up

- After the merge, setup on both boxes, on the owner's yes. Then **Edit** on a playlist in the chat: the form opens filled in, and saves.
- After some weeks of use: whether lists should move too, and whether tabs or other parts would help. Each is its own change.

## The 34 tests that move

- a form's words are never HTML
- a filled-in form goes to the AI
- a form with something missing isn't sent
- a number field gives a number
- a time is picked on the phone's clock
- a time a playlist has as 9:00 is taken
- a time can be left empty
- a time that is half typed isn't sent
- a day is picked by month and day
- a month offers only its own days
- a month taken back leaves the day empty
- Not now closes a form
- a form opens at its top
- a form keeps what was typed
- a form isn't lost at the daily limit
- photos picked while one is being sent all go
- photos and videos picked in a form go to the AI by name
- a picked photo is sent at the TV's size
- the page says which files won't show
- a picked file can be taken out
- picked files are still there after a reload
- picked files are listed when the phone forgot them
- a video over 200 MB is refused
- a file taken out as it arrives is let go
- a long video can be given up
- files picked in the chat go in a playlist
- Edit on a list opens a filled-in form
- a picture that was missed is asked for again
- photos to pick from show as pictures
- the pictures to pick from are in two sections
- a section's title counts the ticks
- one kind of picture has no sections
- only the pictures in view are made
- a tap on a list doesn't lose an open form
