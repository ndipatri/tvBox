# Tasks

Each scenario's test has the scenario's name, and is seen to fail on an assertion before the code is written. Parts 2 to 6 are one pull request.

## 1. A trial on tvbox, which decides

Made outside the repository, on the owner's yes, with nothing left behind.

- [ ] 1.1 With the cafe page playing, make the copy of design 7 from a 1-minute 1080p H.264 video, a 1-minute 4K HEVC one and a 1-minute HDR one, all test pictures with nobody in them. Note how long each takes, the processor, heat and memory, and the frames the TV drops meanwhile and without. Verify that the TV drops no more that are seen, and that each takes under 3 minutes. If not, change the limits in design 7 and ask the owner.

## 2. Parts of files, and a page's whole video

- [ ] 2.1 Types and `Range` on the pages server: the test of its scenario, then `pages.js` and `website.js`. Verify `pages.test.js` and `website.test.js`.
- [ ] 2.2 `wholeVideo` in a playlist: tests for saving, refusing, its version, and a new page's playlist, seen to fail; then `logic.js` and `website.js`. Verify them, and that a box on the commit before plays a playlist that has it.
- [ ] 2.3 The length of a page's video, and going back to the start: `in_page.js`, `live_page.js`, `page_slots.js`. Verify in the test image with a real Chromium, with videos that loop, end, end while the page loads, are paused by the page, have no end, and are slow to say how long they are.
- [ ] 2.4 The turn: `player.js` and `logic.js`. Verify the rest of the scenarios about it in `player.test.js`, and every test of `live-pages`.

## 3. Making a page's video

- [ ] 3.1 `page_video.js`: what it is, refusing, making, how far it is, giving up, clearing away. Verify with the real ffmpeg in the test image: on its side, HDR, with sound, with a place in it, over 2 minutes, not a video, a list of files, and no room.
- [ ] 3.2 `pages.js` (`addFile`, and changing two files as one version), the routes in `website.js`, and `ffmpeg` and the two new files in `setup.sh`. Verify that none of them can be used from a hosted page or another website, and `setup.test.js`.
- [ ] 3.3 `put_video`, `wholeVideo` and what `list_pages` says of forms, in `mcp.js`. Verify `mcp.test.js`.

## 4. The chat's tools

- [ ] 4.1 `PicturePicker` in `form.js`, its files and present picture in `chat.js`. Verify `chat.test.js`, and that `show_form` refuses it.
- [ ] 4.2 The same in `phone/`, by the rules for Flutter here, with its tests in `chat-app-*.test.js`. Build it (`bash phone/build.sh`) and verify in the browser at phone size: 12 videos and 60, one from the phone, and the cut picture beside the sign itself.
- [ ] 4.3 `choose_video`, and what `RULES` says. Verify its scenarios.
- [ ] 4.4 `page_form.js`, and `form` in `designs.json`. Verify its scenarios, with a second design that is made up.
- [ ] 4.5 `edit_page`: opening, saving, refusing, failing, and what the AI is told. Verify its scenarios, and that nothing in `scheduler/*.js` names a coffee or a cafe's field.
- [ ] 4.6 `/chat#edit=`, in the app and the route. See first, in the built app, what Flutter does with it. Verify its scenarios in the real Chromium, also with a reload and in a tab that is open.

## 5. The sign

- [ ] 5.1 `index.html` (a video, its form's name, its code) and `store.js`. Verify `espresso.test.js`, and in a browser: a video, a picture, a GIF and nothing at the top.
- [ ] 5.2 Take out `grind.html`, its manifest and icons, the saving in `store.js`, and `scheduler/sign.js`, with their tests. Verify that `git grep -nE "grind\.(html|webmanifest)|scheduler/sign\.js" -- ':!openspec'` finds nothing, and that every rule they had is in `page-forms` or named in `espresso-sign` as gone.

## 6. Verification

- [ ] 6.1 README, the Purpose of the `espresso-sign` spec, and the espresso-station, mochi-cafe, tvbox-use and tvbox-schedule guides: changing a sign in the chat, choosing a video, what fits, that it has no sound, what a box with no chat does, how to put the new sign on an older page. Verify `agents.test.js`.
- [ ] 6.2 Every test file on Linux, `node --check` on every changed file, the app's tests, and the rehearsal with its new check.
- [ ] 6.3 `node openspec/check-scenarios.js sign-videos` and `openspec validate sign-videos --strict`.
- [ ] 6.4 Take the code back out, not the tests, and see each new test fail. Then the table of scenarios and their test files here.
- [ ] 6.5 On the practice box, the owner tries it from their phone: the code, a grind, a video from the box and one from the phone. With the real AI only on their yes, and on the model they chose.
- [ ] 6.6 The implementation review, until nothing is blocking. Then the pull request.

## 7. On the boxes

- [ ] 7.1 After the merge, on the owner's yes: setup on tvbox, the new sign on `mochi-cafe` with its phone page taken off, and `wholeVideo` in Mochi Cafe, as design.md says, with its checks.

## Workflow follow-up

- Archive `live-pages` before this one, which changes its rules.
- tvbox2 gets this with live pages, when its own trial is done.
- Whether the sign should be able to show all of a tall video, smaller, beside the board.
