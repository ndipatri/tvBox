# Design

## Context

See proposal.md for why. Today `chat-page.js` holds the page as plain HTML and JavaScript. It polls `GET /api/chat/talk`, draws the messages, and draws A2UI 1.0 messages for forms (`form.js`, catalog `tvbox:form-1`) and lists (`list.js`, `tvbox:list-1`) with code of its own. `form.js` is also in the page, so the page and the box say the same about what is wrong.

Trials outside the repository, December 30, 2026, with Flutter 3.35.5 and Chromium 156 on Linux. The newer Flutter that Google's library needs was not on the Mac, so **the library itself has only been read, not run**:

- A small app opened over plain `http` at a name other than `localhost`, and was ready 0.5 s after opening, on the same computer.
- Over `http` a page isn't a "secure context". There is no service worker and no `caches`, and Chromium gives `not-from-secure-origin` as the reason it can't be installed. Flutter then also takes its full CanvasKit (2.8 MB compressed) and not the smaller one for Chromium (2.1 MB).
- An app with one page was 3.4 MB as sent: CanvasKit, and 0.5 MB for the app.
- It ran with a nonce for scripts and styles, `'strict-dynamic'` and `'wasm-unsafe-eval'`, with nothing blocked, when the nonce is in Flutter's own setting `nonce`.
- Left alone it asks Google for Roboto and for emoji. With `fontFallbackBaseUrl` it asks the box. **A file of letters that isn't there is asked for again with every drawing**: 168 times in 10 drawings. After any answer of 200, even an empty one, it is asked for once. The 12 files of colour emoji are 2.0 MB together, and a phone gets only those it needs.
- With `ensureSemantics()` every part is in the browser's own tree of names. A test typed in a field and tapped a button found by their names there, as in any web page.
- Without a secure context there is no `navigator.clipboard`, and Flutter's own **Copy** then copies nothing. At `localhost` the same app copies.
- `SelectionArea` adds an empty `<style>` without the nonce. When that is blocked, nothing of the app is drawn.
- When the app's own script isn't there, Flutter's `load()` still says all is well. Only an error on `window`, caught on its way down, tells.
- Two builds from different folders gave the same files, but for the service worker's and `.last_build_id`, which aren't used here.
- Dart called `form.js` in the page (`globalThis.tvboxForm`) and got its words back.

Read in `a2ui_flutter` 0.8.0 and `a2ui_core` 0.12.0. It has had 9 releases since November 4, most of them with breaking changes, and needs Flutter 3.47:

- It takes A2UI 1.0 with the parts and values in `createSurface`, as the box sends them, and catalogs of one's own, whose parts are a name, a schema and a function that gives a widget.
- `Text` draws simple Markdown, in small print too, where `A2uiMarkdown` doesn't reach.
- A number field refuses a comma. A text field has no longest length.
- A slider with no steps moves in whole numbers when its range is over 1.
- A choice of one is a row of dots, and can't be put back to nothing.
- The time field writes `HH:MM:SS`, can't read `9:00`, and can't be emptied.
- With checks in the message, fields say what is wrong from the start.
- `Image` fetches without the pass.
- `Row` gives each part at most an equal share, and never wraps. Its layout, copied and tried at 390 px, broke four buttons' words in two.
- `updateComponents` replaces a part whole, so all its fields go along each time. A catalog has to say it is for 1.0. A check that fails with no words says `Validation failed`.

## Goals / Non-Goals

**Goals:** one Flutter app does all the chat page does; Google's library draws forms and lists where it can; the box's side stays as it is; the box still runs nothing but Node's own modules.

**Non-goals:** HTTPS; app stores; opening with no box in reach; new parts for the AI; the visitor page; the signs.

## Decisions

### A small trial decides first

Before the rest is built, a small app with the PIN, the conversation, typing and one form, drawn by the library from the box's real messages, is tried on the owner's phone, on a practice box, over `http`. It has to pass all of these, or the work stops and the owner decides:

- the keyboard opens at the first tap in every field, doesn't cover it, and doesn't zoom the page;
- what is typed, corrected by the phone, or dictated arrives as it should;
- the conversation scrolls smoothly, and a long press selects words;
- a key can be pasted in Settings, and an answer copied;
- a photo can be picked;
- the first opening takes under 15 seconds on the home Wi‑Fi, and later ones under 4.

An open fault in Flutter ([110284](https://github.com/flutter/flutter/issues/110284)) says that the keyboard doesn't open on some iPhones, so an iPhone is tried too if the owner wants the chat on one. The trial also settles what was only read about the library.

### The source and what is built from it

`phone/` has the app, with its Flutter version in `.fvmrc` and every package's version in `pubspec.lock`. `phone/build.sh`, run on a Mac, builds it (`fvm flutter build web --release --no-web-resources-cdn`) and writes `scheduler/chat-app/`, which is committed. The box needs no Flutter and builds nothing. Rejected: building on the box, which has no room or time for it. Rejected: building in GitHub's own service and fetching the result, which is one more thing that can be out of step with the code.

`scheduler/chat-app/` has only what is used: `flutter.js` with the build's settings, `main.dart.js`, CanvasKit's full kind (its script and its WebAssembly), `FontManifest.json`, `AssetManifest.bin.json`, the icons' letters, `shaders/ink_sparkle.frag`, our letters, and Flutter's file of licenses. `build.sh` copies these by name and fails when the build has a file that is neither on that list nor on the list of those left out (the service worker's, the other kinds of CanvasKit, the symbols, the sample icons). Each is compressed once by the build (gzip, with no date in it) and kept only so, about 7 MB in all, of which 3 are signs and emoji. `files.json` names each with its type and SHA-256, and has the app's **version**: the first 16 letters of a SHA-256 over them all. A new build adds about 1 MB to the repository, as CanvasKit changes only with Flutter.

`files.json` also has a SHA-256 of the sources (`phone/lib`, `phone/web`, `phone/fonts`, `pubspec.yaml`, `pubspec.lock`, `.fvmrc`, `letters.txt`, `build.sh`, and `gather.js`, its last step). A test works out both again, so a change that wasn't built, or a file changed by hand, fails without Flutter. It can't prove the files came from the sources: the review builds again and compares.

`setup.sh` copies the folder as it does `pages/`: beside the old one first, then in its place. What decides `needs_setup` looks at `scheduler` already, so a new build counts.

### How the page opens it

`GET /chat` gives a small page, made by `chat-page.js`: the names, icons and manifest of today, `Opening…`, a script that starts the app, and `form.js` as the box has it, in the page as today. It isn't in the app's files, so the page and the box always check alike. The files are at `/chat-app/<version>/<name>`, with `Cache-Control: public, max-age=31536000, immutable`. Another version or name is a 404 with `no-store`. A phone that doesn't take gzip gets the file unpacked. The page itself is `no-store`, so it always names the version the box has. The manifest and icons stay as they are.

Its rules: `default-src 'none'; script-src 'nonce-…' 'strict-dynamic' 'wasm-unsafe-eval'; style-src 'nonce-…' 'sha256-47DEQpj8HBSa+/TImW+5JCeuQeRkm5NMpJWZG3hSuFU='; connect-src 'self'; font-src 'self'; img-src 'self' blob: data:; media-src blob:; manifest-src 'self'`, and the rest as today. The hash is that of an empty style, for `SelectionArea`. What is new besides is running WebAssembly, letters from the box, `data:` pictures, and scripts that the page's own script loads. A text from the AI can't become a script in Flutter, which draws text and has no HTML.

The starting script does this:

1. It compiles a WebAssembly module of a few bytes. When that can't be done, it says the browser is too old. It doesn't ask for WebGL, as Flutter also draws without it.
2. It fetches all the files the app needs before it can draw (`files.json` names them) and reads them piece by piece, so it knows whether anything is still coming. Only when nothing has come for 20 seconds, or a file fails, does it say `The chat didn't load. Trying again…`. It asks again for what is missing after 5 seconds, then 10, then every 30, **without loading the page again**, as a page loaded while the box is away is the browser's own error page, and our script is gone.
3. A 404 means the box has another version. It then fetches `/chat`, and only when that comes does it load the page again.
4. It starts Flutter, which gets the files the phone has just kept. It listens for errors on `window` on their way down and for promises nobody took, as Flutter's `load()` doesn't tell of all. An error before the first drawing counts as a file that failed: the page is loaded again after the same waits, once `/chat` can be fetched. That count is kept in `sessionStorage`.

The first drawing takes the words away.

`GET /api/chat` gets one more field, `app`, with the version, and the page has the one it was made with. The app asks for it when the phone comes back and when it had lost the box, beside `/talk`. When the two differ it loads the page again, once for each version (kept in `sessionStorage`), so a fault can't make it go round. It doesn't wait for an open form: setup starts the box's website again, and conversations and their forms end with that, today too. What is typed in the chat's own field is held in `sessionStorage`, and is there after.

### Copying and pasting

Over plain HTTP a page can't use the clipboard by itself. `SelectionArea` is used for selecting, with a menu and copy keys of our own: they put the words in a hidden field and call `document.execCommand('copy')` within the tap. Pasting goes through the browser's own paste into the field Flutter types in, never through Flutter's **Paste**. The trial on the phone shows whether the phone offers it there. If it doesn't, the fields for the key and the PIN are the browser's own, set into the page, as the key has to be pasted. If selecting is poor on a phone, a long press on a message offers to copy all of it.

### Letters

Roboto (Latin, Greek and Cyrillic, one variable file) is in the app as its main letters, so the look is the same on every phone. Emoji and common signs (arrows, ticks, stars) are files the engine asks for when it needs them, by the names it has for them, under `fontFallbackBaseUrl`. `phone/letters.txt` names those files with their hashes. `build.sh` checks that the engine it built with still asks for each, and fetches one from Google only when it isn't in `scheduler/chat-app/` already.

For a script the app doesn't have, the box answers the engine's request with 200 and nothing in it, marked to be kept, and the engine stops asking. The names it may ask for are in `files.json`, so any other name is still a 404.

### Inside the app

Ports and adapters, as the owner's own rules for Flutter ask. Three parts, each with `domain`, `ui` and, where it meets the outside, `services`:

| Part | What it knows |
|---|---|
| `access` | set up or not, the PIN, the settings, the pass |
| `conversation` | messages, what the box is doing, questions, lists, the day's cost |
| `forms` | the open form, what is typed and held, what is wrong, picked photos and videos |

- A **hub** for each has the rules and sends events (sealed classes). A `ChangeNotifier` turns them into what the widgets show. No widget knows a hub. All are made in `main` and given by constructor.
- The hubs meet the outside through small interfaces: `Box` (the addresses in `chat.js`), `Kept` (`localStorage` and `sessionStorage`), `Photos` (picking, turning upright, making smaller, a video's shape, sending with progress), `FormRules` (`form.js`), `Clock`. Their adapters use `package:web`, and are the only code that does.
- `Photos` hands the browser's own `File` to `XMLHttpRequest`, as today. A video of 200 MB is never read into the app's memory. Packages for picking files were rejected, as most of them do that.
- `form.js` stays the one place that says what is wrong with an answer and that makes the message for the box. Rejected: the same rules again in Dart, which would drift from the box's.
- The pass stays in `localStorage` under the name it has, so no phone is asked for the PIN again after the update. What is typed in a form stays in `sessionStorage` as it is.

Where this differs from those rules: no `go_router`, as there is one address and nothing to link to; and the box is reached with `fetch` behind the `Box` interface, as the package they name isn't part of this project.

### Google's library behind one door

Only `phone/lib/a2ui/` knows its names. It has one widget, `Drawn`, that takes a message, the values, what is wrong beside each part, whether buttons are off, and calls back with a changed value or a tap. A new version of the library changes that folder only.

- It copies the message, takes out the checks, and gives every value a path of its own (`/v0`, `/v1`), holding what is typed.
- What is wrong is shown by `updateComponents`, with the whole part and a check of our own function that is always false, with our words; a button is turned off the same way. This was tried with the web library, not with this one. If this one can't, the words and the button come from tvBox's own parts, which read them from `Drawn`.
- The message for the box is made by `form.js` from the message as the box sent it, never from the library's.
- One message is one surface, taken down when the form closes. A list is a surface too, drawn once and kept with its place in the conversation.
- An error in the library doesn't take the page down: the form's place says `This form can't be shown. Tap Not now, and ask in words.`, and a list's says `This list can't be shown.`

| Part | Drawn by |
|---|---|
| Card, Divider, List, CheckBox | Google's |
| Column | ours: the room between its parts, which Google's has none of |
| Row, and a Button | ours: a row of buttons has to wrap, a picture in one is 60 px wide, **Delete** is red, and a screen reader hears a button once |
| ChoicePicker | Google's for several answers, and for a needed one of up to 6; ours, a menu, for the rest |
| TextField | ours, for its longest length, the comma, and no filling in by the phone |
| Text, Slider, DateTimeInput, Image | ours, for the reasons in Context |
| DayPicker, PhotoPicker, FilePicker, MediaPicker | ours; the library has no such parts |

A field with something wrong isn't marked so for a screen reader, neither in Flutter nor in Google's parts. Ours and a wrapper around Google's say it. Flutter gives a field's value to the browser only while the field has the keyboard, so a filled-in field also says what it holds as its description.

Our schemas and `form.js`'s `PARTS` must agree, as the library refuses what it doesn't know. The scenario with every part and everything it may have is built from `PARTS`, so one added there and not here fails.

The clock is Flutter's own, with **Clear** beside the field when the time isn't needed. Rejected: the browser's time field inside Flutter's page, which is a second kind of field with its own scrolling and look. A time can't be half picked any more, so `Pick the whole time.` is no longer said by the page. The box still refuses one that isn't whole.

### What must not be lost

Behaviours of today's page that aren't seen in its look, each in the code because something went wrong once: a question takes no tap for its first 1.2 seconds; a tap answers the question on the page and no other; one picture at a time is fetched, those in an open form first, and only those in view; a new form or list is read from its top and then left alone; the pictures arriving don't move the page off a list; a file taken out while it is being sent is stopped, and let go on the box; Enter sends, and Shift and Enter makes a new line; a phone that was locked reads what it missed. `tasks.md` has them as a list to be ticked against the code.

### Screen readers

`ensureSemantics()` is called at the start. Flutter otherwise waits for a hidden button that few people find. It costs some time with each drawing, which the trial on the phone will show.

## How the scenarios are reached

`scheduler/tests/browser.js` starts Chromium over `--remote-debugging-pipe` with Node's own modules, and finds things **by role and name** in the browser's accessibility tree. HTML and Flutter both have one. Buttons, text fields and ticks are the same in both. Some parts aren't: a menu is a `combobox` today and a button with a menu in Flutter, a slider's value is a number today and `25%` in Flutter, and the clock and the sections differ too. For those the helper has one function per kind of part (`choose`, `sliderAt`, `setTime`, `openSection`), with a way for each page, so the tests themselves are the same. The tests that use the page move there first and pass against **today's** page. Then the app has to pass the same tests. That is what shows nothing was lost.

They run on the app as committed, so Linux, the rehearsal's image (`tvbox-e2e`, which has Chromium) and the owner's Mac need no Flutter. They are Node tests with the scenarios' names, as the project asks. The page is opened at a name that isn't `localhost` (`--host-resolver-rules`), as a phone has no secure context either. Files are split so that several run at the same time, each with a browser of its own, and none takes over a minute.

| What | How |
|---|---|
| A reload; a phone that forgot | `Page.reload` in the tab; a new tab in the same context |
| An answer that is held, slow or fails | `Fetch.requestPaused` |
| Picking files | `Page.setInterceptFileChooserDialog`, then `DOM.setFileInputFiles`, with a PNG made with `zlib`, a sound MP4 of a few KB, and a file over 200 MB that is only a length on the disk |
| What is drawn, such as letters | what was asked for, and a picture of the page compared with one without the sign |
| A browser that is too old | `WebAssembly` taken away before the page's scripts run |
| Copying | a drag over the words, the copy keys, then a paste into the chat's own field |
| Another version of the app | the box server stopped, and started again on a second folder with another `files.json`, as setup does |
| An app that comes slowly | the box server sends a file in pieces, with waits; the page's 20 seconds are made short for the test |

No Dart tests: every rule is seen through the page, and Flutter isn't in the image the tests run in. `fvm flutter analyze` must have nothing to say.

## The rehearsal

It runs `setup.sh` and `website.js`, which this touches. New checks: `/opt/tvbox/chat-app/files.json` is there, the address the page names gives the app compressed on the box's OS, and an older version's address is a 404.

## Risks / Trade-offs

- [Typing in a phone's browser is Flutter's weak spot] → the trial on the owner's phone comes first, and can stop the work.
- [A slower first opening, and again after each update of the app] → under 6 MB, kept by the phone, with `Opening…` meanwhile. A phone may throw it away when it is short of room, and then gets it again.
- [The library is below 1.0 and changes every week or two] → exact versions, one folder that knows it, updated by hand when it's worth it.
- [Outside packages in a page that holds the pass] → few of them, exact versions with hashes, nothing run on the box, and rules that let the page talk only to the box.
- [Everything is rewritten at once] → the moved tests, the list of what must not be lost, and the owner's use of a practice box before the merge.
- [No signs of other scripts] → said in the proposal; more files of letters can be added later.
- [The Mac needs Flutter 3.47 or later, 2 to 3 GB, with 12 GB free] → downloaded only when the owner agrees.
- [Android still has only a shortcut in the browser] → the owner's choice, and the same as today.

## Getting it onto the box

Setup on both boxes, which needs the owner's yes: `cd ~/tvBox && git pull && sudo bash scheduler/setup.sh`. Then on a phone: the chat opens without asking for the PIN, a question is answered, and **Edit** on a playlist opens a filled-in form that saves. The status line and the first lines of `~/video-scheduler/scheduler.log` are as usual. A conversation ends with the restart, as always. Going back is setup on the commit before, which brings today's page back.

## What the trial app showed

December 30, 2026, before a real phone: a small app with Flutter 3.50.4 (1.2 GB on the Mac, web parts only) and `a2ui_flutter` 0.8.0, on a practice box with a scripted AI, in Chromium over `http` at a name that isn't `localhost`, posing as an Android phone and as an iPhone. It isn't in the repository.

Works as planned:

- The library takes the box's messages as they are, once values have paths of their own and the checks are out. Our own parts sit beside Google's in one catalog.
- Words beside a field come from `updateComponents` with a check that is always false. Buttons were turned off that way while files were sent, but no test looked at them then.
- A form with one of every part was filled in and sent, and the box got every value it was given, `7,5` as 7.5 and an untouched 0 among them. No day and none of the box's own photos were picked.
- Two photos and a video went from the browser's own picker to the box. A video is handed on as the browser's own `File`.
- A long press selects a word, and our **Copy** puts it on the clipboard. Pasting with the keyboard's paste command works in the chat's field.
- Nothing was blocked by the page's rules, and nobody but the box was asked. The app is about 4.2 MB compressed with three files of Roboto.

To do differently, each found by a fault:

- **`autofillHints: null` on every field.** Otherwise Flutter keeps a hidden browser form with what was typed after the field has gone, the PIN in plain letters among it.
- On Android, touching the menu clears the selection before **Copy** runs, so the last words selected are held.
- A choice's labels come from the library wrapped (`ResolvedBinding`), and must be taken out before they are shown.
- A button's words have to take the button's own colour, so our Text sets no style of its own for `body`.
- Buttons, fields and the rest of Material are now in the package `material_ui`, no longer in Flutter itself.

Not covered there: emoji (the trial has no files for them), a real phone, dictation, and scrolling on one.

December 31, 2026, on the owner's phone (Android, Chrome 159), over the home Wi‑Fi. The owner says it worked. The trial's own notes show:

- the first opening took 1.0 second, with all 4.2 MB fetched, and the second 0.9 seconds, with nothing fetched but the page;
- the chat was set up, a form was drawn, and two questions were answered;
- a long press and **Copy** put the words on the clipboard;
- no fault, and nothing blocked by the page's rules.

The notes can't show how typing, dictating and scrolling felt: for those there is the owner's word. They show a form drawn twice and never sent, and no photo sent from the phone. An iPhone wasn't tried.

The owner chose to go on without a photo sent from the phone. Task 4.5 tries it on the phone as soon as the app can send files, and task 6.6 again before the merge.

## Design review

One round, December 30, 2026, by a fresh reviewer against the code and the library's source, with trials in Chromium. The approach held.

- BLOCKING, both settled above: copying does nothing over plain HTTP, and selecting broke the app under the page's rules; the retry could cut off a slow download, and could leave the page for the browser's own error page.
- WARNING, all settled: a form can't outlive a setup, so waiting for one was dropped; Google's row broke the words on a list's buttons; not every part has the same name and role in both pages; what is wrong isn't said to a screen reader by itself; four checks outside the plan look at `/chat`; the manifest and icons are asked for each time; the list of files was incomplete.
- SUGGESTIONS taken: no need for WebGL; an empty answer is enough for missing letters; what `updateComponents` and a catalog need.
- Not checked by it: the library running, as it needs a newer Flutter; any real phone; picking files. Tasks 1.2 and 1.3 have the first two, and 2.1 the third.
