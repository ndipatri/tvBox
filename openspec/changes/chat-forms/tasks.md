# Tasks

## 1. Failing tests first

- [x] 1.1 `form.test.js`, new: what a form may be made of, its checks, number fields, and what fits an answer.
- [x] 1.2 The other `box-chat` scenarios in `chat.test.js`, the photos and the page's drawing among them, and the changed ones: the tools the AI is given, the first model, what the setup page says.
- [x] 1.3 The `hosted-pages` scenarios in `pages.test.js` and `website.test.js`; the `agent-tools` ones in `mcp.test.js`; the sign and its design in `espresso.test.js`; the new files in `setup.test.js`.
- [x] 1.4 Run them. Verify each new test fails on an assertion, and that `node openspec/check-scenarios.js chat-forms` finds none missing.

## 2. Pages

- [x] 2.1 `pages/designs.json`, and `POST /api/pages` with a design. Setup and sync count and copy `pages/`. Verify `pages.test.js`, `espresso.test.js` and `setup.test.js` pass.
- [x] 2.2 `POST /api/pages/picture`, and the picture maker's sizes. Verify `website.test.js` and `small_picture.test.js` pass.
- [x] 2.3 `GET /api/pages/look`. Verify `website.test.js` passes.
- [x] 2.4 `make_page` with a design, `put_picture`, `see_page` and the designs in `list_pages`. Verify `mcp.test.js` passes.

## 3. Forms

- [x] 3.1 `form.js` and `chat-form.js`. Verify `form.test.js` passes, and that the messages fit A2UI 1.0's own schemas, checked once outside the repo.
- [x] 3.2 `show_form` in the chat's loop, its addresses, and the photos. Verify `chat.test.js` passes.
- [x] 3.3 The page draws forms, keeps what was typed, and sends photos. Verify `chat.test.js` passes, and look at a cafe form at phone size on a practice box.
- [x] 3.4 The rules the AI is told, Opus first with more room, and what the setup page says is sent.
- [x] 3.5 The README in plain words; the `espresso-station`, `mochi-cafe`, `tvbox-use` and `tvbox-schedule` guides. Verify `agents.test.js` passes.

## 4. Verification

- [x] 4.1 Every test file, and `node --check` on every changed file.
- [x] 4.2 `node openspec/check-scenarios.js chat-forms`.
- [x] 4.3 Take the code back out, not the tests, and see each new test fail. Then add the table of scenarios and their tests here.
- [x] 4.4 New checks in the rehearsal (see the design), and run it. Record its result. (2026-12-27, at 007ef15: 221 passed, 0 failed.)
- [x] 4.5 `openspec validate chat-forms --strict`.
- [x] 4.6 The trial with Opus and a real key on a practice box, only after the owner's yes to its cost. The owner puts in the key. Record what each request did and cost, and put the cost on the setup page and in the README.
- [x] 4.7 The implementation review, until nothing is blocking.

### Take-out check (2026-12-27)

The code went back to `main` and the tests stayed. Every new test failed, all but a few on an assertion (`form.js` was replaced by one that does nothing, so its tests failed in its place). Two of them had passed or could pass on the old code, and were made stricter: "only the box's own pages are pictured" and "a sign made from the design looks like a new one".

| Capability | Scenario, and its test | File |
|---|---|---|
| hosted-pages | a page starts from a design | `pages.test.js` |
| hosted-pages | a design the box doesn't have is refused | `pages.test.js` |
| hosted-pages | a page that can't be filled isn't left half made | `pages.test.js` |
| hosted-pages | a sign made from the design looks like a new one | `espresso.test.js` |
| hosted-pages | an uploaded photo is put on a page | `pages.test.js` |
| hosted-pages | a picture never replaces a file | `pages.test.js` |
| hosted-pages | only a picture is put on a page | `pages.test.js` |
| hosted-pages | a page is pictured without the TV | `pages.test.js` |
| hosted-pages | only the box's own pages are pictured | `pages.test.js` |
| hosted-pages | a page with nothing on it isn't pictured | `pages.test.js` |
| hosted-pages | a second picture of a page waits its turn | `pages.test.js` |
| agent-tools | an agent finds the designs and what goes in them | `mcp.test.js` |
| agent-tools | an agent makes a cafe sign and fills it in | `mcp.test.js` |
| agent-tools | an agent is told what is left to do with a picture | `mcp.test.js` |
| agent-tools | an agent sees a page that isn't on the TV | `mcp.test.js` |
| box-chat | a form is shown in the chat | `chat.test.js` |
| box-chat | a form the box can't show goes back to the AI | `chat.test.js` |
| box-chat | a form's words are never HTML | `chat.test.js` |
| box-chat | a form shows the picture a page has now | `chat.test.js` |
| box-chat | a filled-in form goes to the AI | `chat.test.js` |
| box-chat | a form with something missing isn't sent | `chat.test.js` |
| box-chat | a form sent twice counts once | `chat.test.js` |
| box-chat | an answer that doesn't fit the form is refused | `chat.test.js` |
| box-chat | a number field gives a number | `chat.test.js` |
| box-chat | a form isn't a Yes | `chat.test.js` |
| box-chat | Not now closes a form | `chat.test.js` |
| box-chat | nothing after a form is done before it is filled in | `chat.test.js` |
| box-chat | nothing after a form that is refused is done | `chat.test.js` |
| box-chat | a form that is no longer open says so | `chat.test.js` |
| box-chat | a form opens at its top | `chat.test.js` |
| box-chat | a form keeps what was typed | `chat.test.js` |
| box-chat | a form isn't lost at the daily limit | `chat.test.js` |
| box-chat | the AI is given a photo's name and not the photo | `chat.test.js` |
| box-chat | a photo the box can't take is refused | `chat.test.js` |
| box-chat | photos go with their conversation | `chat.test.js` |
| box-chat | photos go after an hour, with nobody looking | `chat.test.js` |
| box-chat | picking another photo gives back the first one's place | `chat.test.js` |
| box-chat | photos picked while one is being sent all go | `chat.test.js` |
| box-chat | a form's answers aren't in the log | `chat.test.js` |
| box-chat | a box with no key shows how to set the chat up | `chat.test.js` |
| box-chat | a company that hasn't been tried isn't offered | `chat.test.js` |
| box-chat | a phone without the PIN is asked for it | `chat.test.js` |
| box-chat | a question is answered by using a tool | `chat.test.js` |
| box-chat | the AI is given the box's own tools | `chat.test.js` |
| box-chat | a refusal by the box goes back to the AI | `chat.test.js` |
| box-chat | the picture of the TV shows in the chat | `chat.test.js` |
| box-chat | a follow-up question remembers the one before | `chat.test.js` |
| box-chat | the setup page says what is sent and who pays | `chat.test.js` |

### Tried on a practice box (2026-12-27)

With a scripted stand-in for the AI, at phone size: a sign made from one form with three photos, in about 5 seconds, then its decaf changed. It found one bug, a photo picked while another was still being sent was dropped without a word: fixed, with its own scenario. The form's message fits A2UI 1.0's `agent_to_renderer.json`, and each part but the box's own PhotoPicker fits `catalog.json`.

### Implementation review (2026-12-27)

Two reviewers, one for the chat and one for the pages. Nothing blocking. Fixed, each with a test: calls after a refused form still ran; photos outlived the hour when no phone looked; a value under a key with a slash was lost without a word; ids such as `constructor`, nine needed photos and `min` over `max` were taken; `1,000` was read as 1; a failed copy in setup could leave half the designs; the TV wasn't told of a page made again whole; `make_page` hinted at turning on an unfilled sign. Tests were added where breaking the code on purpose had gone unnoticed. One case is only checked by reading: that a photo arriving after its conversation ended gives back its memory.

### Trial with Claude Opus 5.6 (2026-12-27)

On a practice box, with the owner's key and the owner's yes, a script filling in the forms with made-up coffees and plain pictures. $1.65 in all, reruns included. No form was refused.

| Asked | What came of it | Cost | Seconds |
|---|---|---|---|
| Make a cafe sign for me | Form, then the sign as filled in; filter off, TV left alone | $0.16 | 27 |
| I opened a new bag of decaf | Form with the present values and photo; all of it changed | $0.12 | 17 |
| Change the name of the cafe | Form; only the second line changed | $0.08 | 37, the internet dropped |
| Set the decaf grind to 8.5 | No form; changed | $0.08 | 7 |
| A new picture at the top | Form with the present one; new picture in place | $0.13 | 18 |
| On the TV at certain hours | Form; the page asked for a Yes; hours set, filter on | $0.13 | 20 |
| Edit both coffees | Form with both; only the one changed value was changed | $0.12 | 15 |
| Change the regular coffee, then Not now | Nothing changed | $0.08 | 7 |
| Show the sign for 5 minutes | No form; shown | $0.09 | 7 |
| What does it say about the decaf | No form; right | $0.05 | 3 |

One fault: for the first request the empty page was made before the form was shown, so Not now would have left it behind. `show_form` now tells the AI to make or change nothing before the form is filled in. After that, a new sign was asked for four more times: three closed with Not now left nothing, and the one filled in was made after its form ($0.09 to $0.17 each).

## Workflow follow-up

- After the merge, the owner runs setup on both boxes, then looks at the log and the visitor page.
- On the cafe's box: pick Opus in the chat's **Settings** if it isn't picked.
- On the real phone: make a cafe screen with photos from the camera, and change one coffee on it. Note how long `see_page` takes while a video plays.
