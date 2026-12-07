## Context

`webshot.takePicture` runs headless Chromium with `--screenshot` and gives back the picture's path. Chromium doesn't report the page's HTTP status, so a site's refusal page (CNN: 200, `Unknown Error`) is pictured like any page. The player (`showPage`) puts up whatever picture it's given; failures (`takePicture` rejecting) keep the last picture and warn once.

## Goals / Non-Goals

**Goals:** tell a site that refuses the box from one that works, and show a clear note on the TV for it.

**Non-Goals:** getting past a refusal. The box keeps identifying itself honestly as headless Chrome. Also out of scope: judging pages that load but look wrong (cookie banners, a "something went wrong" box on a page).

## Decisions

**A check before each picture: `checkSite(url)`.** It uses Node's `http`/`https` with Chromium's own headless user agent (`… HeadlessChrome/<version> …`, the version read once from `chromium --version`). It follows up to 5 redirects, gives up after 15 s, and reads at most 4 KB of the answer before closing. It returns `{ refused: <why> }` or `{}`:
- status 400 or above: refused, `it answered 403 Forbidden`;
- a page under 512 bytes in all with no `<html`, `<body` or `<!doctype` in it: refused, `it answered only "Unknown Error"` (its text, trimmed to 80 characters);
- anything else, including a network error or a timeout: `{}`. Chromium then has its own go, so its failure takes the existing path.

**The note is a picture too.** `takeNote(filterName, url, why, width, height)` writes a small HTML page (escaped text, dark background, large type) to a file beside the pictures and has Chromium picture it at the TV's size, the same way as a page. The address code still goes on top, and See the TV shows it.

**`takePagePicture`** does the check, then either the page or the note. It resolves `{ file }` or `{ file, refused }`. The player's `webshot` option gives that back.

**In the player**, a picture with `refused` is put up like any other. The first time for an address, the player logs the warning (`WARNING: cnn.com won't let the box show it (it answered only "Unknown Error"); showing a note on the TV instead.`), and once a real picture of that address goes up again, `Loaded <url> for <filter> again.`. It keeps checking on the refresh, so a site that starts letting the box in shows up by itself.

## Risks / Trade-offs

- **One more request to the site per refresh:** small, at most 4 KB read, once a minute at most.
- **A site might answer the check differently from Chromium** (for example, refusing only after its scripts run). Then the old behaviour stays: its error page is pictured. The check catches the common cases: an error status, or a bare text page.
- **A tiny page that really is the site** (under 512 bytes, no HTML tags) is taken for a refusal. Nobody would put one on a TV.

## Testability

`webshot.test.js` runs `checkSite` against a local `http` server answering 403, a 13-byte "Unknown Error", a redirect, and a real page, and checks the user agent it sends. `takePagePicture` is tested with a fake Chromium for both the page and the note. `player.test.js` uses a fake `webshot` that answers `{ file, refused }`.

## Rehearsal

`inside.sh` serves a path that answers 403. A website filter pointed at it shows the note (a picture at the TV's size), and the warning is logged.
