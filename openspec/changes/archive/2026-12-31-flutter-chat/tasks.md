# Tasks

Each scenario's test has the scenario's name, and is seen to fail on an assertion before the code is written.

## 1. The trial on a phone, which decides

- [x] 1.1 With the owner's yes, install the Flutter that the library needs. Note its version and the room left on the Mac.
- [x] 1.2 Outside the repository: a small app with the PIN, the conversation, typing, a list and a form with every part, drawn by `a2ui_flutter` from messages the box's own `form.js` and `list.js` made. Verify in Chromium, over `http` at a name that isn't `localhost`, each thing the design says was only read or not tried: messages as the box sends them, our own parts beside Google's, words beside a field, a button off, selecting and copying, a picked file sent without being read into memory. Write what differs into design.md.
- [x] 1.3 The owner tries it on their phone on a practice box: the list under "A small trial decides first". No real AI is needed, so it costs nothing. **Stop here and ask if any of it fails.**

## 2. Tests that hold today's page and the app to the same thing

- [x] 2.1 `scheduler/tests/browser.js`: find by role and name, tap, type, pick files, hold or fail an answer, gather errors and anything blocked, and the parts that differ between the pages. Verify with a small page of its own on Linux (`tvbox-e2e`) and on the Mac, and that it says so when there is no browser.
- [x] 2.2 Move the shared helpers to `scheduler/tests/chat-box.js`. Verify `chat.test.js` still has 261 passed.
- [x] 2.3 Move the tests that use the page (listed below) to `chat-app-*.test.js`, with their names. Verify all pass with **today's** page on Linux and the Mac, that the files together still have 261, and that none takes over a minute. For six of them (a question, a list, a field, a picked file, a reload, the pictures in view), break the code each is about and see it fail.

## 3. The box gives out an app

- [x] 3.1 Tests for the scenarios of "The phone keeps the app" and "The page says how opening goes", and, with no scenario, that `files.json` has the hashes of the sources and the files. See them fail.
- [x] 3.2 `phone/` with an empty app, its versions pinned, `build.sh`, the letters and their hashes; `.gitignore`; NOTICE and the licenses. Verify that building twice gives the same files, and that every package's license is there.
- [x] 3.3 `chat-page.js` gives the small page and the files, beside today's page until 5.2; `chat.js` says the version; `website.js`; `setup.sh`, and the lists in `setup.test.js` and `inside.sh`. `a phone without the PIN is asked for it` in `chat.test.js` names every field of the answer, so it gets `app`. Verify 3.1 passes, and `setup.test.js`. `an open app takes the new version` types in the chat's field, so it waits for 4.2.

## 4. The app

Each step is done when the moved tests about it pass against the app, and `fvm flutter analyze` has nothing to say.

- [x] 4.1 `access`: setting up, the PIN, the settings, taking the chat off.
- [x] 4.2 `conversation`: messages with pictures, asking, what the box is doing, questions, the cost, starting again, trouble, the phone coming back.
- [x] 4.3 `a2ui/` and lists, with their pictures and buttons.
- [x] 4.4 `forms`: every part, what is wrong, what is held over a reload, **Not now**.
- [x] 4.5 Photos and videos: picking, sending with progress, taking out, those the phone forgot, and picking from what is on the box. Then the owner sends a form with a photo from their phone, on a practice box: done together with 6.6.
- [x] 4.6 Tests for the other new scenarios, seen to fail, then what they need: nobody but the box is asked, letters, names for screen readers, copying and pasting, signs in words, a new version, times, choices.
- [x] 4.7 Go through "What must not be lost" in design.md, and every line of today's script, against the app. Note where each is.

## 5. Today's page goes

- [x] 5.1 Look at both pages side by side at phone size on a practice box: setting up, the PIN, a conversation, a question, a list, a form empty, filled in and wrong, files being sent.
- [x] 5.2 `/chat` opens the app. Take today's page and the stand-in elements in `chat.test.js` out. `inside.sh` looks for `Set up the chat` in `/chat`, which only the app draws now: it looks for the app's address there. Verify `the chat can't be shown in a frame` and `a phone can keep the chat as an app` pass against the new page.
- [x] 5.3 The tvbox-schedule guide: what `phone/` and `scheduler/chat-app/` are, how to build, how to change a version, that the box runs no packages, that tests need a browser. README: the first opening takes a little longer. Verify `agents.test.js` passes.

## 6. Verification

- [x] 6.1 Every test file on Linux in `tvbox-e2e`, and `node --check` on every changed file.
- [x] 6.2 `node openspec/check-scenarios.js flutter-chat`.
- [x] 6.3 Take the code back out, not the tests, and see each new test fail. Then the table of scenarios and their test files here.
- [x] 6.4 The rehearsal, with its new checks. Record its result. (568fb1f, after the review's fixes: 243 passed, 0 failed.)
- [x] 6.5 `openspec validate flutter-chat --strict`.
- [x] 6.6 On the owner's phone, on a practice box, before the merge: set up with a made-up key, the PIN, a long conversation, a list, a form with text, a number, a time, a day, a choice and photos to pick from; pick a photo and a video and send them, which the trial didn't show on a phone; load the page again half way; lock the phone and come back; the phone's screen reader on one form.
  - 2026-12-31: the owner tried it on their phone and said it all worked. They weren't asked which steps they did, so whether the screen reader was tried isn't known.
- [x] 6.7 The implementation review, until nothing is blocking. It also builds the app again and compares it with the one committed.
  - Built again from a clean copy at 568fb1f: the same files as the ones committed.
  - Two reviewers, neither of whom wrote it: one on `phone/lib`, one on the rest. Both found a blocking fault, and both are fixed, as is everything else they named:
    - a conversation with a picture jumped to its end on every redraw;
    - a field tapped while the page glided (after a refused Save, or a flick) had the keyboard but lost what was typed. Flutter takes no taps then, and the browser does: the app now tells Flutter again.
  - Found on the way: Flutter's slider lays an unseen layer over the whole page, so on a slow phone the browser took the keyboard away again. The slider now has that layer to itself.
  - Each has a test that fails without its fix (`chat-app-steady.test.js`, `chat-app-words.test.js`, `chat-app-opening.test.js`), but one: a photo that can't be read, taken out while it is prepared. That is too quick to catch in a test.
- [x] 6.8 After the merge: on the owner's phone the answer to a request couldn't be seen, as the field was at the top of the screen until they tapped it. Tapping Ask gave the field its keyboard back, and Flutter then measured the page wrongly. No test had opened a keyboard: the test phone has one now.

## Workflow follow-up

- After the merge, setup on both boxes, on the owner's yes. Then on a phone: no PIN is asked for, and **Edit** on a playlist opens filled in and saves.
- Whether to use `https` after all, if a shortcut on Android isn't enough.
- Whether tabs or other parts would help the AI. Each is its own change.

## Where today's script went

| In today's page | In the app (`phone/lib/`) |
|---|---|
| the pass, what is kept for this visit | `box/services/browser_kept.dart`, under the names they had |
| setting up, settings, the PIN, taking the chat off | `access/domain/access_hub.dart`, `access/ui/` |
| a tap's button off while its work goes on | `_once` in `access_hub.dart` and `conversation_hub.dart`; `isBusy` in `forms/domain/open_form.dart` |
| a question takes no tap for 1.2 seconds, and a tap answers the one it is on | `_ripen` and `answer` in `conversation_hub.dart` |
| reading the conversation, again in 1 second while the box works and in 5 when it is out of reach | `read` in `conversation_hub.dart` |
| a phone that comes back reads what it missed | `_cameBack` in `conversation_hub.dart` and `access_hub.dart` |
| a new form or list from its top, else the end; pictures don't move the page off a list | `_show` in `conversation_hub.dart`, `_goTo` and `_grew` in `conversation/ui/talk_screen.dart` |
| Enter sends, Shift and Enter makes a line | `_key` in `conversation/ui/ask_bar.dart` |
| small pictures one at a time, a form's first, only those in view, asked for again when missed | `pictures/domain/pictures_hub.dart`, `pictures/ui/viewed.dart` |
| a picture turned upright | `pictures/ui/box_picture.dart` |
| lists, and which buttons are off | `conversation/ui/message_view.dart`, `canTapList` in `conversation_notifier.dart` |
| a form's parts | `a2ui/parts.dart`, `forms/ui/fields/` |
| what is typed is held, what is wrong, sending, **Not now** | `forms/domain/forms_hub.dart` |
| photos drawn afresh, a video's shape, sending with progress | `forms/services/browser_photos.dart` |
| a file taken out while it is sent is stopped, and let go on the box | `takeOut` and `_follow` in `forms_hub.dart` |
| files the phone forgot | `_lineFor` in `forms_hub.dart` |

## The new scenarios, and what was seen

Each test was run on a copy with the code behind it taken out, and failed.

| Scenario | Test file |
|---|---|
| the app asks nobody but the box; a screen reader finds everything by name; an answer is copied; a key is pasted; signs in words change nothing; a number field holding 0 shows it; a slider stops between whole numbers; a short choice shows its answers; a form says nothing is wrong before it is sent; a clock closed without picking changes nothing | `chat-app-words.test.js` |
| letters the app can't show don't trouble the box; the app is kept by the phone; an address of another version isn't there; an open app takes the new version; the app is waited for; an app that didn't come is tried again; a slow phone isn't cut off; a browser that is too old is told so | `chat-app-opening.test.js` |
| a time is picked on a clock; a time a playlist has as 9:00 is taken; a time can be left empty | `chat-app-form.test.js` |

On Linux, all 34 test files: 1,045 passed, none failed.

## The tests that move

The scenario `a time is picked on the phone's clock` gets the name `a time is picked on a clock`, and `a time that is half typed isn't sent` goes, when the app takes over.

- a box with no key shows how to set the chat up
- the setup page says what is sent and who pays
- the page says that conversations are kept
- the chat opened out of reach tries again when it is opened next
- the page sets the chat up, asks, and waits for Yes
- a double tap on Yes answers only one question
- a tap answers only the question on the page
- the page shows the conversation the box has
- Ask is off while the box works and when a conversation is over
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
- picked files are still there after a reload
- picked files are listed when the phone forgot them
- Edit on a list opens a filled-in form
- a picture that was missed is asked for again
- photos to pick from show as pictures
- the pictures to pick from are in two sections
- a section's title counts the ticks
- one kind of picture has no sections
- only the pictures in view are made
- the page asks whether a playlist's photos go too
- a playlist with no photos of its own is asked about with Yes and No
- Play works in a conversation that is full, and other buttons wait for a new one
- the page draws a list, and sends its taps
- a list isn't lost over a reload
- a list's words are never HTML
- a list of photos shows small pictures
- a list's buttons wait while the box works
- a tap on a list doesn't lose an open form
- a double tap on a list asks once
- an earlier picture doesn't move the page off a list
- photos and videos picked in a form go to the AI by name
- a picked photo is sent at the TV's size
- the page says which files won't show
- a picked file can be taken out
- a video over 200 MB is refused
- a file taken out as it arrives is let go
- a long video can be given up
- files picked in the chat go in a playlist
