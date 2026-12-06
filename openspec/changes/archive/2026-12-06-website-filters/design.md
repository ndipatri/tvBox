## Context

mpv owns the screen (DRM, no desktop): it plays every video and photo, turns the picture for a portrait TV, and carries the address code as an overlay; See the TV is an mpv screenshot. A filter today is "any of" tags, "except" tags and a schedule; `playlistItems` turns it into the items to play, and a single photo is held on screen with `image-display-duration=inf`.

## Goals / Non-Goals

**Goals:** a filter that shows one web page on its schedule, kept fresh; nothing else about the box changes.

**Non-Goals:** interacting with the page; logins or cookies kept between loads; moving pages (video, animation); a website mixed into a filter's rotation of videos and photos.

## Decisions

**Snapshots, not a live browser.** Chromium can't share the DRM screen with mpv, and handing the screen back and forth would mean redoing the turning, the address code and See the TV for the browser, with a risk of the login screen showing between them. A picture of the page needs none of that: mpv shows it like a photo. The cost is that the page is still between refreshes.

**Headless Chromium, one run per picture, one at a time.** `webshot.js` runs `chromium --headless --disable-gpu --hide-scrollbars --mute-audio --no-first-run --no-default-browser-check --disable-extensions --disable-sync --disable-background-networking --disable-component-update --user-data-dir=<fresh temp dir> --window-size=W,H --virtual-time-budget=8000 --screenshot=<file> <url>` in a process group of its own, killed with everything it started after 60 s, or at once when the filter stops showing the page; helpers left after a run that worked are killed too, and profiles left by a restart mid-run are cleared when the player starts. A run per picture keeps nothing in memory between refreshes and no cookies between loads. W × H is the TV's shape: 1080 × 1920 portrait, 1920 × 1080 landscape. Pictures go in `/run/tvbox/web/`, under a new name each time (mpv would otherwise show its cached one), and the one before is deleted once the new one is on screen; a half-written picture from a failed run is deleted.

**The filter format.** `{ name, website: { url, refreshMinutes }, schedule }`. `url` is `http://` or `https://`, up to 2000 characters; `refreshMinutes` is a whole number from 1 to 1440, 1 when left out. A filter has either `anyOf` or `website`, never both. Checked by `filterError`, so the box and the website refuse the same things.

**Playing it.** `playlistItems` gives a website filter no items; `logic.websiteOf(playlist)` gives its page when the playlist is that filter on its own, and then the player's `showPage` runs instead of `keepPlaying`. It asks `webshot` for a picture in the background (the 1-second tick isn't held up), and on the tick after it arrives puts it up with `loadfile <png> append-play -1 image-display-duration=inf`, removes what was before it (no black between), and logs `<name>: showing <url>` when an address first goes up. A new picture is taken every `refreshMinutes` (as the filter has it now), and as soon as Chromium is free after a turn or a new address; one taken for a shape or address gone meanwhile is deleted. A filter changed from tags to a website clears what it had queued; `refilter` leaves a website filter to the tick. While a picture is being taken, the old one stays up.

**When a page can't be loaded** (Chromium fails, times out, or saves nothing): the picture on screen stays, and `WARNING: Couldn't load <url> for <name>: <why>` is logged once until a load works again (`Loaded <url> for <name> again.`). With no picture yet, the screen stays black, with the address code if it's set to show on a dark screen.

**On its own under Play.** An override mixing a website filter with tags or other filters is refused by the website (`A website filter plays on its own.`); the page unpicks the others when one is picked.

**The editor.** A choice "Shows: tags / a website"; for a website, the address and "Refresh every N minutes", in place of the tag ticks.

## Risks / Trade-offs

- **A heavy page can take long or use a lot of memory:** one page at a time, killed after 60 s; the box keeps its last picture.
- **Chromium updates** come with the Pi's normal updates; the command line uses long-stable flags.
- **A page that asks for cookies consent or shows ads** shows them; choosing a suitable page is the person's call.
- **Any address the box can reach can be shown**, including pages on the home network (a router's page) and on the box itself, and See the TV shows them back. The website has no PIN, like the rest of it: anyone on the Wi‑Fi can already change what plays. Kept as is for now; refusing private addresses would also refuse a home dashboard, a likely use.

## Testability

`scheduler.test.js` covers what makes a website filter usable; `player.test.js` uses a fake `webshot` (pictures and failures on demand, a fake clock) to cover showing, refreshing, turning and failing; `website.test.js` covers saving, refusing a mixed Play and the editor; a `webshot.test.js` checks the Chromium command line with a fake runner.

## Rehearsal

The test image installs Chromium as setup does. `inside.sh` serves a small page inside the container, adds a website filter for it through the website, plays it, and checks the log, that mpv is holding a picture of the right size, and that See the TV answers.
