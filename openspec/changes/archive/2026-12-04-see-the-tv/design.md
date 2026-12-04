## Context

mpv draws to the panel through DRM. `screenshot-to-file <file> window` saves what it draws: the picture turned by `video-rotate` for the way the TV faces, with the address code overlay, at the panel's size (3840 × 2160 on tvbox2). So the saved image is the panel's view, sideways for a TV on its side. The player knows how far it turns the picture (`turned`: `rotationFor(orientation)`, 270 for portrait by default, 0 for landscape, 180 more when flipped).

## Decisions

**The player takes it; the website asks.** `player.snapshot()` sends `screenshot-to-file /run/tvbox/tv.jpg window` (next to mpv's socket, in systemd's RuntimeDirectory, so it's in memory and goes with a reboot), reads the file back with `readBytes`, and answers `{ jpeg, turned }`, or null when mpv refuses or the file can't be read, logging `WARNING: Couldn't take a picture of the TV: <why>` (one line per failed request; nobody asks often). Requests are taken one at a time, so two phones don't overwrite each other's file. JPEG at mpv's default quality: about 1–4 MB at 4K.

**The page turns it upright.** The answer carries `X-Turned`. Turning the image back by that much, `uprightTurn(turned) = (360 − turned) mod 360` degrees clockwise, gives the TV as seen standing in front of it. The page draws it on a canvas turned that way (width and height swapped for 90 or 270), fitted to the page width and at most 70% of its height.

**Binary answers.** `handle` answers may now carry `headers` and a Buffer body; the server adds `charset=utf-8` only to text types.

**No PIN, advanced page only.** Like the other TV controls. Anyone on the network could look at the TV anyway; the easy page stays about adding photos.

## Testability

`player.test.js`: FakeMpv gains `screenshot-to-file` (writes bytes through a hook, or fails when told to). `website.test.js` through `site({}, { snapshot })` for the API, the page markup, and `uprightTurn` from the DOM-free script block.

## Rehearsal

The rehearsal's mpv has no picture output (`--vo=null`), so a window screenshot fails there: `inside.sh` checks `GET /api/tv` answers 503 `Can't see the TV right now.` (not a 500) and the warning is logged.

## Box-only

On the real TV: See the TV on tvbox2 shows what's on it, upright, with the QR code in the bottom-right corner.
