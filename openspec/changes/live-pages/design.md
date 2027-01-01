# Design

## Context

mpv has the screen to itself (`--gpu-context=drm`), so nothing else can draw. A website in a playlist is a PNG that headless Chromium saved, queued in mpv like a photo. `player.js` decides when pictures are taken and used; `logic.js` puts them in the round. The QR code and the strip are drawn by mpv. `kmsblank` takes the screen from mpv to turn the picture signal off for roboPower.

Tried on December 31, 2026, on tvbox (Pi 5, 4 GB, Debian 13, 1080p monitor turned portrait), then put back:

| | Now | Under sway |
|---|---|---|
| mpv, H.264 1080p24 | 11% of the processor, 22 frames dropped in 12 s | 13%, none |
| mpv, HEVC 4K30 | 237 of about 360 dropped | 159 dropped |
| Live page with H.264 1080p24 | – | 21%, none dropped, 60 draws a second |
| The same with 1080p60 | – | 36%, 28 of 1,072 dropped |
| The same with 4K30 | – | 54%, about 23 shown a second |
| Player on screen, page playing unseen | – | 22–27% |

At least 2.6 GB of memory was free throughout, and the Pi never slowed down for heat. Switching between the two took under 20 ms.

Then tried in a container on a Mac, with sway drawing to no screen: a page out of sight can be pictured (0.4 s); a browser can be driven through a pipe; a QR code and text can be drawn over a page that forbids nearly everything (`default-src 'none'`); a waiting page's video can be held and started again; and when a browser is killed the screen is left black, not on the player.

Then, the same evening, a trial started as this design has it (1.1, 1.3), on tvbox:

- The village video: none of its frames dropped, 11% of the processor. A page with an H.264 1080p24 video, with two browsers open: none of 240 dropped, 28%, 2.7 GB free, 61 °C.
- The signal turned off for 12 s and on again, four times, twice with the player in front and twice with a page: the same window came back, moving, each time.
- The owner saw that a `rotate` of 90 is sway's 90 on a TV turned over.
- Ended after one round of the long run, at the owner's wish: nothing was left running. So hours of running are still not tried.

Not tried: tvbox2 (a 4K TV with HDMI-CEC), hours or days of running, a long time with the signal off, and the TV itself going off and on.

## Goals / Non-Goals

**Goals:**
- A page on the TV is running, comes up with no black before it, and never leaves the TV black when it fails.
- What decides which page plays when, and all the rules for pages that fail, stay where they are.
- One way of drawing for every box, whether or not it plays pages.

**Non-Goals:**
- Another way of playing videos and photos. mpv stays.
- Anything a person does to a page on the TV.

## Decisions

### 1. The page is laid over its own picture

The picture stays in mpv's playlist exactly as today. While mpv is on that entry, the live page's window is in front; when mpv moves on, the player's window is. So mpv still keeps the time, `logic.js` still makes the round, and every rule for failed, refused and half-loaded pages still holds, as each ends in which picture is queued. If a page isn't ready or stops, its picture is what the TV shows, with nothing to switch over to.

Rejected: pages as items of their own, next to mpv's playlist. The player would need a second clock and a second copy of those rules. Rejected: everything in the browser, videos too. It can't play HEVC, which phones record.

### 2. sway has the screen

sway starts first, then mpv as a window (`--vo=gpu --gpu-context=wayland`, no longer `--gpu-context=drm`). mpv is on workspace 1 and each browser on one of its own, all full screen with no borders and no pointer. Each asks for the whole screen itself: a `for_window … move …, fullscreen enable` rule was split at its comma by sway, which ran the second half at once, on no window. So it did nothing, and was refused while there was no TV, which kept a box started without one from starting at all. A browser's window gets its workspace from an `assign [pid=…]` rule, before it is there: moved by `for_window`, it was in front of the player for a moment and ended the player's full screen, which the box then took for a player that isn't on the TV. Bringing one to the front is one `workspace` command over sway's socket. Its windows are told apart by the process that opened them, not by title.

- **`WLR_RENDER_DRM_DEVICE` must name the graphics chip's render node.** Without it mpv draws in software (91% of the processor) and HEVC shows nothing. `screen.js` finds it: the `renderD*` under `/dev/dri` whose driver is `v3d`. With none found the box logs a warning and goes on without it.
- **If mpv's drawing is in software anyway, it is logged** (`WARNING: The player isn't using the graphics chip.`), as a picture alone wouldn't show it.
- `--vo=gpu` rather than `gpu-next`: both worked, and it is the one used now. The build measures both on tvbox2.
- sway's settings are written by the box to `/run/tvbox`, with nothing taken from a person's own settings. They are for `output *`, as a screen that comes back can have another name.
- **No key does anything.** Having none bound isn't enough: keys go to the window in front, where Chromium has its own, and a TV's remote can send some. So `input * events disabled`, and `WLR_LIBINPUT_NO_DEVICES=1`, without which a box with nothing plugged in wouldn't start.

Rejected: labwc. It needed no such setting, but can't be told which window to show without another program. Rejected: cage, which shows one program. Rejected: mpv and the browser taking turns at the screen. Videos would play exactly as now, but with a black gap at each change. It is what to go back to if tvbox2 fails the trial in 1.2.

### 3. The box's own service runs it all

sway needs a login session on a terminal, so `tvbox.service` gets `PAMName=login`, `TTYPath=/dev/tty7` and an `ExecStartPre=+/usr/bin/chvt 7`. `player.js` starts sway, then mpv, then a browser when a page first needs one. When sway or mpv exits, so does the player, and systemd starts all of it again, as for mpv now. When a browser exits, only it is started again.

**What the player starts and leaves running is started through `setpriv --pdeathsig KILL`** (`tied.js`: sway, mpv, Chromium, and the reader of roboPower's port), so it ends with the player however it ends. `PAMName` moves the service's programs into a login session, outside what systemd stops with the service: in a trial under systemd 257, a restart left the old sway and mpv running beside the new ones, and a stop left them all. With `setpriv` nothing was left, even after `SIGKILL`. `ExecStopPost` wouldn't do, as setup on an older commit replaces the service's file before it restarts it.

Setup installs `sway` and `grim` with `--no-install-recommends`, or a terminal and a menu come along, and `kbd`, which has `chvt`.

**Each start gives sway a new, empty folder for its sockets** (`XDG_RUNTIME_DIR`, under `/run/tvbox`). A sway that was killed leaves its sockets behind, and the next one takes the same names. In the trial under systemd, the restarted player couldn't tell the new socket from the old one, so mpv never came back.

Rejected: a service of its own for sway. Setup on an older commit wouldn't know to remove it, and it would go on holding the screen. This way, with nothing left running, that setup is a complete way back.

### 4. The screen is turned, not the picture

sway turns the whole output, so mpv, the browser and what is drawn on them are always upright: mpv's `video-rotate` stays 0. sway turns clockwise, as mpv does, so a `rotate` is sway's `transform` with the same number. (An earlier version of this said they were opposite. tvbox's picture is turned over, so it plays at 90, and the first trial's 270 was upside down for that reason. The trial in 1.3 shows both ways on the TV.) `config.js` keeps its numbers and the log its words. The QR code and the strip are then always in the bottom corners of an upright screen, so the parts of `address_code.js` and `overlay.js` that turned them go. Their place is worked out from the size sway gives, not mpv's: mpv still gave the old shape 20 ms after a turn. They are drawn again whenever that size changes, and the `PANEL` size to fall back on takes the way the TV faces.

A page is laid out 1080 wide on a portrait TV and 1920 on a landscape one, as now, whatever the TV's resolution: sway's `scale` is the shorter side over 1080. mpv still draws photos and videos at the TV's full resolution. On tvbox2 that has the browser drawing at 4K, which 1.2 measures. If it is too slow, the page is drawn at 1080p and enlarged (`Emulation.setDeviceMetricsOverride`).

### 5. Two browsers, one out of sight

Both run for as long as something with a website plays, so neither starts and stops each minute. A page is never loaded in the browser that is in front. When one of them has a good load of the same site, the other is used, so a load that fails or only half arrives leaves the good page to have its turns. With several pages that can't always be: then the site's picture has the turn, as today.

- **What is loaded, and when.** One rule: a page is loaded when its picture goes into mpv's queue (at most 3 entries ahead, `QUEUE_AHEAD`), if no browser has it or it is due by then. With more than one waiting, the nearest goes first. So it is loaded once a round, and is as old at its turn as the entries ahead of it are long. Before that, each page with no picture is loaded, one at a time, as now. A page by itself is loaded again when due.
- **Which loads come up.** Each load makes a picture, and the rules of today say whether that picture is taken into use. A page comes up only if its own picture was. So a half-loaded page doesn't cover a good picture, and one that is shown after an hour of trying is shown live.
- **A load is done** at the page's `load` event and then half a second with nothing being fetched, or 8 seconds after the `load` event if it never goes quiet. A page that takes over 60 seconds has failed.
- **It loads on a screen that isn't there.** Found on tvbox on January 1, 2027, after setup: with the Pi's graphics chip a browser draws nothing that no screen shows, so behind the player `Page.captureScreenshot` never answered, the load failed after 60 seconds, and a page brought up anyway was white for a moment. Drawing in software, as the tests and the rehearsal do, hides this. So while a page loads, sway has a second output like the TV (`create_output`, which sway does with a headless part it always has), with the page's window on it, and it goes when the load ends (`aside()` in `screen.js`). The code and the strip are drawn then too. On tvbox's chip, beside the running box and with no TV: 6 loads out of 6 in 1.7 to 3 seconds, and the page whole at once when brought up; before, 8 out of 8 hung. Tried without success: a picture not from the surface, or beyond the viewport, a size given by DevTools, and no vsync. What is on the TV, its size, and its picture leave this screen out.
- **Its picture is taken then** (`Page.captureScreenshot`), without the QR code and strip, and goes to the rules that take a headless picture today. So a page is fetched once, not twice.
- **Then its videos are held** until its turn. Held means: every `video` and `audio` playing in any of its frames is paused and noted, and those are started when it comes to the front. One that the page starts later is held as it starts, by listening for `play` in each frame. Pausing waits for the load, as some pages aren't done until a video has begun, so a video may be a second or two in. `Page.setWebLifecycleState` was tried and didn't start them again.
- When a page's turn ends its videos are held again. If it isn't due before its next turn, it goes on from there.
- **The note, and an agent's look at a page (`see_page`), stay with headless Chromium**, as they aren't what is on the TV. Each is one short run, as now, not counted among the two. `webshot.js` keeps that part.
- **A page's browser is replaced with a fresh one once it has run for a day**, while it is out of sight, as pages leak memory.

The browser is ordinary Chromium: `--kiosk --app=about:blank` (without `--app` its toolbar came back after a change of workspace), its own sandbox on, sound off, scroll bars hidden, videos allowed to start by themselves, the cookie extension, `--disable-backgrounding-occluded-windows` and `--disable-renderer-backgrounding` (without them a page out of sight may stop loading), and `--disk-cache-size` at 50 MB, as its profile is in memory. Each has a new profile under `/run/tvbox`, removed when it stops. It calls itself what it is, Chrome on Linux, so some sites that refuse headless Chrome may let it in. Nothing is disguised.

### 6. The browser is driven through a pipe

`--remote-debugging-pipe`: DevTools messages on two file descriptors. Node 20 has no WebSocket without a flag, and a debugging port on the box could be reached by any page it shows. `browser.js` has only sending, answers with a time limit, and events.

### 7. When a page comes up and goes

mpv says on its socket when an entry starts. `MpvClient` passes that on at once, not at the next tick a second later, which would cover the first second of a video. On an entry that is a site's picture, the site's page comes to the front if it is ready; if it becomes ready during its turn, then. On any other entry the player comes to the front once mpv has its first frame (`playback-restart`). When mpv is told to stop, or has nothing to play (`idle`), there is no such frame, so the player comes to the front at once: a page never stays up over black. Each change is checked against what mpv is on then, so a late one can't leave the wrong window in front.

A note (a site that refused) has no live page.

### 8. How long a page stays

A website may have `showSeconds`, 10 to 3600; left out, `photoSeconds`. It is part of what `website.js` makes a playlist's version from, so a save from an old copy is still refused. It is given to mpv with the entry (`image-display-duration`). When two playlists that play together have the same page with different times, the longer counts. A page by itself is held, as now, and its `showSeconds` has no effect.

### 9. Loading again

`refreshMinutes` keeps its meaning: how old a page may be. What is new is only that a page in front isn't replaced while a video on it plays, which is asked of the page when it is due and each 10 seconds after. "Plays" means not paused or ended, and at least 100 by 100 pixels on the screen. After an hour it is replaced anyway. A page that isn't in front waits for the rule in 5. A hosted page whose files changed is replaced 5 seconds after, whatever plays.

### 10. The QR code and the strip over a page

They are drawn in the page, by code in a world of its own that the page can't see: one element in the browser's top layer, with a closed shadow root, taking no clicks. The code is drawn on a canvas from the same pixels mpv gets, and the strip as text with the same size, place, colours and transparency: sizes are divided by sway's `scale`, as a page's pixels are bigger than mpv's on a 4K TV. Both are put there before the page comes to the front, and changed when the strip's words do. Each tick checks they are still there, as a page may empty itself. A page that hides the address code has no code drawn.

mpv goes on drawing its own on the picture behind, so nothing changes for videos and photos, and they are there if the page goes.

Rejected: a see-through window on top. sway shows no window above a full-screen one, and the browser has to be full screen to be without its bars.

### 11. A page can't take over the TV

Boxes that ask something (`alert`, "leave this page?") are dismissed. New windows are closed. Downloads and every permission are refused. A page that sends itself elsewhere is let, as sites do that, and its new address is judged like its first. A page in front is asked for an answer every 10 seconds; with none in 10 more, the picture comes to the front and the page is loaded again.

What a page can do to the box itself doesn't grow: the pages shown today already run in a browser on the box, and the box's own rules for which addresses may change things hold. It does run for longer, so 4.4 tries those rules from a live page.

### 12. The picture of the TV, and the signal

- `grim` takes the picture of the TV, from sway, so it has everything on it and is upright. It is stopped after 5 seconds: in a trial it hung for good after the power was off and on with no real screen, and pictures wait for one another. Debian's `grim` can't write JPEG, so it gives a plain picture (19 ms) and a second mpv makes it a JPEG (104 ms). It is at a page's size (`-s 1`), 1080 wide on a portrait TV, 4K or not. `X-Turned` stays in the answer, always 0.
- For roboPower, sway turns the output's power off and on. mpv needn't let go of the screen first, so that dance and `screen_signal.js` go, and `kms++-utils` with them. The words in the log and when it happens stay.
- A TV that goes off may drop off the HDMI port. sway then has no output, and gives the windows back when there is one: an mpv that had its window played on and was back on the new output by itself. An mpv started with no output never opened one, and what it was given failed, so the player waits for a TV, plays a tenth of a second of black to open the window, and only then the show. 1.3 tries it on the boxes.

### 13. Tests

- `fake_screen.js` and `fake_pages.js` beside `fake_mpv.js`, so the player's rules are tested without either program.
- Waking the screen is tested with the fake, and for real in 1.3, as sway with no screen gives no picture after it.
- `live_page.test.js` drives a real Chromium in the Linux test image, under sway with no screen (`WLR_BACKENDS=headless`), against pages served by the test.
- The rehearsal and the emulator run sway the same way, with mpv really drawing (`--vo=wlshm`). The emulator's TV is then a picture of the whole screen, and its stand-in for mpv goes.

## Risks / Trade-offs

- **tvbox2's 4K TV may be too much.** → Measured first (1.2), before anything is built on it, with two ways out named above.
- **Every box now depends on sway, pages or not.** → The first part ships alone, with no live pages, and runs on tvbox for some days first.
- **Without a TV on, or after it was off, windows may not come back.** → 1.3 tries both boxes' TVs; the player checks each tick that sway has an output and its windows are on it, and restarts the lot if they aren't within 30 seconds of the output being back.
- **A busy page can take the processor from the videos.** → Its videos are held out of sight. Its scripts still run; the browser isn't given drawing time there.
- **Holding a video might not work in a player some site made itself.** → That video plays on unseen, and is partway when its turn comes. Nothing worse.
- **Two browsers use up to about 2 GB.** → 2.6 GB was free with one and mpv, so there should be over 1 GB left. 1.2 and 1.4 measure it with two. If it is too little, the second runs only while a page must be loaded with another in front, and a failed load can then cost a good page its next turns.
- **Updates to sway or Chromium may change something.** → The rehearsal runs both from the box's own packages.

## Getting it onto the box

Three pull requests, each with setup on the boxes on the owner's yes:

1. **The screen** (parts 1 to 3 of the tasks): the same things on the TV, through sway. On tvbox first, then tvbox2.
2. **Live pages** (parts 4 to 6).
3. **Archiving the plan.**

What to check after each: something is playing the right way up, the QR code is in its corner, `see_tv` shows what is on the TV, and the log has no new warnings. Going back is setup on the commit before.

## Design review

One round, December 31, 2026, by a fresh reviewer against the code, with trials in containers (one with systemd and logind). The approach held.

- BLOCKING, all settled above: a restart left the old sway and mpv running (3); two rules for when a page is loaded disagreed (5, 9); nothing said what a half-loaded or failed load does to the live page (5).
- WARNING, all settled: black didn't bring the player to the front (7); the code's place after a turn (4); keys (2); what "wait at the start" means (5); `grim` can hang (12); what stays headless (5); two scenarios were in the wrong part of the tasks.
- SUGGESTIONS, all taken: both browsers stay up; `output *`; sizes at 4K; the browser's flags and cache; setup without recommended packages, and with `kbd` for `chvt`; `showSeconds` in a playlist's version.
- Seen to work by it: mpv out of sight keeps time and moves on, with the right photo there when it comes back; it plays on through losing its screen; port 80, the groups, `/run/tvbox` and the log with `PAMName`; an older box plays a playlist with `showSeconds`.
- Not checked by it: anything on a real box, which part 1 of the tasks has; whether a live page can change the box (4.4); cookie notices with the new "done" (4.3).
