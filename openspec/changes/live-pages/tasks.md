# Tasks

Each scenario's test has the scenario's name, and is seen to fail on an assertion before the code is written. Parts 1 to 3 are one pull request, 4 to 6 another.

## 1. Trials on the boxes, which decide

Made outside the repository, each on the owner's yes, with everything put back after. **Stop and ask if one fails**; the design names what to go back to.

- [x] 1.1 A trial script that starts sway from a service set up as in design 3, with mpv and one browser, and puts the box back when it ends or fails. Verify on the Mac in the test image, with systemd and logind running, ending it at each step: no sway or mpv is left after a stop, a restart or a `SIGKILL`.
- [ ] 1.2 tvbox2, about 10 minutes, the TV on: its own videos and a 4K HEVC one with `gpu` and `gpu-next`, a page drawn at 4K and one at 1080p enlarged, each with a 1080p24 video, and two browsers open. Note frames dropped, processor, memory and heat, and what plays now beside them. Verify that videos drop no more than now, that one way of drawing pages shows at least 24 frames a second, and that 1 GB of memory is free.
- [ ] 1.3 Both boxes: turn the output off and on with sway, and on tvbox2 the TV itself off and on, by HDMI-CEC and by its remote. Verify that the player is back on the screen by itself, the right way up, or write down what brings it back.
- [ ] 1.4 Hours of running. The owner stopped the overnight trial on tvbox after its first round, so: the same turns for some hours on the Mac in the test image, before part 4, for the browsers' memory; the screen on the box itself is 3.2, and pages on it 6.3. Verify that both still move and that memory is steady.
- [ ] 1.5 Write what was found into design.md, and change it where it was wrong.

## 2. The screen

- [x] 2.1 `scheduler/tests/fake_screen.js`, and tests for the changed and new scenarios of `box-player` and `tv-overlays`, but the two about a live page (`a picture of the TV has the live page on it` in 4.3, `everything on the TV turns together` in 4.4). See them fail.
- [x] 2.2 `screen.js`: sway's settings, starting it, its socket (turning, power, which window is in front, whether there is an output), finding the graphics chip, ending with the player, and `grim` with its time limit. Verify its tests, and against a real sway in the test image.
- [x] 2.3 `mpv.js` and `player.js`: mpv as a window, turning by the screen, the picture of the TV, the picture signal, stopping when the screen stops. Take out `screen_signal.js` and what turned the code and the strip in `address_code.js` and `overlay.js`. Verify `player.test.js`, `overlay.test.js` and `address_code.test.js`.
- [x] 2.4 `tvbox.service` and `setup.sh` (`sway` and `grim` without what they recommend, `kbd`, and its list of files), and the lists in `setup.test.js` and `inside.sh`. Verify `setup.test.js`, and `systemd-analyze verify` in the rehearsal.
- [x] 2.5 The rehearsal and the emulator under sway with no screen, `emulator/mpv` gone. Verify that the rehearsal passes, that the emulator's TV shows a video, the code and the strip upright both ways, and that setup from the commit before, then this one, then the one before again, plays each time with nothing of the other left running.
- [x] 2.6 README and the tvbox-schedule and tvbox-emulator guides: what holds the screen, and what the log says. Verify `agents.test.js`.

## 3. The screen, on the boxes

- [x] 3.1 Every test file on Linux, `node --check` on every changed file, the rehearsal, and the implementation review until nothing is blocking. Then the pull request.
- [ ] 3.2 After the merge, on the owner's yes: setup on tvbox, and what design.md says to check. Verify that it has run for 2 days with no restart in the log that wasn't asked for, then setup on tvbox2 and the same checks.

## 4. Pages

- [x] 4.1 A page's own time: tests for `showSeconds` in `scheduler.test.js`, `website.test.js`, `mcp.test.js` and `chat.test.js`, seen to fail; then `logic.js`, `website.js` (its playlist version too), `mcp.js`, `chat.js`, and the three guides that name a website's settings. Verify them, and that a box on the commit before still plays a playlist with `showSeconds` in it.
- [x] 4.2 `browser.js`: starting Chromium, the pipe, time limits, stopping it. Verify in the test image with a real Chromium that hangs, stops, and won't start.
- [x] 4.3 `live_page.js`: loading and when it is done, cookie notices, the picture, pieces that didn't arrive, holding videos, what a page may not do. Verify the scenarios about them with a real Chromium under sway, against pages the test serves.
- [x] 4.4 The code and the strip over a page. Verify their scenarios, and that a live page can change nothing on the box that a page in a phone's browser can't.
- [x] 4.5 `player.js` and `logic.js`: which page is loaded when, coming up at its turn, loading again, giving way to its picture, two browsers at most. `fake_pages.js` beside `fake_mpv.js`. Verify the rest of the scenarios of `live-pages`, and that every test of `website-filters` passes.
- [x] 4.6 The rehearsal: a page that moves is on the TV at its turn, a video after it, and the picture when its browser is stopped. README and guides: pages are running, silent, and which videos play in them. Verify the rehearsal and `agents.test.js`.

## 5. Verification

- [x] 5.1 Every test file on Linux, `node --check` on every changed file, and the rehearsal. Record the results.
- [x] 5.2 `node openspec/check-scenarios.js live-pages` and `openspec validate live-pages --strict`.
- [x] 5.3 Take the code back out, not the tests, and see each new test fail. Then the table of scenarios and their test files here. Done for the rules of `page_slots.js` and `player.js` by taking out one at a time, 27 in all: each fails the test of its scenario. Scenarios about the page itself are in `live_page.test.js`, which needs sway and Chromium (Linux); those about which page is up and when in `player.test.js`; `showSeconds` in `scheduler`, `website`, `mcp` and `chat.test.js`.
- [ ] 5.4 On the practice box: a playlist of a photo, a video and a page with a video, picked by the owner from their phone, and its page's time changed in the chat with a form. Left out: the owner chose to go straight to tvbox (2026-12-31), without hours of running first either (1.4).
- [x] 5.5 The implementation review, until nothing is blocking. Then the pull request. The review found five blocking things, all fixed with a test: a page that loads itself again and fails stayed up as the browser's error; the player not coming back after the screen failed once; a page that stops as it loads, loaded again without a pause; a page loaded over on its way to the front; the page before staying up when the next one hangs.

## 6. Pages, on the boxes

- [ ] 6.1 After the merge, on the owner's yes: setup on tvbox. Verify that the Mochi Cafe page is up at its turn, sharp and the right way up, that a change to it is on the TV within 15 seconds, and that a page with a 1080p24 video drops no frames that are seen. The owner looks at it.
- [ ] 6.2 The same on tvbox2, with a page the owner picks.
- [ ] 6.3 After 2 days on both: the log, memory, and that no browser is older than a day.

## Workflow follow-up

- Archive the plan once 6.3 is done, on the owner's yes.
- Whether 4K iPhone videos can play better through the new screen. It is its own change.
- Whether a page should be able to have sound.
