# Tasks

Each scenario's test has the scenario's name, and is seen to fail on an assertion before the code is written.

## 1. The box puts the buttons on

- [x] 1.1 Tests for "The box puts the buttons on a list" and "The chat calls things by their names", in `list.test.js` and `chat.test.js`; the scenarios of the requirement that goes lose their tests. Use the very list Haiku sent, with made-up names.
- [x] 1.2 `list.js`: `of`, `buttonsFor`, `calledOf`; `chat.js`: looking the things up, `FIRST.remove_uploads`, and which item a tap was on. Verify 1.1 passes, and that a list message still fits A2UI 1.0's schemas, checked once outside the repo.

## 2. Play at once

- [x] 2.1 Tests for "Play from a list always ends", by the scheduler's own override tests and in `chat.test.js`. Then `orSchedule` in `logic.js`, and `playNow` in `website.js`, split from `show()`. Verify they pass, and that every older override test does.
- [x] 2.2 Tests for "Play on a list is done by the box". Then Play in `tap`, what the AI is told, a full conversation, and `chat-log.js`. Verify they pass.

## 3. Days and times

- [x] 3.1 Tests for "A form can ask for a time" and "A form can ask for a day of the year". Then `DateTimeInput` and `DayPicker` in `form.js`, `chat-form.js` and `chat-page.js`. Verify they pass, and that a form with a `DateTimeInput` fits A2UI 1.0's schemas.
- [x] 3.2 Look at both at phone size on a practice box with the stand-in AI: empty, filled in, February, half filled in and reloaded.
- [x] 3.3 The README in plain words, and the tvbox-schedule guide. Verify `agents.test.js` passes.

## 4. Verification

- [x] 4.1 Every test file, and `node --check` on every changed file.
- [x] 4.2 `node openspec/check-scenarios.js chat-taps`.
- [x] 4.3 Take the code back out, not the tests, and see each new test fail. Then the table of scenarios and their test files here. Result: each of the 45 new or changed tests failed without the code; the table is at the end.
- [x] 4.4 The rehearsal with its new check (see the design). Record its result. Result at ca35bf4: 227 passed, 0 failed. After it came only the review's small fixes in `chat.js` and `list.js`, which the rehearsal doesn't reach.
- [x] 4.5 `openspec validate chat-taps --strict`.
- [x] 4.6 The trial on a practice box with a real key, with **Haiku first** and then Opus, only after the owner's yes to its cost; the owner puts in the key. Lists of playlists, photos and pages, five times each with Haiku: every item has its buttons. Play, Edit, Delete and Turn off from a list; Edit on a playlist that ends `11-4thu`. Record what each did, its cost and its seconds. Result, December 28, 2026, on made-up playlists, photos and pages:
  - Every list had the right buttons, with both models. Play took 0.0 seconds and cost nothing. Delete asked each time, and No kept the thing. A changed time was saved, and nothing else.
  - Haiku 5.5: all 10 lists of playlists and photos, but only 1 of 5 of pages: the rest it said in words. Its form for a playlist left out the days. The instructions now name web pages, and say what a playlist's form asks for. Then 4 of 5 for pages, and 5 of 5 forms had the days, `11-4thu` as text. The owner then stopped the Haiku part, as they use Opus.
  - Opus 5.6, with the new instructions: 14 of 14, 3 to 13 seconds and $0.02 to $0.08 each but for Play. Before them, 3 of 3 lists.
- [x] 4.7 The implementation review, until nothing is blocking.

## Workflow follow-up

- Before the merge, on a real iPhone or Android phone: pick a time, open and close an empty one, clear one, pick a day.
- After the merge, the owner runs setup on both boxes, then asks the cafe's box `Show me all my playlists`: each has its buttons, and Play answers at once.

## Scenarios and their tests

| Scenario | Test file | Failed with the code out |
|---|---|---|
| a delete waits for Yes | `chat.test.js` | older scenario |
| No deletes nothing | `chat.test.js` | older scenario |
| a question left unanswered deletes nothing | `chat.test.js` | older scenario |
| each delete in one answer is asked about | `chat.test.js` | older scenario |
| Yes tapped twice counts once | `chat.test.js` | older scenario |
| a double tap on Yes answers only one question | `chat.test.js` | older scenario |
| nobody is asked about something that isn't there | `chat.test.js` | older scenario |
| a new website waits for Yes | `chat.test.js` | older scenario |
| a page taken off is said to be kept a while | `chat.test.js` | older scenario |
| Yes works at the daily limit | `chat.test.js` | older scenario |
| a list is shown in the chat | `chat.test.js` | older scenario |
| a follow-up question knows the list | `chat.test.js` | older scenario |
| a list the box can't show goes back to the AI | `chat.test.js` | older scenario |
| a list doesn't hide what else went wrong | `chat.test.js` | older scenario |
| a list isn't lost over a reload | `chat.test.js` | older scenario |
| a tap asks what the button says | `chat.test.js` | yes |
| Delete on a list waits for Yes | `chat.test.js` | older scenario |
| a button can't hide a delete | `chat.test.js` | older scenario |
| Edit on a list opens a filled-in form | `chat.test.js` | older scenario |
| a tap on something that has gone does nothing | `chat.test.js` | older scenario |
| a tap that isn't on the list is refused | `chat.test.js` | older scenario |
| a tap on a list doesn't lose an open form | `chat.test.js` | older scenario |
| a list's buttons wait while the box works | `chat.test.js` | older scenario |
| a list and its taps can be looked back at | `chat.test.js` | yes |
| a list of playlists has its buttons | `chat.test.js` | yes |
| a playlist with nothing to show has no Play | `chat.test.js` | yes |
| a list of photos and videos has its buttons | `chat.test.js` | yes |
| a list of pages has its buttons | `chat.test.js` | yes |
| a list of something else has no buttons | `chat.test.js` | yes |
| the AI can't choose the buttons | `chat.test.js` | yes |
| the AI is told how a list is made | `chat.test.js` | yes |
| Play on a list needs no AI | `chat.test.js` | yes |
| Play on a list puts on one photo | `chat.test.js` | yes |
| Play on a list works at the daily limit | `chat.test.js` | yes |
| the AI knows what was played from a list | `chat.test.js` | yes |
| the AI knows of a Play after an answer it declined | `chat.test.js` | yes |
| Play on something that has gone says so | `chat.test.js` | yes |
| Play on a photo that no longer fits the TV says so | `chat.test.js` | yes |
| Play on a playlist left with nothing to show says so | `chat.test.js` | yes |
| Play leaves what waits for Yes undone | `chat.test.js` | yes |
| Play waits while the box works | `chat.test.js` | yes |
| Play from a list ends when the schedule changes | `chat.test.js` | yes |
| Play from a list ends after 12 hours | `chat.test.js` | yes |
| Play from a list still ends when the schedule is edited | `chat.test.js` | yes |
| a tap says which photo it was on | `chat.test.js` | yes |
| two photos of the same name are told apart | `chat.test.js` | yes |
| a time is picked on the phone's clock | `chat.test.js` | yes |
| a time a playlist has as 9:00 is taken | `chat.test.js` | yes |
| a time that is half typed isn't sent | `chat.test.js` | yes |
| a time can be left empty | `chat.test.js` | yes |
| a day is picked by month and day | `chat.test.js` | yes |
| a month offers only its own days | `chat.test.js` | yes |
| a day or a time the box can't use is refused | `chat.test.js` | yes |
| a form that starts on a wrong day or time goes back to the AI | `chat.test.js` | yes |
| the AI is told to use the pickers | `chat.test.js` | yes |
