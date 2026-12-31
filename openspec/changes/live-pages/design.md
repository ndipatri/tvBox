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

Not tried: tvbox2 (a 4K TV with HDMI-CEC), days of running, turning the signal off and on under sway, and the TV going off and on.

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

sway starts first, then mpv as a window (`--vo=gpu --gpu-context=wayland`, no longer `--gpu-context=drm`). mpv is on workspace 1 and each browser on one of its own, all full screen with no borders and no pointer. Bringing one to the front is one `workspace` command over sway's socket. Its windows are told apart by the process that opened them, not by title.

- **`WLR_RENDER_DRM_DEVICE` must name the graphics chip's render node.** Without it mpv draws in software (91% of the processor) and HEVC shows nothing. `screen.js` finds it: the `renderD*` under `/dev/dri` whose driver is `v3d`. With none found the box logs a warning and goes on without it.
- **If mpv's drawing is in software anyway, it is logged** (`WARNING: The player isn't using the graphics chip.`), as a picture alone wouldn't show it.
- `--vo=gpu` rather than `gpu-next`: both worked, and it is the one used now. The build measures both on tvbox2.
- sway's settings are written by the box to `/run/tvbox`, with nothing taken from a person's own settings, and no keys bound.

Rejected: labwc. It needed no such setting, but can't be told which window to show without another program. Rejected: cage, which shows one program. Rejected: mpv and the browser taking turns at the screen. Videos would play exactly as now, but with a black gap at each change. It is what to go back to if tvbox2 fails the trial in 1.2.

### 3. The box's own service runs it all

sway needs a login session on a terminal, so `tvbox.service` gets `PAMName=login`, `TTYPath=/dev/tty7` and an `ExecStartPre=+/usr/bin/chvt 7`. `player.js` starts sway, then mpv, then a browser when a page first needs one. When sway or mpv exits, so does the player, and systemd starts all of it again, as for mpv now. When a browser exits, only it is started again.

Rejected: a service of its own for sway. Setup on an older commit wouldn't know to remove it, and it would go on holding the screen. This way that setup is a complete way back.

### 4. The screen is turned, not the picture

sway turns the whole output, so mpv, the browser and what is drawn on them are always upright: mpv's `video-rotate` stays 0. sway turns the other way round from mpv: a `rotate` of 270 is sway's `transform 90`. (270 gave an upside-down picture in the trial.) `config.js` keeps its numbers and the log its words. The QR code and the strip are then always in the bottom corners of an upright screen, so the parts of `address_code.js` and `overlay.js` that turned them go.

A page is laid out 1080 wide on a portrait TV and 1920 on a landscape one, as now, whatever the TV's resolution: sway's `scale` is the shorter side over 1080. mpv still draws photos and videos at the TV's full resolution. On tvbox2 that has the browser drawing at 4K, which 1.2 measures. If it is too slow, the page is drawn at 1080p and enlarged (`Emulation.setDeviceMetricsOverride`).

### 5. Two browsers, one out of sight

A page is always loaded in the browser that isn't in front. One browser is enough while a playlist has a page and something else, or one page that isn't due. The second is started when a page must be loaded while another is in front, and stopped when what plays needs only one.

- **What is loaded, and when.** First, each page with no picture, one at a time, as now. Then, as soon as a page's turn ends, the next page in the round, unless a browser still has it and it isn't due. Pages further off aren't loaded: with 10 pages, their pictures are renewed when their turn comes near. A page that is by itself is loaded again in the other browser when due, and takes the first one's place.
- **A load is done** at the page's `load` event and then half a second with nothing being fetched, or 8 seconds after the `load` event if it never goes quiet. A page that takes over 60 seconds has failed.
- **Its picture is taken then** (`Page.captureScreenshot`), without the QR code and strip, and goes to the rules that take a headless picture today. So a page is fetched once, not twice.
- **Then its videos are held** until its turn. Held means: every `video` and `audio` playing in any of its frames is paused and noted, and those are started when it comes to the front. `Page.setWebLifecycleState` was tried and didn't start them again.
- When a page's turn ends its videos are held again. If it isn't due before its next turn, it goes on from there.
- **A page's browser is replaced with a fresh one once it has run for a day**, while it is out of sight, as pages leak memory.

The browser is ordinary Chromium: `--kiosk --app=about:blank` (without `--app` its toolbar came back after a change of workspace), its own sandbox on, sound off, scroll bars hidden, videos allowed to start by themselves, and the cookie extension. Each has a new profile under `/run/tvbox`, removed when it stops. It calls itself what it is, Chrome on Linux, so some sites that refuse headless Chrome may let it in. Nothing is disguised.

### 6. The browser is driven through a pipe

`--remote-debugging-pipe`: DevTools messages on two file descriptors. Node 20 has no WebSocket without a flag, and a debugging port on the box could be reached by any page it shows. `browser.js` has only sending, answers with a time limit, and events.

### 7. When a page comes up and goes

mpv says on its socket when an entry starts. `MpvClient` passes that on at once, not at the next tick a second later, which would cover the first second of a video. On an entry that is a site's picture, the site's page comes to the front if it is ready; if it becomes ready during its turn, then. On any other entry the player comes to the front once mpv has its first frame (`playback-restart`). Each change is checked against what mpv is on then, so a late one can't leave the wrong window in front.

A note (a site that refused) has no live page.

### 8. How long a page stays

A website may have `showSeconds`, 10 to 3600; left out, `photoSeconds`. It is given to mpv with the entry (`image-display-duration`). When two playlists that play together have the same page with different times, the longer counts. A page by itself is held, as now, and its `showSeconds` has no effect.

### 9. Loading again

`refreshMinutes` keeps its meaning: how old a page may be. What is new is only that a page in front isn't replaced while a video on it plays, which is asked of the page when it is due and each 10 seconds after. "Plays" means not paused or ended, and at least 100 by 100 pixels on the screen. After an hour it is replaced anyway. A page that isn't in front is loaded again whenever due. A hosted page whose files changed is replaced 5 seconds after, whatever plays.

### 10. The QR code and the strip over a page

They are drawn in the page, by code in a world of its own that the page can't see: one element in the browser's top layer, with a closed shadow root, taking no clicks. The code is drawn on a canvas from the same pixels mpv gets, and the strip as text with the same size, place, colours and transparency. Both are put there before the page comes to the front, and changed when the strip's words do. Each tick checks they are still there, as a page may empty itself. A page that hides the address code has no code drawn.

mpv goes on drawing its own on the picture behind, so nothing changes for videos and photos, and they are there if the page goes.

Rejected: a see-through window on top. sway shows no window above a full-screen one, and the browser has to be full screen to be without its bars.

### 11. A page can't take over the TV

Boxes that ask something (`alert`, "leave this page?") are dismissed. New windows are closed. Downloads and every permission are refused. A page that sends itself elsewhere is let, as sites do that, and its new address is judged like its first. A page in front is asked for an answer every 10 seconds; with none in 10 more, the picture comes to the front and the page is loaded again.

What a page can do to the box itself doesn't grow: the pages shown today already run in a browser on the box, and the box's own rules for which addresses may change things hold. It does run for longer, so 4.4 tries those rules from a live page.

### 12. The picture of the TV, and the signal

- `grim` takes the picture of the TV, from sway, so it has everything on it and is upright. `X-Turned` stays in the answer, always 0.
- For roboPower, sway turns the output's power off and on. mpv needn't let go of the screen first, so that dance and `screen_signal.js` go, and `kms++-utils` with them. The words in the log and when it happens stay.
- A TV that goes off may drop off the HDMI port. sway then has no output, and gives the windows back when there is one. 1.3 tries it.

### 13. Tests

- `fake_screen.js` and `fake_pages.js` beside `fake_mpv.js`, so the player's rules are tested without either program.
- `live_page.test.js` drives a real Chromium in the Linux test image, under sway with no screen (`WLR_BACKENDS=headless`), against pages served by the test.
- The rehearsal and the emulator run sway the same way, with mpv really drawing (`--vo=wlshm`). The emulator's TV is then a picture of the whole screen, and its stand-in for mpv goes.

## Risks / Trade-offs

- **tvbox2's 4K TV may be too much.** → Measured first (1.2), before anything is built on it, with two ways out named above.
- **Every box now depends on sway, pages or not.** → The first part ships alone, with no live pages, and runs on tvbox for some days first.
- **Without a TV on, or after it was off, windows may not come back.** → 1.3 tries both boxes' TVs; the player checks each tick that sway has an output and its windows are on it, and restarts the lot if they aren't within 30 seconds of the output being back.
- **A busy page can take the processor from the videos.** → Its videos are held out of sight. Its scripts still run; the browser isn't given drawing time there.
- **Holding a video might not work in a player some site made itself.** → That video plays on unseen, and is partway when its turn comes. Nothing worse.
- **Two browsers use about 1 GB.** → 2.6 GB was free with one and mpv. The second runs only when needed.
- **Updates to sway or Chromium may change something.** → The rehearsal runs both from the box's own packages.

## Getting it onto the box

Three pull requests, each with setup on the boxes on the owner's yes:

1. **The screen** (parts 1 to 3 of the tasks): the same things on the TV, through sway. On tvbox first, then tvbox2.
2. **Live pages** (parts 4 to 6).
3. **Archiving the plan.**

What to check after each: something is playing the right way up, the QR code is in its corner, `see_tv` shows what is on the TV, and the log has no new warnings. Going back is setup on the commit before.

## Design review

To be filled in.
