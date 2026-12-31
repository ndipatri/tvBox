# Live web pages on the TV

## Why

A web page on the TV is a picture of the page, taken again every minute. Nothing on it moves, and a video on it doesn't play. The owner wants the page itself on the TV, running, with its videos playing.

## What Changes

- **A web page on the TV is the page itself**, running in a real browser: its clock ticks, its animations move and its videos play, without sound, as everything on the box.
- **The page is ready before its turn.** It is loaded out of sight, its videos wait near their start, and it comes up at once.
- **The picture stays as what is behind the page.** When a page can't be loaded, only half loads, stops answering, or its browser stops, the TV shows its last picture, as it does today.
- **A page can be given its own time on the TV**: 10 seconds, as now, unless the playlist says otherwise, up to an hour.
- **A page isn't loaded again while a video on it plays**, for an hour at most. A page the box hosts is still loaded again at once when its files change.
- **The box's QR code and the time and weather strip show over a live page** as they do over its picture.
- **Everything on the TV goes through a small window manager** (sway), as the player and the browser can't both have the screen without one. Setup installs it. Videos and photos look as they do now.
- **A picture of the TV is of all that is on it**, a live page included.

Playlists, schedules, picking by hand, the visitor page and the addresses of everything stay as they are. No playlist has to be changed.

## Capabilities

### New Capabilities

- `live-pages`: how a web page runs on the TV: loading out of sight, taking its turn, giving way to its picture, loading again, and what it may not do.

### Modified Capabilities

- `box-player`: who has the screen, turning the picture, a picture of the TV, and the picture signal for roboPower.
- `website-filters`: a page is live, its time on the TV, and when it is loaded again.
- `tv-overlays`: where the strip is drawn, now that the whole screen is turned.
- `agent-tools`: an agent can set how long a page stays.
- `box-chat`: a playlist's form asks how long a page stays.

## Impact

New: `screen.js` (the window manager), `browser.js` (a browser and what is said to it), `live_page.js` (the pages). Changed: `player.js`, `mpv.js`, `logic.js`, `webshot.js`, `website.js`, `mcp.js`, `chat.js`, `setup.sh`, `tvbox.service`, the emulator, the rehearsal, the README and the guides. `screen_signal.js` goes. Setup installs `sway`, `grim` and what they need, about 20 small packages, and needs running on both boxes. More of the box's memory is used while a playlist with pages plays: up to about 2 GB of its 4, for two browsers. The trials measure it.

## Not in this change

- **Sound.** Pages are silent, as videos on the box are.
- **iPhone-style (HEVC) videos inside a page.** The browser can't play them. In a playlist by themselves they play as now.
- **Smooth 4K video inside a page.** The box can't do it; 1080p is fine.
- **Signing in to sites**, and touching or scrolling a page from the phone.
- **How well 4K iPhone-style videos play.** They already lose frames today. This change neither causes nor fixes it.

## Assumed product decisions

The owner chose that a page's time is set per page, and that a page isn't loaded again while its video plays. These are assumed:

- **Every website in a playlist is live.** Rejected: a switch for each, as the owner found the picture not acceptable.
- **A page's time is 10 seconds unless set**, so no playlist changes by itself. Mochi Cafe goes on as it is.
- **The hour's limit on waiting for a video.** A page with a video going round and round behind its words would otherwise never be loaded again.
- **A page whose files change on the box is loaded again at once, video or not**, as the person changing it is looking at the TV.
- **A page starts afresh each time the box starts**: no cookies or sign-ins are kept.
