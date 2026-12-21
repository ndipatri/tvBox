# Design

## Context

- The website (`scheduler/website.js`) runs inside the player's process (`player.js` `main()` calls `startWebsite`), on the box's web port (80). `createWebsite(options)` returns `handle({ method, path, headers, body })`, which the tests call directly. Uploads are the one streamed route: `startWebsite` handles `POST /api/uploads` before reading a body, and `receiveUpload` streams to a part file, then renames it.
- The box's website trusts its Wi‑Fi: no PIN for uploads, filters or the TV (photo-uploads: "Setup asks for no upload PIN").
- Website filters are pictures taken by headless Chromium (`webshot.js` `capture`, run through an injectable `runChromium`). The player decides when each site is due (`player.js`, `tried.at + refreshMinutes`). A site's `url` must be `http(s)://…` (`logic.js` `websiteError`), so a hosted page's address passes as it is.
- The room rule for uploads (1 GB per file, 2 GB kept free, via `options.freeBytes()`) is in `website.js`.

## Goals / Non-Goals

**Goals:**
- One generic way for anything (a skill, or a page's own script) to put files on the box and keep them up to date, with no knowledge of what the page is.
- Pages can't touch the box's settings, and visitors on the same Wi‑Fi can't change a page.
- Tests reach every behaviour through `createWebsite`/the new pages handler, `capture` with a fake Chromium, and the player with its fake clock.

**Non-Goals:**
- Server-side code in a page. Pages are files only, and the box never runs them.
- Accounts, several keys per page, or read protection. Anyone on the Wi‑Fi can read a page.
- HTTPS. The box's website is HTTP on the LAN today, and so are pages.
- A page upload form on the box's website (decided: files arrive over the network only).

## Decisions

**Pages get their own server on port 8090.** That makes the page a different origin from the box's website on port 80. Browsers then keep a page's script from reading the box's API responses. The box's website also refuses any non-`GET`/`HEAD` request that carries an `Origin` other than its own port, `null` included (the spec's "A hosted page can't change the box"). That allowlist stops the form-style and `no-cors` posts browsers send across origins without a preflight; the existing `POST /api/*` routes parse the body whatever its Content-Type. The check is one exported function, `refusedOrigin(method, headers, webPort)` in `website.js`, run first in `startWebsite`'s request callback, so it covers the streamed `POST /api/uploads` as well as `handle`. `handle` runs it too, so the handler tests reach it; the upload scenario's test starts `startWebsite` on port 0 and posts to it. The pages server sends no `Access-Control-*` headers and answers `OPTIONS` with 405, so a page on another origin can never get past the preflight that `X-Page-Key` triggers: only same-origin pages and tools like curl can write. *Alternative:* `/pages/<name>/` on port 80. That is simpler to address, but any page's script could then drive the whole box API from the same origin. *Alternative:* a subdomain per page. That needs DNS the box doesn't have. Port 8090 is `config.box.pagesPort` in `config.js`, beside `webPort` (80). The emulator (`scheduler/tests/e2e/emulate.sh`) also publishes `-p 8090:8090`.

**A new module, `scheduler/pages.js`, owns everything about pages.**
- **What it does:** name and path rules, keys, reading, writing, removing, listing and the room check.
- **Its interface:** `createPages({ root, config, freeBytes, log, changed, hostname, readAddress })` returns `{ make, newKey, resetKey, remove, list, route(method, rawUrl, headers) → { response } | { receive: { page, path, length, key } }, receive({ page, path, length, key, stream }), clearLeftovers() }`. `route` needs no server (it only touches the pages folder, and does a removal itself): it decodes and checks the raw URL (the path rule, `.files`, the slash redirect, `OPTIONS`, the key, the room), so every scenario's test passes raw strings like `/cafe/%2E%2E/filters.json` straight in (a `fetch` would tidy `..` away first). The 8090 callback only calls `route` and pipes the body to `receive`.
- **Who uses it:** `website.js` uses it for `/api/pages*`, and `startWebsite` also starts the 8090 server with it.
- **Testing:** the tests load `pages.js` directly, as they do `webshot.js`. *Alternative:* adding it all to `website.js` (2,157 lines). That file is already the box's largest.

**Keys.** A key is 32 random bytes from `crypto.randomBytes`, sent as base64url (43 characters). The box stores `sha256(key)` in `~/video-scheduler/pages/.keys.json`, as `{ "<name>": "<hex>" }`, written via a temp file and rename. Writes compare hashes with `crypto.timingSafeEqual`. A salt isn't needed because keys are long and random. The `.keys.json` name starts with a dot, so it can never be a page name and is never served. Losing it makes every page read-only until a new key is asked for, which is safe.

**Where files live.** Each page's files are in `~/video-scheduler/pages/<name>/…`. A removal prunes empty folders up to, never including, the page's own folder. The limits sit in `config.js` beside `uploads`: `pages: { maxFileBytes: 20 MB, keepFreeBytes: 2 GB }`. The path rule (spec: "A page's files stay inside the page") is checked on the decoded path, part by part, before anything touches the disk. Then `path.resolve` must stay under the page's folder, as a second guard. `.files` is a reserved name, safe because dot-names are never files.

**Writes stream like uploads.** `route` checks the page, key, path and room from the headers (`Content-Length` is required, and 411 without it) before any body is read. `receive` then streams to `.part-<random>-<file>` in the same folder and renames it over the target when the whole length has arrived. A cut-off request deletes its part file. Part names start with a dot, so the path rule means no request can name, read or overwrite one, and `.files` skips them. `clearLeftovers()` walks every page's folders, nested ones included, at start-up and removes `.part-` files, as the upload sweep does for `photos/`.

**Content types.** A small table: html, css, js, mjs, json, svg, png, jpg/jpeg, gif, webp, avif, ico, txt, webmanifest, woff2. Anything else is `application/octet-stream`. Every response carries `Cache-Control: no-store` and `X-Content-Type-Options: nosniff`.

**The page's address.** (Settled with the user in the design review: the box's IP, as the address code already uses.)
- **Two addresses:** the API gives each page an address by name (`http://<hostname>.local:8090/<page>/`, using `os.hostname()`) and by the box's current IP (`readAddress()`, the function the address code uses). Filters keep the name address, which survives the IP changing; the Pages list links the IP one, because many Android phones can't open `.local` (README's note behind the address code).
- **Chromium:** `webshot.capture` gets the address it is to load from the player. When a site's host is the box's own `.local` name, the player swaps in the current IP (or `127.0.0.1`) before calling `takePagePicture`, which passes it on to `capture`. A page's script then sees `location.href` on the IP, so a QR code it draws from its own address works on any phone and follows the box's IP after a change, at the next picture. `checkSite` gets the same swapped address, so it never relies on the box resolving its own name.
- **Testing:** `hostname` and `readAddress` are options of `createWebsite`, `createPages` and `createPlayer`, fixed to `tvbox` and `10.0.0.25` in tests.

**A change refreshes the picture.** `pages.js` calls `changed(name)` after each finished write or removal. `main()` creates the player before the website, so it passes `changed: player.pageChanged` to `createPages`; `player.pageChanged(name)` records `pageChangedAt[name] = now`. When a site's URL is on port 8090 of the box's own name, its IP or `127.0.0.1`, with that page as its first path part, the site becomes due once 5 seconds pass with no later change. This uses the same `due` calculation as `tried.at + refreshMinutes`, with an extra "changed since tried" check. With no change the refresh is untouched. Tested with the player's fake clock and a fake `capture`.

**The box's website.**
- **Routes:** `GET /api/pages`, `POST /api/pages`, `POST /api/pages/new-key` and `POST /api/pages/remove` go through `handle`.
- **Origin check:** the check runs at the top of `handle` for every non-`GET` route, so it covers the existing routes too. It uses a parsed `Origin` header, with its port compared to `webPort`; anything else is refused.
- **Pages section:** the page gets a Pages section below Schedule, tested through the fake-DOM harness `website.test.js` already uses for the filter editor.
- **Filter editor:** the editor's site form gets a `<select class="box-page">` filled from `GET /api/pages`. It is hidden when the list is empty, and picking a page sets `.url`.

**No PIN, but a key per page** (the user's choice). The box's own settings stay open to the Wi‑Fi as today. Only page contents are guarded, because a page's link is handed to strangers (a QR code on a sign).

## Risks / Trade-offs

- [The key is typed or kept on a phone, and anyone who sees it can change the page] → New key replaces it at once from the box's website, in exchange for the key now; a lost one is replaced with `node /opt/tvbox/pages.js new-key <page>` over SSH. The key goes only in an `X-Page-Key` header, never in a URL, so it doesn't end up in logs or history.
- [Plain HTTP on the Wi‑Fi: someone sniffing the network could see a key] → This is accepted, the same as the rest of the box. It's noted in the skill. HTTPS on a LAN box needs certificates that phones won't trust.
- [A page fills the card] → The 20 MB per-file limit and 2 GB kept free, checked on every write. Pages count toward the same free space as uploads.
- [A page's script loaded by the box's Chromium runs on the box] → It runs in headless Chromium with a fresh profile, as any website filter does today. The Origin check keeps it from changing the box.
- [Port 8090 is blocked or in use] → Raspberry Pi OS Lite has no firewall by default. If listening fails, the log says so (`ERROR: Pages on port 8090: …`) and the TV keeps playing, as for the website.
- [An SD card failure loses every page] → Out of scope. The skill that writes a page keeps its source, so it can write the page again.
- [`os.hostname()` differs from the name phones use] → Both come from the card maker's `hostname`. The rename flow (card-maker) changes both.
- [Every page on a box shares one origin (port 8090), so one page's script can read another's `localStorage`, and so a key a phone editor keeps there] → Pages on one box are put there by its owner. The skill that writes a page says so, and a page keeps its key under a name of its own. Per-page origins would need a port or a name per page.
- [DNS rebinding: a public site could point a name at the box and read its pages] → Pages are meant to be readable on the Wi‑Fi anyway, and writing still needs the key. Checking the `Host` header is left out.
- [The box's IP changes] → The filter's name address is unchanged; the next picture uses the new IP, so a page's QR code follows within one refresh. A printed or saved IP link goes stale, as the address code's does today.

## Getting it onto the box

Everything is under `scheduler/`, so after the PR is merged run setup on each box: `ssh -t <user>@<box> 'cd ~/tvBox && sudo bash scheduler/setup.sh'`. Nothing new is installed. Afterwards:
- The log's first lines include `Pages: http://<box>.local:8090/`.
- `curl http://<box>.local/api/pages` answers `[]`.
- The website shows a Pages section reading `No pages on this box.`

Box-only checks (in tasks' Workflow follow-up):
- From a phone on the Wi‑Fi, a page made with curl opens at `http://<box>.local:8090/<name>/`.
- A filter showing it on the TV updates within a minute of a `PUT` (5 s quiet, then Chromium's 10–40 s on the Pi).

**Emulator:** `emulate.sh` gets `--hostname tvbox` (today the container's name is its ID, so page addresses wouldn't open from the Mac) and `-p 8090:8090`.

**Rehearsal:** the change touches `website.js` and `player.js`, which the rehearsal runs. Add to `scheduler/tests/e2e/inside.sh`, reading the container's `hostname` for the expected addresses:
- make a page with `POST /api/pages`;
- `PUT` an `index.html` with its key on 8090, then `GET` it back;
- make a website filter of its address, play it, and check a page picture appears in `/run/tvbox/web/` and the log says `showing http://<box>.local:8090/<name>/`;
- send `POST /api/filters` with `Origin: http://<box>.local:8090` and check the 403.

## Design review

An independent reviewer (the review-opsx-design skill, as a read-only subagent) checked the proposal, both specs and this design against `scheduler/` and its tests. The findings were settled as follows.

BLOCKING:
1. **The Origin check missed the streamed upload route.** Fixed: `refusedOrigin` runs first in `startWebsite`'s callback, ahead of `POST /api/uploads`. The spec adds "a hosted page's upload is refused".
2. **A port-8090 denylist let `Origin: null` through.** Fixed: an allowlist of the website's own port, refusing everything else including `null`. The spec's scenarios add `null`, plus one confirming the box's own page and curl still work.
3. **`.local` addresses don't open on many Android phones.** Settled with the user: pages are opened by the box's current IP. Filters keep the name address; the box swaps in its IP when it loads its own pages, and the Pages list links the IP. The website-filters spec's "The box loads its own pages by its IP" replaces the host-resolver mapping.

WARNING:
- **All pages share one origin.** Added under Risks; the page-writing skill is told.
- **CORS and preflight were never stated.** No `Access-Control-*` headers and 405 for `OPTIONS`, now in the spec with a scenario.
- **The 8090 URL parsing was outside tested code.** A pure `route(method, rawUrl, headers)` in `pages.js`; the path scenario lists raw paths, `%2E%2E` included.
- **The part-file naming was risky.** Part files are now dot-named; the start-up sweep walks nested folders.
- **DELETE's folder pruning had no stopping point.** It stops at the page's folder; the spec's scenario checks that the folder and key survive.
- **The limits weren't in config.js.** `config.pages` now sits beside `uploads`.
- **The player wiring was vague.** `player.pageChanged` is passed as `changed`; `hostname`/`readAddress` are options; `takePagePicture` passes the swapped address on.
- **The emulator's hostname broke page links.** `--hostname tvbox` and `-p 8090:8090`; `inside.sh` reads `hostname`.

SUGGESTIONS taken:
- `/cafe` redirects to `/cafe/`, with a scenario.
- The size-rounding rule is stated in the spec.
- `checkSite` gets the swapped address.

SUGGESTION not taken: a `Host` header check (see Risks).

## Implementation review

Four reviewers (architecture, testing, performance, style) read the built change. What changed because of them:
- **New key and Remove need the page's key** (the user's choice): the box's website is open to the Wi‑Fi, so without this anyone could take a page over.
- The website can't be framed by a page. Files are streamed. A leftover that can't be cleared doesn't stop the player. An unreadable key file is never written over. A key is checked again when a save ends. A failed picture of a changed page is retried after a minute. The box's own write failures are logged and answered 500, over a real connection too. A removal can't take away a folder a save is going into. A file's length is read from the file opened.
- Left as it is: nothing limits how often a key holder's saves start Chromium, beyond the 5 quiet seconds and one Chromium at a time.
