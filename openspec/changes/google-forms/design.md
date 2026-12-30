# Design

## Context

See proposal.md for why. `form.js` (shared by the box and the page) says what a form may have, turns the AI's form into an A2UI 1.0 message, and checks what comes back. `chat-page.js` draws the message with its `DRAW` table and holds what is typed in `form.values`; uploads, `sendForm` and the polling use `form.fields[id]` (`box`, `input`, `wrong`).

A trial outside the repository, December 30, 2026, with `@a2ui/lit` 0.17.3 and `@a2ui/web_core` 0.19.1, on a message made by `form.js` and under the page's own security rules:

- The message was drawn as it is, with parts of our own beside Google's. Nothing was blocked. Words with HTML or Markdown in them show as those very letters when no Markdown renderer is given (the library warns of that once in the console).
- Google's parts are drawn in the page itself, not in a shadow root, so the page's own style reaches them. Left alone, their labels are 13 px and their ticks 16 px in rows of 19 px, too small for a finger.
- With `@checks` in the message, Google's fields say what is wrong from the start, and **Save** still sends. Sending `updateComponents` with a check that always fails shows our words beside a field, and turns a button off. The element, what was typed and its place stay.
- Google's number field shows 0 as empty and loses `7,5`. Its slider moves in whole numbers when it has no steps, and shows 0.25 as 0. Its time field can't tell a half-typed time. None limits the length.
- It draws a moment later, not at once: right after a form of 1,133 px was opened it was 0 px high, then 136.
- A path with a word such as `constructor` in it, which `form.js` allows, draws nothing, and the error comes later, where a `try` can't catch it.
- `updateComponents` for a form that has closed throws.
- The file was 508 KB, 135 KB compressed, with only the parts used.

## Goals / Non-Goals

**Goals:** Google's library draws what it can; our parts sit on it by its own way of adding parts; the box side and the message stay the same.

**Non-goals:** lists; new kinds of parts for the AI; A2UI's code on the box; compressing other pages; the library's own checks or its way of sending taps.

## Decisions

**The box still runs no packages.** `scheduler/a2ui/` has `package.json` and `package-lock.json` with exact versions, `parts.js` (our parts and the few functions the page calls) and `build.sh` (`npm ci --ignore-scripts`, then esbuild into `scheduler/a2ui.js`). It is run on a Mac when a version or `parts.js` changes, and what it makes is committed. The box's Node only reads the file and sends it. Rejected: building on the box, which needs npm and the internet at setup. Rejected: loading it from a public site, which the page's rules forbid and which fails when the internet is down.

**The file says what it was made from.** Its first line has a SHA-256 of `parts.js`, `build.sh`, `package.json` and `package-lock.json`. Beside it is one of the rest of the file. A test works both out again and compares, so a change to `parts.js` that wasn't built, or one made by hand in the built file, fails without npm or the internet. It can't prove the file came from those sources: building it again and getting the same file does, which is done in the pull request. esbuild keeps the licenses' notices at the end of the file (`--legal-comments=eof`), and is given `--target=safari16.4,chrome111`, the oldest that can draw it; those that packages have only as a file go in `scheduler/a2ui/LICENSES.txt`, made by `build.sh`, and NOTICE names it. `scheduler/a2ui/node_modules` goes in `.gitignore`.

**It is its own address, not in the page**: `/chat-a2ui-<first 16 of the file's SHA-256>.js`, from `chatFile`, with `Cache-Control: public, max-age=31536000, immutable`. The page is made afresh each time, so it names the new file after an update. `chatFile` gets the request's `Accept-Encoding`; the file is compressed once with gzip, at the first ask, and both kinds are held. Not Brotli: browsers don't take it over plain http from a home address, though they do from `localhost`. `Vary: Accept-Encoding` goes with it. In the page it would be 500 KB with every visit, as the page has a new nonce each time.

**The page loads it when the conversation opens**, by a `script` element with the page's nonce; `script-src` stays that nonce alone. It is loading, ready or failed:

- *Loading*: a form's place is empty but for **Not now**. The form is drawn as soon as the script has run.
- *Failed*: `onerror`, 20 seconds gone, or a script that ran and left no `window.tvboxA2ui`, as on a phone too old for it. A form's place says `The form didn't load. Trying again…`, and a new `script` element is tried 5 seconds later while a form waits.

The rest of the page has no use for it.

**A form that waits is still the page's form.** `drawForm` sets `form` as it does now, with `drawn: false` and the held values in it, so **Not now**, the scrolling and what was typed work as usual. `drawn` turns true as `open` is called, not when it is done, so the next look a second later doesn't open it twice. `drawForm` leaves early only for the same id that is also `drawn`. If the library can't draw a form (`open` fails), its place says `This form can't be shown. Tap Not now, and ask in words.`

**One small door between the two.** `parts.js` puts one object on `window`, `tvboxA2ui`, with one function: `open({ message, values, into, own, changed, tapped })`. It gives a promise, kept when every part is on the page at its full size and refused when any can't be drawn, of `{ say(id, words), off(on), halfTyped(id), elementOf(id), close() }`. Only `chat-page.js` calls it, and only `parts.js` knows Google's names, so a new version of the library changes one file.

- `open` copies the message for the library. It takes out the `@checks`, and gives each value a path of its own, `/v0`, `/v1` and so on, with the held value or the form's own in it. So no path the box allows can trouble the library. A change calls `changed(id, value)`, which does what `set` does now.
- It knows all the parts are there when each has finished its update and one frame has passed with none added. An error in drawing, also one that comes later, refuses the promise. The page scrolls to the form's top then, once, if that form is still the one open. The names of files and `showShapes` wait for the same moment.
- `say` and `off` send `updateComponents` with a check of our own function, `tvboxNever`, which is always false, or with none. `off` sends only when it changes, as the page asks each second.
- After `close`, all of them do nothing. A photo that fails after **Not now** is such a case.
- `halfTyped` looks at the field when a button is tapped, as no event comes from a time with only its hour typed.
- A tap on a button calls `tapped(id)`, and `sendForm` goes on as now: `valueNow`, `wrongWith`, `tvboxForm.tapped`. The message to the box is still made by `form.js`, from the message as the box gave it, so the library's own, which has numbers as text, isn't used.
- `elementOf` finds a part by its id (`data-a2ui-id`), to scroll to the first that is wrong.

Rejected: using the library's checks. The page and the box must say the same thing, and `wrongWith` is what both use.

**What is Google's and what is ours:**

| Part | Drawn by |
|---|---|
| Column, Row, Card, Divider, Text, Button, CheckBox | Google's, as it is |
| TextField | Google's, with 500 letters at most, 3 rows, and no filling in by the browser set on its element after it is drawn. A number field is ours: a text field with the number keyboard |
| ChoicePicker | Google's for several answers, and for a needed one of up to 6. Ours, a menu, for the rest: Google's can't be put back to nothing, and a long one fills the screen. `open` looks at the checks and the answers, and gives the menu's the name `ChoiceMenu` in its copy |
| Slider | Google's. With no steps, `step` is set to `any` after it is drawn, and then the value again, as the browser had already rounded it |
| DateTimeInput | ours: it must see a half-typed time (`validity.badInput`) |
| Image, DayPicker, PhotoPicker, FilePicker, MediaPicker | ours: the box's pictures need the pass, and the library has no such parts |

Ours extend the library's own `A2uiLitElement`, each with a Zod schema, in one `Catalog` named `tvbox:form-1`. The ones that hold uploads or pictures keep today's code: `parts.js` draws an empty element and the label and the words for what is wrong, and `own[component](part, element)` in `chat-page.js` fills it once. So the upload code stays where the pass and the polling are.

**The library refuses a message with anything it doesn't know**, so a part's schema and `form.js`'s `PARTS` must agree. The scenario with every part and everything it may have holds them together: its form is built from `PARTS`, and fails when one is added to `PARTS` and not tried.

**The look** is the page's own style, with every `--a2ui-*` colour the parts use set to one of the page's, as the library's own need a newer phone. Its rules start with `#form`, to win over the library's. Today's sizes stay: fields of the page's 18 px, ticks of 24 px in rows of at least 40 px, 15 px for what is wrong, equal columns in a row, captions upright.

## How the scenarios are reached

Forms can't be tested on stand-in elements any more, as the library needs a browser. A new helper, `scheduler/tests/browser.js`, starts Chromium with `--remote-debugging-pipe` and talks to it with Node's own modules, so tests need no packages. In the trial that took 0.5 s to start, on Linux and on a Mac, and 10 ms a page. `--lang=en-US` is given, as a time is typed as the language has it, and `--no-sandbox` only as root, as in the image. It finds `chromium` on Linux and Chrome on a Mac, with a new empty profile, and a test file that finds neither fails saying so. Tests on Linux run in the rehearsal's image, `tvbox-e2e`, which has Chromium as the box does; the older `tvbox-node-tests` has none and isn't used any more.

`form-page.test.js` has the 34 tests that draw a form, moved from `chat.test.js` with their names (the list is in tasks.md), and the new ones. Each opens the real page from a real box server with the stand-in AI, and taps and types as a person does. One browser serves the file, with a context of its own (`Target.createBrowserContext`) for each phone. An error on the page, or anything its rules block, fails the test; the library's one warning about Markdown doesn't. What they need besides:

| What | How |
|---|---|
| A reload | `Page.reload` in the same tab, as what was typed belongs to the tab. A phone that forgot is a new tab in the same context |
| An answer that is held, or fails | `Fetch.requestPaused`, then go on or fail |
| Picking files | `DOM.setFileInputFiles` with real files: PNGs made with `zlib` at the size needed, a sound MP4 of a few KB committed to `scheduler/tests/files/`, and a file over 200 MB that is only a length on the disk |
| Pictures in view | scrolling the page |

`withChat`, `formOf` and the other helpers both files use move to `scheduler/tests/chat-box.js`. `chat.test.js` keeps the other tests on its stand-in elements, where no form is drawn. The library's address and headers are tested there, over HTTP.

## The rehearsal

It runs `setup.sh` and `website.js`, which this touches. New checks: `/opt/tvbox/a2ui.js` is there, and the address the chat page names gives it, compressed, on the box's OS.

## Risks / Trade-offs

- [The library changes often and is below 1.0] → one exact version, one file that knows its names, and tests in a real browser.
- [A fault or something harmful in an outside package] → exact versions with their hashes in the lock file, no install scripts, nothing run on the box, and a page whose rules let it talk to the box alone. It could still reach what the page can: the pass and the conversation. So an update is a pull request of its own, and never automatic.
- [A bigger page on a slow phone] → loaded once and kept; the conversation doesn't wait for it. Tried on the owner's phone before the merge.
- [A phone older than iOS 16.4 or Chrome 111 can't run it] → the form's place says it didn't load, and asking in words still works. What the owner has is tried.
- [Android and iPhone differ from Chromium on Linux] → the clock, the number keyboard, picking photos and zooming are tried on a real phone.
- [Moving 34 tests could lose what they prove] → they move first, against today's drawing, and must pass there before it is replaced. They find a field by its label and read what the browser shows, so the same test does for both.

## Getting it onto the box

Setup on both boxes, which needs the owner's yes: `cd ~/tvBox && git pull && sudo bash scheduler/setup.sh`. Then the chat on a phone: `Edit` on a playlist opens a filled-in form that saves. The status line and the first lines of `~/video-scheduler/scheduler.log` are as usual. A conversation ends with the restart, as always. Going back is setup on the commit before.

## Design review

One round, December 30, 2026, by a fresh reviewer against the code and the library, with trials in Chromium. The approach held.

- BLOCKING, all four settled above: a form would no longer open at its top, as the library draws later; a reload could say the form didn't load while it was still loading; what the page's form is while it waits wasn't said, and **Not now** would have failed; a slider at 0.25 with no steps stood at 0.
- WARNING, all settled: no way to see a half-typed time; parts couldn't tell that a choice is needed; `say` after a form had closed threw; paths such as `/a/constructor` drew nothing; the older test image has no browser; 34 tests draw a form, not 27, and some need real files; gzip wasn't named; ticks would have been too small.
- SUGGESTIONS taken: no stand-in for the library in `chat.test.js`; where shared helpers go; a hash of the built file too; `.gitignore`; the oldest phones; the language of the test browser.
- Not checked by it: a real phone, a screen reader, and `build.sh`, which doesn't exist yet. The tasks have each.
