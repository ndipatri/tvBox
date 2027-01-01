# Tasks

Each scenario's test has the scenario's name, and is seen to fail on an assertion before the code is written. Parts 2 to 6 are one pull request.

## 1. The failures this could cause, as tests

In place of a trial on tvbox, as the owner asked: a trial is over once it is run, and a test goes on guarding.

- [x] 1.1 The stand-in for the TV, and the test `a video being made leaves the TV its time`. Verify that it fails with an ordinary ffmpeg, 5 times of 5, and passes with the box's own, 20 times of 20. If not, make it longer or its margin wider, never skip it. Measured, of 360 pictures: 0 missed beside the box's own in 20 runs, 57 to 115 beside an ordinary ffmpeg; with the box's own made ordinary it failed 5 times of 5.
- [x] 1.2 The check of each thread's kind and cores. Verify that it fails without `chrt`, and without `taskset`.
- [x] 1.3 The test `a video that takes too long is given up`, with a stand-in for ffmpeg that never ends and a short limit.
- [x] 1.4 A test that making a short 4K HDR video takes at most so many times the processor time of only reading it. Settle the number from 10 runs, with room, and write it here. Verify that it fails when the colours are changed before the video is made smaller. Measured: 2.9 to 3.1 times in ten runs, and 3.0 on a busy computer; 6.6 to 6.9 in the wrong order. The limit is 4.8.

## 2. Parts of files, and a page's whole video

- [x] 2.1 Types and `Range` on the pages server: the test of its scenario, then `pages.js` and `website.js`. Verify `pages.test.js` and `website.test.js`.
- [x] 2.2 `wholeVideo` in a playlist: tests for saving, refusing, its version, and a new page's playlist, seen to fail; then `logic.js` and `website.js`. Verify them, and that a box on the commit before plays a playlist that has it.
- [x] 2.3 The length of a page's video, and going back to the start: `in_page.js`, `live_page.js`, `page_slots.js`. Verify in the test image with a real Chromium, with videos that loop, end, end while the page loads, are paused by the page, have no end, and are slow to say how long they are.
- [x] 2.4 The turn: `player.js` and `logic.js`. Verify the rest of the scenarios about it in `player.test.js`, and every test of `live-pages`.

## 3. Making a page's video

- [x] 3.1 `page_video.js`: what it is, refusing, making, how far it is, giving up, clearing away. Verify with the real ffmpeg in the test image: on its side, HDR, with sound, with a place in it, over 2 minutes, not a video, a list of files, and no room.
- [x] 3.2 `pages.js` (`addFile`, and changing two files as one version), the routes in `website.js`, and `ffmpeg` and the two new files in `setup.sh`. Verify that none of them can be used from a hosted page or another website, and `setup.test.js`.
- [x] 3.3 `put_video`, `wholeVideo` and what `list_pages` says of forms, in `mcp.js`. Verify `mcp.test.js`.

## 4. The chat's tools

- [x] 4.1 `PicturePicker` in `form.js`, its files and present picture in `chat.js`. Verify `chat.test.js`, and that `show_form` refuses it.
- [x] 4.2 The same in `phone/`, by the rules for Flutter here, with its tests in `chat-app-*.test.js`. Build it (`bash phone/build.sh`) and verify in the browser at phone size: 12 videos and 60, one from the phone, and the cut picture beside the sign itself.
- [x] 4.3 `choose_video`, and what `RULES` says. Verify its scenarios.
- [x] 4.4 `page_form.js`, and `form` in `designs.json`. Verify its scenarios, with a second design that is made up.
- [x] 4.5 `edit_page`: opening, saving, refusing, failing, and what the AI is told. Verify its scenarios, and that nothing in `scheduler/*.js` names a coffee or a cafe's field.
- [x] 4.6 `/chat#edit=`, in the app and the route. See first, in the built app, what Flutter does with it. Verify its scenarios in the real Chromium, also with a reload and in a tab that is open.

## 5. The sign

- [x] 5.1 `index.html` (a video, its form's name, its code) and `store.js`. Verify `espresso.test.js`, and in a browser: a video, a picture, a GIF and nothing at the top.
- [x] 5.2 Take out `grind.html`, its manifest and icons, the saving in `store.js`, and `scheduler/sign.js`, with their tests. Verify that `git grep -nE "grind\.(html|webmanifest)|scheduler/sign\.js" -- ':!openspec'` finds nothing, and that every rule they had is in `page-forms` or named in `espresso-sign` as gone.

## 6. Verification

- [x] 6.1 README, the Purpose of the `espresso-sign` spec, and the espresso-station, mochi-cafe, tvbox-use and tvbox-schedule guides: changing a sign in the chat, choosing a video, what fits, that it has no sound, what a box with no chat does, how to put the new sign on an older page. Verify `agents.test.js`.
- [x] 6.2 Every test file on Linux, `node --check` on every changed file, the app's tests, and the rehearsal with its new check.
- [x] 6.3 `node openspec/check-scenarios.js sign-videos` and `openspec validate sign-videos --strict`.
- [x] 6.4 Take the code back out, not the tests, and see each new test fail. Then the table of scenarios and their test files here.
- [ ] 6.5 On the practice box, the owner tries it from their phone: the code, a grind, a video from the box and one from the phone. With the real AI only on their yes, and on the model they chose.
- [x] 6.6 The implementation review, until nothing is blocking. Then the pull request.

### The scenarios and their tests

| Spec | Test file | Scenarios |
|---|---|---|
| agent-tools | `mcp.test.js` | an agent puts a video on a sign; an agent is told when a video takes long; an agent has a page show its whole video |
| box-chat | `chat-app-files.test.js` | a file taken out as it arrives is let go; a long video can be given up |
| box-chat | `chat-app-form.test.js` | a filled-in form goes to the AI; a form with something missing isn't sent; a number field gives a number; Not now closes a form; a form opens at its top; a form keeps what was typed; a form isn't lost at the daily limit |
| box-chat | `chat-app-page.test.js` | one video is chosen from the box; a video from the phone takes the place of one from the box; moving the slider moves the picture; another picture starts in the middle; a picture that fits has nothing to move |
| box-chat | `chat.test.js` | a question is answered by using a tool; the AI is given the box's own tools; a refusal by the box goes back to the AI; the picture of the TV shows in the chat; a follow-up question remembers the one before; a form sent twice counts once; an answer that doesn't fit the form is refused; a form isn't a Yes; nothing after a form is done before it is filled in; nothing after a form that is refused is done; a form that is no longer open says so; picked files go with their form; a file that can't be deleted doesn't stop the box; picked files are cleared when the box starts; a long video doesn't end its conversation |
| box-chat | `page_form.test.js` | a choice the form didn't offer is refused; a video is chosen in the chat; a video from the phone is chosen in the chat; no video is chosen |
| espresso-sign | `espresso.test.js` | a sign plays its video; a sign whose video is missing stays whole; a whole coffee is changed in the sign's form; a grind can be taken off the sign; the sign's code opens its form at the box's IP; the sign's template has no cafe's own names or pictures |
| hosted-pages | `espresso.test.js` | a sign made from the design looks like a new one |
| hosted-pages | `pages.test.js` | a page starts from a design; a design the box doesn't have is refused; a page that can't be filled isn't left half made |
| hosted-pages | `website.test.js` | making a page makes its playlist, turned off; a new page's playlist turned on plays all day; a page made to hide the box's QR code |
| live-pages | `live_page.test.js` | a video on a page waits for the page's turn; a video goes on from where it was; a page is drawn while it loads behind the player |
| live-pages | `player.test.js` | a page comes up at its turn; a page that turns up during its turn is shown then; a page that loads too late doesn't cover the next item; a page doesn't stay up over black |
| page-forms | `chat-app-page.test.js` | an address opens a page's form; an address asks for the PIN first; an address leaves an open form alone |
| page-forms | `page_form.test.js` | a design's form fits its data; another design has its own form; a page's form is shown filled in; a page without a form says so; a page's form is saved without the AI; a page's form fills a page with no data; a video is chosen in a page's form; a form saved with nothing changed changes nothing; the AI knows what a page's form changed; a page changed since its form was opened; a page's form keeps a change beside it; a video that is too long leaves the form open; a page's form that fails partway changes nothing; Start again doesn't stop a save; a form closed as it is saved is saved or closed, not both; a picture still named elsewhere is kept; a replaced picture can be brought back |
| page-videos | `live_page.test.js` | a video with no end doesn't hold the TV; a whole video starts again at each turn; a video that had ended plays again |
| page-videos | `page_form.test.js` | a video that takes too long is given up |
| page-videos | `page_video.test.js` | a video on the box is put on a page; a video never replaces a file; a new video doesn't disturb the page on the TV; a phone's video is put on a page without its notes; a video that is too long is refused; only a video is put on a page as one; a video there is no room for is refused; a video is made while the box goes on; a second video waits its turn; a video being made when the box stops is cleared away |
| page-videos | `pages.test.js` | part of a page's video is served |
| page-videos | `player.test.js` | a page stays until its video has played; a video shorter than the page's time doesn't cut it short; a changed video changes the turn; a page with no video keeps its own time; a page that stopped keeps its last length |
| page-videos | `scheduler.test.js` | a wrong wholeVideo is refused |
| page-videos | `tv_time.test.js` | a video being made leaves the TV its time |
| website-filters | `player.test.js` | a website stays for its own time; the longer time counts when playlists play together |
| website-filters | `scheduler.test.js` | a website's time is a whole number of seconds in range; a playlist with a folder and websites is usable; a playlist with bad websites is skipped |
| website-filters | `website.test.js` | the website saves a website's time |

## 7. On the boxes

- [x] 7.0 Found by the owner on tvbox, January 1, 2027: the slider did nothing for a video that fits, with no word of why. The form says so now.
- [ ] 7.1 After the merge, on the owner's yes: setup on tvbox, the new sign on `mochi-cafe` with its phone page taken off, and `wholeVideo` in Mochi Cafe, as design.md says, with its checks. Read in the log how long the first videos took, and tell the owner.

## Workflow follow-up

- Archive `live-pages` before this one, which changes its rules.
- tvbox2 gets this with live pages, when its own trial is done.
- Whether the sign should be able to show all of a tall video, smaller, beside the board.
