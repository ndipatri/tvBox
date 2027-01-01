# Design

## Context

Since `live-pages`, a page on the TV runs and can play a video. On January 1, 2027, the owner asked for a video at the top of their cafe sign, and it was done by hand on that one page: `index.html` and `grind.html` were changed to play an `.mp4`, the video was fitted with ffmpeg on a computer, and the page's `showSeconds` was set to 26 for a video of 25.5 seconds. It played on tvbox: one whole turn was pictured, start to end.

An earlier draft of this plan had a page of the box's website for choosing a video. The owner turned that down: no page for one thing, the chat instead, with tools that show A2UI forms. They then asked that the sign's own phone page (`grind.html`) go too, and the chat's form be the only way.

What is there to build on:

- The chat's AI can show a form (`show_form`, A2UI 1.0 with the box's own catalog, `form.js`) and a list (`show_list`). In a list the box puts the buttons and pictures, and does **Play** itself, with no AI. That is the pattern here: the tool draws all there is to draw.
- A file picked on the phone goes to the box as it is picked, up to 200 MB for a video, to a folder nothing serves (`takeFile`). It is let go when its form or conversation ends.
- `pages/designs.json` says what each part of a design's data is, in words for an AI.
- `pages.change` changes values in one of a page's JSON files in one step, only if they are what the caller says they were.

What bounds it:

- The pages server sends `.mp4` as `application/octet-stream`, with no `Range`.
- Phones film in HEVC, often 4K and sometimes HDR. A page's own files are 20 MB at most by `PUT`.
- mpv keeps the time of each turn: a website is its picture, queued with `image-display-duration` (`logic.js`).
- The player, the website and the chat know nothing of any cafe, and must not.

## Goals / Non-Goals

**Goals:**
- The owner changes everything on the sign in the chat, a video at its top too, with no computer.
- One way to change it from a phone, which the box draws and saves itself.
- What the box learns works for any page and any design.

**Non-Goals:**
- Sound. Trimming, or picking which part of a long video plays.
- Showing all of a tall video on the sign. The space at the top is a little wider than tall, so a tall video shows about half of its height, and **Move the picture** chooses which half. The copy of Mochi's New Year made by hand, smaller and to the right of the board, can't be made this way; the one on the sign stays until another is chosen.
- Videos for the coffees' photos. A GIF from the phone: a photo from the phone is always redrawn as a JPEG. A GIF already on a sign still shows.
- A form for outside agents. They have no phone to show one on, and keep `change_page_data`, `put_picture` and the new `put_video`.

## Decisions

### 1. Two tools, and the box draws both

Both are the chat's own, as `show_form` and `show_list` are, and live in `chat.js` and a new `page_form.js`:

- `choose_video { for }`: a title made of `for`, one field for a video, and **Use this video**. It waits as `show_form` does, and its answer goes to the AI: the name, and that `put_video` takes it for a page, and for the TV `change_playlist_items` when it is on the box or `add_uploads` when it is from the phone.
- `edit_page { page }`: the page's whole form, with **Save**. The AI's turn is over once it is shown, whatever else went on in it, and also when it was the last answer a question may have. Anything the AI asked for after it gets `FORM_FIRST`, as after `show_form`.

Both make the same kind of `{ components, data }` the AI gives `show_form`, and go through the same `forms.read`, so there is one way a form is checked, sent, kept and drawn. `RULES` tells the AI to use `edit_page` for a page `list_pages` says has a form, and `choose_video` whenever a video is wanted and none was named.

`edit_page` doesn't call `choose_video`: that would be a second form on top of the first. They share the field, and the code that puts a video on a page.

Rejected: the AI making the cafe's form with `show_form`, as it does now. It has to read two files and the design, and has left fields out. Rejected: `edit_page` saving through the AI. Each grind would cost money, need the internet and take half a minute, and the phone page that goes did it with neither.

### 2. The field for one photo or video

`PicturePicker` in `form.js`, made only by the box: `read` takes it when the caller says the form is its own, and refuses it from `show_form`. It has `label`, `path`, `takes` (`photos`, `videos` or `both`), and if there are any `now` (the page's present one), `shape` (the room's width over its height), `mover` (the slider that moves it, by its part's id) and `middle` (where that slider starts).

- It isn't in `PARTS`, which is what the AI is told of and what a refusal names, but in a list beside it for the box's own.
- Choosing something new puts its `mover` at `middle`, as the phone page did. Choosing nothing again puts it back where the page has it.
- The phone measures the picture it shows. Where its shape is within 1% of the room's, the slider would do nothing, so `This fits the space exactly.` stands in its place. One from the phone with no preview isn't measured, and keeps the slider.
- Its value is `""`, or one name: of a thing on the box, or `chat-…` for one from the phone. `""` leaves what is there.
- Its options are those of a `MediaPicker`, from `mediaToPick`, of the kinds it takes, and not two files joined by ` + `.
- `takeFile` takes a file for it as for a `FilePicker`, photos redrawn at 1920 pixels by the phone as there. The one before is dropped once the new one has come.
- Its present picture is asked for at `/api/chat/form/picture/<n>`, which counts the `Image`s of a form and now these too. For a video that answers with a still, made by `small_picture.js`.
- On the phone it is a new `picture_choice_part.dart`. The tiles of `media_part.dart` and the line of `files_part.dart` are now in files of their own, which both use. The chosen one is drawn on top, `BoxFit.cover` in an `AspectRatio` of `shape`, aligned by the slider's value, 0 to 100 as CSS's `object-position` has it. A video from the phone has no still, so its name is shown, as it is for a photo from the phone once the page was loaded again.

`put_picture` takes photos from forms by their bytes in memory. One from this field is a file, so the website asks `pickedFile` when there are none.

### 3. What a page's form asks

`designs.json` gets `form` beside `parts`:

```json
"form": [{ "title": "Regular", "fields": [
  { "label": "Name", "at": "beans.json regular.name", "kind": "words", "most": 60 },
  { "label": "Grind", "at": "beans.json regular.grind", "kind": "number", "min": 0, "max": 50 },
  { "label": "The bag", "at": "beans.json regular.photo", "kind": "photo", "folder": "photos", "called": "regular" }] },
 { "title": "The cafe", "fields": [
  { "label": "Picture or video", "at": "cafe.json picture", "kind": "photo or video", "folder": "photos", "called": "cafe", "shape": 1.174, "place": "cafe.json position" },
  { "label": "Move the picture", "at": "cafe.json position", "kind": "slider", "min": 0, "max": 100, "steps": 20, "start": 50 }, …] }]
```

`at` is written as in `parts`. The `shape` is measured on the sign. The data has a picture's name without its `folder`; showing, saving and deleting all put the folder in front. `called` begins the name of a new file, `photos/<called>-2027-01-01-08-15-30.jpg`, by the box's clock, with `-2` and so on if that is there.

A page says whose form it has with `<meta name="tvbox-form" content="espresso-station">` in its `index.html`, read as its description is (`aboutIn`), and only if the box has a design of that name. So a sign from before this has no form, and is told apart from a page that never had one by `list_pages`' way of knowing a design by its description. It can't be offered a video it couldn't play. Rejected: keeping the design's name beside the page. Pages copied from one box to another, or made before this, would have none.

Words have the phone page's limits (60 letters for a coffee, 20 for a line of the name, 50 for the small line) as the check `length`, and are saved with their spaces tidied.

`page_form.js` has no page or cafe in it: `formOf(design's form, page's data)` gives the parts for `forms.read`, and `changesIn(form, shown, filled)` gives what was changed, by file. A value that can't be read as its kind, such as a grind of `"fine"`, is shown empty, and stays as it is unless something is put there. A file or a section that isn't there is all empty. A file that isn't JSON has the form refused, naming it.

### 4. Opening and saving it

Opening: `chat.js` makes the form and sets `talk.asking` as any form does, with `calls: []` and `edit: { page, shown }`. `asking.results` holds the AI's results, if it asked, and otherwise `talk.owed`, so what the AI is owed isn't lost; they go back to `talk.owed` when the form is saved or closed. `POST /api/chat/edit { page }` opens it with no AI, holding `working` while it looks things up: refused without a pass, while the box is busy, and with `NOT_NOW` over an open form. A question waiting for Yes is left undone, as **Play** leaves it. It does not count as a question, and gives the conversation its `host`, which a first question does otherwise.

Closing: **Not now** adds a line to `talk.did`, as the AI has its result already.

Saving, in `sendForm` when `asking.edit` is there, in place of asking the AI:

1. What a form is always checked for, and then what was changed. Nothing: the form closes and it says so.
2. Before the form is taken, and with `working` and the one place for making a video held: the values of each changed section against the page now; that a picked video is one, and its length (`page_video.js`'s first look, a second or so); and the room. Then `notOpen` and `talk.over` once more, as **Not now** or **Start again** may have come meanwhile. Any refusal lets go of both, answers the phone with the reason, and leaves the form as it is.
3. The form is taken, and all its picked files, photos too, are moved out of the chat's folder to the save's own. The conversation says what was filled in, as now, and is busy with `Putting the video on the page, 40%`, in `talk.doing`, which the phone already asks for each second.
4. Photos and the video are made in the save's folder. Nothing is on the page yet.
5. Then, with nothing awaited between: the changed sections are compared again; the page as it was is kept as a version, when a file is about to go also within the five minutes in which `keep` otherwise makes none; the new files are renamed into place (`addFile`); and each changed JSON file is written beside the old one, all of them, before any is renamed over it. A file that wasn't there is made, with only the changed sections. If a step fails, the JSON files are put back as they were read, the new files are taken off, and the page is as it was. Only now is the page loaded again, once.
6. In the same step, the replaced files go, unless the text of any JSON file of the page still has their name.
7. The conversation says `Saved: Decaf, grind.`, by the labels, and shows the page as `see_page` does. If that picture can't be made, only that is left out.

A power cut within step 5 leaves each JSON file whole, old or new, and the version from before. New files nothing names may be left: wasted room, no more.

`drop` today deletes a conversation's files and clears `working`, whatever is going on. A save has its files elsewhere by then, and holds `saving`, which `drop` leaves and every check of `working` looks at too. When the conversation is gone at the end, only the log says how it went: the page, and saved or why not, as it says of any form.

`talk.did` has what was saved for the AI's next question, as with **Play**, and its heading no longer speaks only of Play. The values themselves go to the AI, as they would have if it had asked; never to the log.

While a save is going the chat is busy for other phones, as with any request: for a video, a minute or more. Rejected for now: letting others in meanwhile, which the chat does for nothing else.

### 5. From the sign's code to its form

`codeAddress` gives `http://<the same host>/chat#edit=<page>`, on port 80 as the phone page's link to the chat did. What follows `#` is never sent to a server, so the phone's app reads it: in `main()` before `runApp`, as Flutter may take what follows `#` for a route of its own, and again on `hashchange` in a tab that is open. It keeps it with the other things it keeps through a reload, as it reloads itself for a new version. After the PIN and the first read of the conversation it posts `/api/chat/edit`, again while the box is busy (503) or out of reach, and forgets it once the form is open or the box has refused. It is out of the address as soon as it is read, so neither a reload nor Flutter finds it there. An address like it on some other website could open a form on the owner's phone, and do nothing more: only **Save** changes anything.

A chat that isn't set up yet shows its setup, as it does today, and a guest may now come there by the sign's code. It says that it is for the box's owner. Such a box's sign can be changed by an agent, and the guide says so.

### 6. What goes

- From `pages/espresso-station/`: `grind.html`, `grind.webmanifest`, the three icons, and from `store.js` all that saves. What the sign reads with stays.
- `scheduler/sign.js`. It saved by `store.js`, and would be a second set of rules to keep. An agent has `change_page_data`, which has the same care, and `put_picture`; the guides say how to put a photo on from a computer, and to remove the one it replaces.
- What the phone page did and the form doesn't: the cafe's name drawn over the picture, the grind's minus and plus buttons by halves, the reminder that a new coffee needs a new grind, and WebP and GIF pictures. The picture of the page after a save stands in for the first.
- Their tests, each in the same commit as the test of what takes its place. `README.md` loses the picture of the phone page for one of the form.

### 7. Making the copy

`page_video.js` runs ffmpeg one at a time, as `taskset -c <the last two cores> chrt --idle 0 ionice -c 3 ffmpeg …`, with two threads. Linux then gives it only time nothing else wants, and two of the four cores never have it at all. `nice` alone still takes a share. It is always started through one function, so a test of that one covers every video:

- `ffprobe` first: it is a video, its length, its turn and its colours. Over 2 minutes is refused. That is only what the file says of itself, so what is made is held to 125 seconds and 60 MB too (`-t`, `-fs`), and one that reaches either is refused. So is a file that starts as text, which ffmpeg would take for a list of other files (`startsAsText`, which `small_picture.js` must export); and ffmpeg is held to files (`-protocol_whitelist file`) and to the one format that `.mp4`, `.m4v` and `.mov` all are (`-format_whitelist mov,mp4,m4a,3gp,3g2,mj2`).
- Only the first stream that is really a video, not a cover picture. Two threads each for reading, filters and writing.
- Upright and with square pixels; short side 1080 and long side 1920 at most, never enlarged, and each side rounded down to an even number, which the format needs; 30 frames a second at most; `yuv420p`, `libx264 -preset veryfast -crf 21 -maxrate 3.8M -bufsize 7.6M`, `+faststart`. At 2 minutes that is under 60 MB. `-an -map_metadata -1 -map_chapters -1`, and no other streams.
- HDR (`smpte2084`, `arib-std-b67`) is brought to ordinary colours, after it is made smaller, which saves most of the work: `zscale` to linear light, `tonemap`, `zscale` to BT.709. Debian's ffmpeg has both. Without it the video is grey.

ffmpeg is on tvbox only because another package suggests it, so `setup.sh` names it, and adds `page_video.js` and `page_form.js` to its list of files to copy.

Rejected: the Pi's own encoder, as the Pi 5 has none for H.264. Rejected: mpv for this too, as it is for stills. Its encoding is less used, and HDR there needs the graphics chip, which the TV is using.

It is made in a folder of its own beside the pages (`pages/.making`), on the same disk, so that it is renamed into place by `pages.js` (a new `addFile`, which like `add` never replaces a file and keeps a version first, and which looks again that the page is there and the file isn't, in the same step as the rename). Unlike `add` it doesn't have the page loaded again: that happens 5 seconds after any change, whatever plays, and would cut off the video on the TV for a file nothing names. Changing the page's data does it. At start, `clearLeftovers` clears the folder, by a case of its own.

Room: 60 MB more than `keepFreeBytes` before it is made. A phone's file had its own room checked when it came, and goes as soon as the copy is made, or not.

### 8. Asking for it, and how far it is

`page_video.js` gives `look(file)` (what it is, or why not) and `put(page, name, file, { onPart })`. The chat uses them through the website's options, in the same process. For other agents:

- `POST /api/pages/video { name, file, video }` begins, with a video on the box or a `chat-…` name, and answers 202, or why not.
- `GET /api/pages/video?name=…&file=…` says `{ state: "making", part: 0.4 }`, `{ state: "done" }` or `{ state: "failed", error }`. The last ten are remembered, in memory, and looked up before whether the file is there. After a restart they are forgotten: then a file that is there is answered with 409, and one that isn't can be begun again.

503 while another is made, and a save in the chat says the same words with its form still open.

`put_video` begins it and asks until it is done, for 45 seconds: agents give up on a tool at 60 seconds, some sooner, and the chat's own limit is checked to be longer. Called again with the same page, file and video, it goes on waiting for that one rather than being refused.

### 9. `wholeVideo`

The owner chose that a page's time is set for each page, 10 seconds unless it is. So this is one more thing that can be set, and a page without it is as it is today. New pages get it, as their playlist is made by the box and it does nothing until there is a video.

It is a field of its own and not a value of `showSeconds`. An older box lets an unknown field be, but would skip a playlist whose `showSeconds` is a word.

- When a page has loaded, the box asks it for the length of its longest video, with the rule `live-pages` has for which videos count (not paused or ended aside): at least 100 by 100 pixels, in view. A video whose length isn't known yet is waited for, 3 seconds at most. `Infinity`, or over 10 minutes, doesn't count.
- It goes back with the load's answer, and `player.js` keeps it with the site's picture. `logic.js` gives mpv the longer of it, with half a second more, and `showSeconds`. The half second is there because mpv's clock starts a moment before the page is up. Picture and length come from the same load, so the first turn has it, and after a later load at most the one turn already queued has the old one. Nothing changes in how entries are told apart.
- `hold()` in the page is told to put back to the start the videos that were playing and those in view that have ended, and to play both at the next turn. `hold()` today passes over one that has ended, which would then stay on its first frame for good; a short one can end while the page loads. One the page paused is left alone. It is done as a turn ends and after a load, not as a turn starts, so the first frame is there when the page comes up.
- If the page stops, its picture is shown with the last length: mpv has the turn already, and the page is loaded again within a minute or so.
- When playlists that play together have the same page, `wholeVideo` counts if either has it.
- It has to be let through wherever the fields of a website are named: `websitesOf`, `websiteError` and `sitesOf` in `logic.js`; `tidyFilter`, `filterForPage` and the version in `website.js`; the tools in `mcp.js`; and `chat.js` where it tells whether a playlist changed, which would take a change of only this for none.

Rejected: `edit_page` setting the page's time when a video is chosen. It would change playlists the person wasn't asked about.
Rejected: the page saying when it is done. Every page would need to know the box.

A page that is due isn't loaded again while its video plays, and one whose files changed is, as in `live-pages`.

### 10. Parts of files

`pages.js` knows `mp4` and `webm`, and the pages server answers one `Range` for any file, with 206, 416, and `Accept-Ranges`, with the arithmetic of `fileResponse` in `website.js` taken out to be shared. The rest of that function is for uploads: it looks up their names and lets them be cached. The size is still that of the file once opened, which a save can't change. `If-Range` is answered with the whole file, as pages have no date or tag for it. Several ranges at once are answered with the whole file, which is allowed.

### 11. The sign plays it

`index.html` has a `<video muted loop autoplay playsinline>` beside its `<img>`, and shows the one that `picture`'s ending calls for, both placed by `position`. The `cafe.json` changed by hand works as it is.

## Risks / Trade-offs

- [The TV stutters while a video is made] → Two cores are kept from it, and the rest it has only when idle (7). A test makes it happen and sees that it doesn't. Tried in the rehearsal's image on January 1, 2027, with four cores and a stand-in for the TV that draws 60 times a second on two threads, 722 pictures each time, twice: 2 and 2 late alone, 77 and 10 with an ordinary ffmpeg beside it, 4 and 2 with this one.
- [It takes too long] → Given up after 10 minutes, with the page as it was and words that say so. A test moves the clock. Another holds the work of making a 4K HDR video to so many times that of only reading it, which finds a step put in the wrong order on any computer.
- [What no test here can tell: how many minutes a Pi takes, its heat, and its memory's speed with 4K] → None of these can break the page or the TV's schedule. The log says of each video how long it was and how long it took, such as `Pages: made a video of 0:25 for mochi-cafe in 0:48.`, so the first real ones tell, and the limit of 2 minutes can be changed then. The Pi slows itself at 80 °C.
- [A family video is on a page for anyone on the Wi-Fi to see] → So is every upload and every page today. The form says that anyone on the Wi-Fi can see what is put on a page.
- [Guests can't change the sign any more, and the owner needs the PIN once on each phone] → What the owner asked for follows from it, and is said to them.
- [The chat is busy for other phones while a video is made] → One at a time, 10 minutes at most; they are told so, and the TV goes on.
- [The chat's app grows by a field and is the only way to change the sign from a phone] → An agent can still change everything. The app is tested in a real browser as before.
- [A 4K video over 200 MB is refused] → The phone says so before sending it. Most phones can film or send a smaller one.
- [A sign already on a home screen stops opening] → The address is gone. The chat can be kept on the home screen instead, and the owner is told.
- [Setup is run and the sign's files aren't replaced yet] → The old sign and its phone page go on working. Its own files save it, and the box still takes those.
- [A video that fills the card] → The room is checked first, and earlier versions of pages make way as they do now.

## How the scenarios are tested

- `page-videos`, the TV's time: `tv_time.test.js`, on Linux only, as `live_page.test.js` is. The stand-in for the TV draws for 3 seconds alone, beside an ordinary ffmpeg, and beside the box's own, and the three counts are compared. A second test has programs that want every core all the time, and sees what share each ffmpeg gets of it. If the ordinary one does no harm, as on a computer with many cores, the test has shown nothing and fails saying so; so it runs on four cores of its own, and by itself, after the files that run side by side. Beside it, a plain check that holds anywhere: each thread of the ffmpeg the box started is of the idle kind and on two cores only, as `/proc` has it.
- `page-videos`, the rest: making a copy with the real ffmpeg on small videos the test makes, in the test image (`page_video.test.js`); the routes, parts of files and refusals over HTTP (`pages.test.js`, `website.test.js`), with a stand-in for ffmpeg that can be slow or fail; lengths, ended videos and going back to the start with a real Chromium (`live_page.test.js`); turns with the fake player and pages and a clock the test moves (`player.test.js`); what is refused in a playlist (`scheduler.test.js`).
- `live-pages`, `website-filters`, `hosted-pages`: the tests they have, changed where the rule is.
- `page-forms`: what a form asks and what was changed, as plain functions (`page_form.test.js`), with the repo's designs and a made-up one; opening and saving over HTTP with a stand-in AI that counts what it is asked (`chat.test.js`), a real pages server, a clock the test moves, and stand-ins for ffmpeg and for the picture of a page.
- `box-chat`: the same, and the built app in a real Chromium, as `chat-app-*.test.js` test it now: the field, its cutting, and the address.
- `espresso-sign`: `store.js` and the design's form under Node (`espresso.test.js`), and the sign in the real Chromium.
- `agent-tools`: `mcp.test.js`, with a clock the test moves.
- The rehearsal (`inside.sh`) gets one more check, with everything installed by setup: an agent puts a video with sound on a sign, and its turn on the TV is as long as the video, with the sound gone. Not by the form in the chat: a chat is set up with a real key, which the rehearsal has none of. The check that now compares the sign's files with the repo's loses those that go.

## Getting it onto the box

Setup again (`git pull && sudo bash scheduler/setup.sh`). Then, on the owner's page: the new `index.html` and `store.js`, each old one checked first to be one this plan knows, so no change of the owner's is lost, and `grind.html`, `grind.webmanifest` and the icons taken off. `cafe.json`, `beans.json` and the photos aren't touched, and the page's earlier version has all of it. Then `wholeVideo` on the page in Mochi Cafe, in place of its 26 seconds.

To check afterwards: Mochi's New Year still plays whole at each turn; the sign's code opens its form on the owner's phone; they change a grind, then choose another video, and then go back; the log has no warnings; the TV didn't stutter meanwhile.

Going back: the page's earlier version brings the phone page back, and works with the commit before. That commit plays a playlist with `wholeVideo` at 10 seconds a turn or its `showSeconds`.

## Design review

Twice by a separate reviewer, January 1, 2027, against the code: the first draft, with its page for choosing a video, and then this one. All was settled by changing the plan.

The first, for what is still here:
- BLOCKING: a page that stops can't give its turn back, and a video that has ended would never play again (9); `live-pages` and `website-filters` said otherwise, and now have their own changes here.
- WARNING, all taken: a new file no longer has the page loaded again (7); what told entries apart (9); `put_video` called again after it is done (8); ffmpeg's even sides, formats, threads and limits (7); every place that names a website's fields (9); parts of files (10).

The second:
- BLOCKING: a page with no data yet couldn't be saved (4); four rules of `box-chat` said otherwise, and are changed here; **Start again** would have taken a save's photos and let others in (4).
- WARNING, all taken: taking a form that was just closed, and two openings at once (4); what the AI is owed (4); what comes after `edit_page` in an answer (1); no version kept within five minutes of another (4); a photo put on before its video cut off the TV's (4); two files saved as one (4); where a picture's folder is said (3); what Flutter does with `#` (5); there is no `phone/test/`; what the phone page did that is lost (6), and the picture going back to its middle (2).
- Found sound: that a link can only open a form; that no hosted page or other website can ask for any of it; where a phone's file waits.
