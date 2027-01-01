# Tasks

Each scenario's test has the scenario's name, and is seen to fail on an assertion before the code is written. Parts 2 to 6 are one pull request.

## 1. A trial on tvbox, which decides

Made outside the repository, on the owner's yes, with nothing left behind.

- [ ] 1.1 With the cafe page playing, make the copy of design 3 from a 1-minute 1080p H.264 video, a 1-minute 4K HEVC one and a 1-minute HDR one, all test pictures with nobody in them. Note how long each takes, the processor, heat and memory, and the frames the TV drops meanwhile and without. Verify that the TV drops no more that are seen, and that each takes under 3 minutes. If not, change the limits in design 3 and ask the owner.

## 2. Parts of files, and a page's whole video

- [ ] 2.1 Types and `Range` on the pages server: the test of its scenario, then `pages.js` and `website.js`. Verify `pages.test.js` and `website.test.js`.
- [ ] 2.2 `wholeVideo` in a playlist: tests for saving, refusing, its version, and a new page's playlist, seen to fail; then `logic.js` and `website.js`. Verify them, and that a box on the commit before plays a playlist that has it.
- [ ] 2.3 The length of a page's video, and going back to the start: `in_page.js`, `live_page.js`, `page_slots.js`. Verify in the test image with a real Chromium, with videos that loop, end, end while the page loads, are paused by the page, have no end, and are slow to say how long they are.
- [ ] 2.4 The turn: `player.js` and `logic.js`. Verify the rest of the scenarios about it in `player.test.js`, and every test of `live-pages`.

## 3. Making a page's video

- [ ] 3.1 `page_video.js`: what it is, refusing, making, how far it is, giving up, clearing away. Verify with the real ffmpeg in the test image: on its side, HDR, with sound, with a place in it, over 2 minutes, not a video, a list of files, and no room.
- [ ] 3.2 `pages.js` (`addFile`), the routes in `website.js`, and `ffmpeg` and the two new files in `setup.sh`. Verify that none of them can be used from a hosted page or another website, and `setup.test.js`.
- [ ] 3.3 `put_video`, `wholeVideo` and what `list_pages` says, in `mcp.js`, and the chat's form in `chat.js`. Verify `mcp.test.js` and `chat.test.js`.

## 4. The page for choosing

- [ ] 4.1 `video_page.js` and its route. Verify its scenarios, and by hand at phone size in the browser with 12 videos and with 60.

## 5. The sign

- [ ] 5.1 `index.html`, `grind.html` and `store.js` of `pages/espresso-station/`. Verify `espresso.test.js`, and in a browser: a video, a picture, a GIF and nothing at the top, and choosing one from start to **Save**.

## 6. Verification

- [ ] 6.1 README, and the espresso-station, mochi-cafe and tvbox-use guides: choosing a video, what fits, that it has no sound, how to put the new sign on an older page. Verify `agents.test.js`.
- [ ] 6.2 Every test file on Linux, `node --check` on every changed file, and the rehearsal, with a video made and put on a page in it.
- [ ] 6.3 `node openspec/check-scenarios.js sign-videos` and `openspec validate sign-videos --strict`.
- [ ] 6.4 Take the code back out, not the tests, and see each new test fail. Then the table of scenarios and their test files here.
- [ ] 6.5 On the practice box, the owner chooses a video from their phone, if they want to try it first.
- [ ] 6.6 The implementation review, until nothing is blocking. Then the pull request.

## 7. On the boxes

- [ ] 7.1 After the merge, on the owner's yes: setup on tvbox, the new sign on `mochi-cafe`, and `wholeVideo` in Mochi Cafe, as design.md says, with its checks.

## Workflow follow-up

- Archive `live-pages` before this one, which changes its rules.
- tvbox2 gets this with live pages, when its own trial is done.
- Whether the sign should be able to show all of a tall video, smaller, beside the board.
