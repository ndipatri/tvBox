# Design

## Context

Since `live-pages`, a page on the TV runs and can play a video. On January 1, 2027, the owner asked for a video at the top of their cafe sign, and it was done by hand on that one page:

- `index.html` and `grind.html` were changed to play an `.mp4` named as `picture`. The repo's design (`pages/espresso-station/`) can't.
- The pages server sends `.mp4` as `application/octet-stream`, with no `Range`. So the page fetches the whole file first, to be able to go back to its start.
- The page's `showSeconds` was set to 26 for a video of 25.5 seconds, and the page goes back to the start when the box pauses its video.
- The video was fitted with ffmpeg on a computer.

It played on tvbox: one whole turn was pictured, start to end. What this plan does is make each of these the box's own work.

What bounds it:

- A page on port 8090 can't change the box (403 by `Origin`), nor read the website's answers, as there are no `Access-Control-` headers. Pages can have scripts from anywhere, and the uploads can be family videos.
- The settings page was removed on purpose, and is not to come back.
- A file saved on a page with `PUT` is 20 MB at most. Phones film 100 MB a minute and more, in HEVC, often 4K and sometimes HDR.
- mpv keeps the time of each turn: a website is its picture, queued with `image-display-duration` (`logic.js`).

## Goals / Non-Goals

**Goals:**
- The owner puts a video on the sign from a phone, with no computer and no agent.
- What the box learns works for any page. Nothing in the player or website names a cafe.

**Non-Goals:**
- Sound.
- Trimming, or picking which part of a long video plays.
- Showing all of a tall video on the sign. The space at the top is a little wider than tall, so a tall video shows about half of its height, and **Move the picture** chooses which half. The copy of Mochi's New Year made by hand, smaller and to the right of the board, can't be made this way; the one on the sign stays.
- Videos for the coffees' photos.

## Decisions

### 1. The video is chosen on a page of the website, not of the sign

`/video?page=mochi-cafe&back=grind.html` on port 80, in a file of its own (`video_page.js`), as the chat's is.

Only there can the videos on the box be shown and one be put on a page without giving every hosted page the same. Served by the pages server instead, any script on any page could read the family's videos. Rejected too: having the sign's phone app send the phone's video itself. It would need a way through the same wall, and the box's own videos would still be out of reach.

It is not a settings page: it lists videos, and its only change is a new file on the page it was opened for. It is linked only from a page's own phone app. The spec that says what pages there are names it.

It lists what `GET /api/everything` gives, videos only, with the stills of `GET /api/uploads/picture`. Those are made one at a time and refused when 16 wait, so each is asked for as it scrolls into view, and again after a refusal. Titles and lengths are known only for GitHub's videos; an upload has its file's name, without the number in front. All of it is put in as text, never as HTML. It follows what the chat's page does against being framed.

### 2. Going there and back

`back` is a file the page has, found as the pages server finds one. Anything else, or a page that isn't there, is 404. The page builds the address to go back to from its own `location.hostname`, the pages' port, the page, the file, and `#video=photos/video-2027-01-01-08-15-30.mp4`. It names the file too, by the phone's clock, with `-2` and so on after a 409. So no address in the link is ever followed.

The phone app takes only `photos/` and a plain file name ending in `.mp4`, and only if its own page has it, asked with `HEAD`, after it has first read the sign. It shows it as a picture that isn't saved yet. It doesn't save by itself: a link on some other website could otherwise change the sign. Then it takes the `#…` out of its address, so a reload doesn't choose it again.

Left: if the owner never taps **Save**, the file stays on the page and nothing shows it. The same is true today of a photo whose save fails half way. Deleting what nobody names isn't safe, as another phone may be about to name it.

### 3. Making the copy

`page_video.js` runs ffmpeg with `nice -n 19`, two threads, one at a time:

- `ffprobe` first: it is a video, its length, its turn and its colours. Over 2 minutes is refused. That is only what the file says of itself, so what is made is held to 125 seconds and 60 MB too (`-t`, `-fs`), and one that reaches either is refused. So is a file that starts as text, which ffmpeg would take for a list of other files (`startsAsText`, which `small_picture.js` must export); and ffmpeg is held to files (`-protocol_whitelist file`) and to the one format that `.mp4`, `.m4v` and `.mov` all are (`-format_whitelist mov,mp4,m4a,3gp,3g2,mj2`).
- Only the first stream that is really a video, not a cover picture. Two threads each for reading, filters and writing.
- Upright and with square pixels; short side 1080 and long side 1920 at most, never enlarged, and each side rounded down to an even number, which the format needs; 30 frames a second at most; `yuv420p`, `libx264 -preset veryfast -crf 21 -maxrate 3.8M -bufsize 7.6M`, `+faststart`. At 2 minutes that is under 60 MB. `-an -map_metadata -1 -map_chapters -1`, and no other streams.
- HDR (`smpte2084`, `arib-std-b67`) is brought to ordinary colours, after it is made smaller, which saves most of the work: `zscale` to linear light, `tonemap`, `zscale` to BT.709. Debian's ffmpeg has both. Without it the video is grey.

ffmpeg is on tvbox only because another package suggests it, so `setup.sh` names it, and adds `page_video.js` and `video_page.js` to its list of files to copy.

Rejected: the Pi's own encoder, as the Pi 5 has none for H.264. Rejected: mpv for this too, as it is for stills. Its encoding is less used, and HDR there needs the graphics chip, which the TV is using.

It is made in a folder of its own beside the pages, on the same disk, so that it is renamed into place by `pages.js` (a new `addFile`, which like `add` never replaces a file and keeps a version first, and which looks again that the page is there and the file isn't, in the same step as the rename). Unlike `add` it doesn't have the page loaded again: that happens 5 seconds after any change, whatever plays, and would cut off the video on the TV for a file nothing names. Saving `cafe.json` does it. At start, `clearLeftovers` clears the folder, by a case of its own.

Room: 60 MB more than `keepFreeBytes` before it is made, plus the phone's file when one is sent. A phone's file may be as big as an upload may, 1 GB, and is streamed to that folder as an upload is, and deleted as soon as the copy is made, or not. Its bytes count as arriving, as those of a file saved on a page do.

### 4. Asking for it, and how far it is

- `POST /api/pages/video { name, file, video }` begins with a video on the box. `POST /api/pages/video?name=…&file=…` with a `video/*` or `application/octet-stream` body begins with one sent along. Both answer 202 once it has begun, or why not.
- `GET /api/pages/video?name=…&file=…` says `{ state: "making", part: 0.4 }`, `{ state: "done" }` or `{ state: "failed", error }`. The last ten are remembered, in memory, and are looked up before whether the file is there. After a restart they are forgotten: then a file that is there is answered with 409, and one that isn't can be begun again.

A phone locks its screen, and a request held open for a minute is often cut, so nothing waits on one. The page asks each second. 503 while another is made.

The one place is taken before a phone's file is read, and let go when the phone goes away or sends nothing for 30 seconds. The 10 minutes are for making it, not for sending it. The route comes before the website's limit on a body's size, beside the one for uploads, and after its checks of where a request is from.

`put_video` begins it and asks until it is done, for 45 seconds: agents give up on a tool at 60 seconds, some sooner. Called again with the same page, file and video, it goes on waiting for that one rather than being refused.

### 5. `wholeVideo`

The owner chose that a page's time is set for each page, 10 seconds unless it is. So this is one more thing that can be set, and a page without it is as it is today. New pages get it, as their playlist is made by the box and it does nothing until there is a video.

It is a field of its own and not a value of `showSeconds`. An older box lets an unknown field be, but would skip a playlist whose `showSeconds` is a word.

- When a page has loaded, the box asks it for the length of its longest video, with the rule `live-pages` has for which videos count (not paused or ended aside): at least 100 by 100 pixels, in view. A video whose length isn't known yet is waited for, 3 seconds at most. `Infinity`, or over 10 minutes, doesn't count.
- It goes back with the load's answer, and `player.js` keeps it with the site's picture. `logic.js` gives mpv the longer of it, with half a second more, and `showSeconds`. The half second is there because mpv's clock starts a moment before the page is up. Picture and length come from the same load, so the first turn has it, and after a later load at most the one turn already queued has the old one. Nothing changes in how entries are told apart.
- `hold()` in the page is told to put back to the start the videos that were playing and those in view that have ended, and to play both at the next turn. `hold()` today passes over one that has ended, which would then stay on its first frame for good; a short one can end while the page loads. One the page paused is left alone. It is done as a turn ends and after a load, not as a turn starts, so the first frame is there when the page comes up.
- If the page stops, its picture is shown with the last length: mpv has the turn already, and the page is loaded again within a minute or so.
- When playlists that play together have the same page, `wholeVideo` counts if either has it.
- It has to be let through wherever the fields of a website are named: `websitesOf`, `websiteError` and `sitesOf` in `logic.js`; `tidyFilter`, `filterForPage` and the version in `website.js`; the tools in `mcp.js`; and `chat.js` where it tells whether a playlist changed, which would take a change of only this for none.

Rejected: the sign's phone app setting the page's time. It would have to change a playlist, which a hosted page can't.
Rejected: the page saying when it is done. Every page would need to know the box.

A page that is due isn't loaded again while its video plays, and one whose files changed is, as in `live-pages`.

### 6. Parts of files

`pages.js` knows `mp4` and `webm`, and the pages server answers one `Range` for any file, with 206, 416, and `Accept-Ranges`, with the arithmetic of `fileResponse` in `website.js` taken out to be shared. The rest of that function is for uploads: it looks up their names and lets them be cached. The size is still that of the file once opened, which a save can't change. `If-Range` is answered with the whole file, as pages have no date or tag for it. Several ranges at once are answered with the whole file, which is allowed.

### 7. The sign

`index.html` has a `<video muted loop autoplay playsinline>` beside its `<img>`, and shows the one that `picture`'s ending calls for. `grind.html` does the same in its preview, and allows `media-src 'self'`. Taking the owner back to what was changed by hand isn't needed: the same `cafe.json` works with the new files. In `store.js`, `saveCafe` always sends a picture's bytes first; it gets a second kind, `{ file }` with no bytes, that is on the page already. It only names that one, and removes the one it replaced by the same rule. In `grind.html`, `drawPicture` makes only an `<img>`, and `writeCafe` passes the picture on, so both learn of it. The page's earlier versions keep a video that is replaced.

`sign.js` still takes pictures only. An agent uses `put_video`.

## Risks / Trade-offs

- [The TV stutters while a video is made] → Lowest priority and two threads. Measured on a box first (1.1). If frames drop, one thread.
- [It takes too long] → Not known: a 2-minute 4K HEVC video may take several minutes on a Pi. Measured first. If a 1-minute one takes over 3 minutes, the limit becomes 1 minute, and the owner is asked.
- [Heat] → Measured at the same time. The Pi slows itself at 80 °C.
- [A family video is on a page for anyone on the Wi-Fi to see] → So is every upload and every page today. The page for choosing says that anyone on the Wi-Fi can see what is put on a page.
- [Anyone on the Wi-Fi can keep the box busy making videos] → One at a time, 10 minutes at most, the TV first. They can do as much with uploads today.
- [A video that fills the card] → The room is checked first, and earlier versions of pages make way as they do now.
- [An older sign on a box has no button] → Nothing breaks. The guide says how to put the new files on.

## How the scenarios are tested

- `page-videos`: making a copy with the real ffmpeg on small videos the test makes, in the test image (`page_video.test.js`); the routes, parts of files and refusals over HTTP (`pages.test.js`, `website.test.js`), with a stand-in for ffmpeg that can be slow or fail; lengths, ended videos and going back to the start with a real Chromium (`live_page.test.js`); turns with the fake player and pages and a clock the test moves (`player.test.js`); what is refused in a playlist (`scheduler.test.js`).
- `live-pages`, `website-filters`, `hosted-pages`: the tests they have, changed where the rule is.
- `espresso-sign`: `store.js` under Node (`espresso.test.js`); the sign, its phone app and coming back with a video in the real Chromium.
- `visitor-page`: the same Chromium, against the website with the stand-in for ffmpeg.
- `agent-tools`: `mcp.test.js` and `chat.test.js`, with a clock the test moves.
- The rehearsal (`inside.sh`) gets one more check, with everything installed by setup: a video with sound is put on a page, the page names it, it has `wholeVideo`, and its turn on the TV is as long as the video, with the sound gone.

## Getting it onto the box

Setup again (`git pull && sudo bash scheduler/setup.sh`), then the sign's new files on the owner's page: `index.html`, `grind.html` and `store.js`, each checked first to be the one this plan knows, so no change of the owner's is lost. `cafe.json` and the photos aren't touched. Then `wholeVideo` on the page in Mochi Cafe, in place of its 26 seconds.

To check afterwards: Mochi's New Year still plays whole at each turn; the owner chooses another video from their phone, and then goes back; the log has no warnings; the TV didn't stutter meanwhile.

Going back: the commit before plays a playlist with `wholeVideo`, at 10 seconds a turn or its `showSeconds`. The new sign works on the older box, but its videos may go on from where they were.

## Design review

By a separate reviewer, January 1, 2027, against the code. All were settled by changing this plan; none needed the owner.

- BLOCKING: saving a picture that is already on the page was missing from `store.js` (7); uploads have no title or length to show (1); a page that stops can't give its turn back (5); a video that has ended would never play again (5); `live-pages` and `website-filters` said otherwise, and now have their own changes here.
- WARNING, all taken: a new file no longer has the page loaded again (3); what told entries apart (5); `put_video` called again after it is done (4); when the one place is taken (4); who names the file (2); ffmpeg's even sides, formats, threads and limits (3); setup's list of files (3); every place that names a website's fields (5); how the scenarios are tested; parts of files (6).
- Found sound: where `/video` is and what it goes back to; that a hosted page can't ask for any of it; that placing a file can't race; that an older box plays such a playlist.
