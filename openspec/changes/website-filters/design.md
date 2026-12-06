## Context

mpv owns the screen (DRM, no desktop): it plays every video and photo, turns the picture for a portrait TV, and carries the address code as an overlay; See the TV is an mpv screenshot. A filter today is "any of" tags, "except" tags and a schedule; `playlistItems` turns it into the items to play, and a single photo is held on screen with `image-display-duration=inf`.

## Goals / Non-Goals

**Goals:** a filter that shows one web page on its schedule, kept fresh; nothing else about the box changes.

**Non-Goals:** interacting with the page; logins or cookies kept between loads; moving pages (video, animation); a website mixed into a filter's rotation of videos and photos.

## Decisions

**Snapshots, not a live browser.** Chromium can't share the DRM screen with mpv, and handing the screen back and forth would mean redoing the turning, the address code and See the TV for the browser, with a risk of the login screen showing between them. A picture of the page needs none of that: mpv shows it like a photo. The cost is that the page is still between refreshes.

**Headless Chromium, one run per picture.** `webshot.js` runs `chromium --headless --hide-scrollbars --disable-gpu --user-data-dir=<fresh temp dir> --window-size=W,H --virtual-time-budget=8000 --screenshot=<file> <url>`, killed after 60 s. A run per picture keeps nothing in memory between refreshes and no cookies between loads. W × H is the TV's shape: 1080 × 1920 portrait, 1920 × 1080 landscape. Pictures go in `/run/tvbox/web/`, under a new name each time (mpv would otherwise show its cached one), and the one before is deleted once the new one is on screen.

**The filter format.** `{ name, website: { url, refreshMinutes }, schedule }`. `url` is `http://` or `https://`, up to 2000 characters; `refreshMinutes` is a whole number from 1 to 1440, 1 when left out. A filter has either `anyOf` or `website`, never both. Checked by `filterError`, so the box and the website refuse the same things.

**Playing it.** `playlistItems` gives a website filter one item, the page (`kind: 'website'`). The player, holding a website item, asks `webshot` for a picture, shows it with `loadfile <png> replace` and `image-display-duration=inf`, and logs `<name>: showing <url>`. Every `refreshMinutes` it takes a new picture and swaps it in; on a turn (`refilter`) it takes one at the new shape at once. While a picture is being taken, the old one stays up.

**When a page can't be loaded** (Chromium fails, times out, or saves nothing): the picture on screen stays, and `WARNING: Couldn't load <url> for <name>: <why>` is logged once until a load works again (`Loaded <url> for <name> again.`). With no picture yet, the screen stays black, with the address code if it's set to show on a dark screen.

**On its own under Play.** An override mixing a website filter with tags or other filters is refused by the website (`A website filter plays on its own.`); the page unpicks the others when one is picked.

**The editor.** A choice "Shows: tags / a website"; for a website, the address and "Refresh every N minutes", in place of the tag ticks.

## Risks / Trade-offs

- **A heavy page can take long or use a lot of memory:** one page at a time, killed after 60 s; the box keeps its last picture.
- **Chromium updates** come with the Pi's normal updates; the command line uses long-stable flags.
- **A page that asks for cookies consent or shows ads** shows them; choosing a suitable page is the person's call.

## Testability

`scheduler.test.js` covers what makes a website filter usable; `player.test.js` uses a fake `webshot` (pictures and failures on demand, a fake clock) to cover showing, refreshing, turning and failing; `website.test.js` covers saving, refusing a mixed Play and the editor; a `webshot.test.js` checks the Chromium command line with a fake runner.

## Rehearsal

The test image installs Chromium as setup does. `inside.sh` serves a small page inside the container, adds a website filter for it through the website, plays it, and checks the log, that mpv is holding a picture of the right size, and that See the TV answers.
