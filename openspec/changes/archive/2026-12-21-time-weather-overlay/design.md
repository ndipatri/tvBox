# Design

## Context

See proposal.md for why. What exists today:

- The player (`scheduler/player.js`) runs a tick every `checkSeconds` (1 s) and drives mpv over its JSON IPC socket (`scheduler/mpv.js`, positional command arrays). mpv turns the picture with `video-rotate`; OSD and overlays are **not** turned by it.
- The address code is the one thing the box already draws on top: `overlay-add` slot 1, raw BGRA pixels, placed by `codeCorner(turned, width, height, …)` so it sits bottom-right for the viewer, with its state in `/run/tvbox/address-code.json` for the emulator's picture of the TV (the emulator's mpv draws nothing).
- TV settings saved on the box with no PIN (`screen.json`, `flip.json`, `tilt.json`, `address-code.json` in `~/video-scheduler`) are read by `logic.js` each tick and written by `website.js`.
- `/api/tv` is mpv's `screenshot-to-file … window`, which includes what mpv draws on top.

## Goals / Non-Goals

**Goals:** a live two-line strip with a weather icon, drawn by mpv over any item and kept current by the player; a small "overlays" seam in the player that a later overlay can join.

**Non-Goals:** other overlays; picture icons; °C, 24-hour time or a choice of corner (all fixed for now); moving the address code into the new seam; any change to the easy page at `/`.

## Decisions

1. **Draw the strip as mpv OSD text (`osd-overlay`, ASS), not as pixels.** Sent positionally, since `MpvClient.command` sends arrays: `osd-overlay <id 1> ass-events <data> <res_x = panel w> <res_y = panel h> 0 no no`; taken down with format `none`. The event sets `\1a&H80&`, `\3a&H80&` and `\4a&H80&`, so the text, icon, outline and shadow are all at 50% alpha whatever the OSD style says; the colour change for the icon (`\c`) leaves alpha alone. The data is one ASS event: `{\an1\pos(x,y)\frz<deg>\q2\fs<size>}` + the time line + `\N` + `{\c&H<icon colour>&}<icon>{\c&HFFFFFF&}` + the weather. `\q2` stops libass wrapping at res_x (the panel's width, not the turned edge). `\frz` is counter-clockwise and `video-rotate` clockwise, so the strip uses `\frz = (360 - turned) % 360`. There is no band: `mpvArgs` sets `--osd-border-style=outline-and-shadow` and a dark `--osd-outline-color`, so the half see-through text keeps a dark edge over light pictures. *Alternative:* render text to BGRA (ffmpeg `drawtext`) and `overlay-add` slot 2 like the QR code. Rejected: a process per minute, a font path, and pixel turning by hand; libass already turns text. `osd-overlay` shows with `--osd-level=0` (that gates mpv's own messages; script overlays such as stats render at level 0) and is in `screenshot … window`; both are checked on the box.
2. **Icons are font symbols** (☀ ⛅ ☁ ☂ ❄ ⚡ from DejaVu Sans) coloured with `\c`, not pictures: no image files, and they turn and scale with the text. If the box's DejaVu lacks ⛅ (U+26C5), Partly cloudy uses ☁; checked with `fc-list` on the box. *Alternative:* BGRA icon pictures through `overlay-add`. Rejected for the same reasons as 1.
3. **Placement is a pure function**, `stripPlacement(turned, width, height, margin)` → `{ x, y, frz, size }`, the strip's counterpart of `codeCorner`. Viewer bottom-left maps to panel bottom-left, top-left, top-right, bottom-right for 0/90/180/270. Text size is `round(min(viewerWidth / 26, min(w, h) / 20))`: 42 px portrait, 54 px landscape. The longest second line (`⛅ 38° Partly cloudy · H 45° L 31°`, about 33 characters at ~0.6 em) is then ~830 px, inside a 1080 px portrait width less the margins and the 120 px address code.
4. **The text is pure functions** in a new `scheduler/overlay.js`: `skyFor(code)` → `{ sky, icon, colour }` or null; `stripLines(now, weather)` → one or two lines; `stripEvent(lines, icon, placement)` → the ASS event. `weather` is `{ temp, code, high, low, fetchedAt }` or null, used only if under 3 h old, and its high and low only on the same local day as `fetchedAt`.
5. **The player owns the weather.** `followStrip()` runs each tick after `followCode()`: reads `overlay.json` (through `logic.readOverlay()`), decides up or down exactly as "an item is on screen" (the same test the code uses for black: `active`, `playlistItems(active).items.length`, and a current entry), makes the event, and sends `osd-overlay` only when the event changed (new minute, new weather, new turn), and format `none` to take it down. A fetch is started, not awaited by the tick, when on with a place and there has been no *try* for this place in the last 15 minutes, or on switching on; one at a time. Each fetch remembers its place, and its answer is dropped if the place has changed. The first failure after a success or start logs `WARNING: Couldn't fetch the weather: <why>`; the first success after failures logs `Weather is back.` Fetch is injected (`options.fetchWeather`, defaulting to Node's `fetch` of `api.open-meteo.com/v1/forecast?latitude=…&longitude=…&current=temperature_2m,weather_code&daily=temperature_2m_max,temperature_2m_min&temperature_unit=fahrenheit&timezone=auto&forecast_days=1`, 10 s timeout), so player tests drive it with the fake clock and FakeMpv.
6. **The website owns the place lookup.** `POST /api/overlay { place }` calls `geocoding-api.open-meteo.com/v1/search?name=<town or ZIP>&count=10&language=en` (with `&countryCode=US` for a 5-digit ZIP; 10 s timeout; injected as `options.geocode` for tests), picks per the spec (US state codes mapped to names; otherwise compared with `admin1`, `country` or `country_code`, case-blind), and writes `{ show, place: { name, region, country, latitude, longitude } }` to `~/video-scheduler/overlay.json`. `{ show }` alone keeps the place; `{ place: "" }` clears it. The player sees a new place on its next tick and fetches at once. The place is never in the repo, and is sent only to Open-Meteo; the log names the town only.
7. **Emulator:** the player also writes `/run/tvbox/strip.json` (`{ showing, lines, icon, x, y, frz, size }`; named apart from the setting file `~/video-scheduler/overlay.json`), like `address-code.json`, and `tests/e2e/emulator/tv.js` draws the lines on its picture of the TV.

## Risks / Trade-offs

- [libass needs a font] → setup.sh adds `fonts-dejavu-core` to its apt list.
- [`osd-overlay` on the Pi's DRM output may not show, or not in captures] → first box check after implementing, with the picture from `/api/tv`; if it fails, fall back to Decision 1's alternative without changing the specs.
- [Font symbol missing on the box] → Decision 2's fallback; the strip still reads without the icon.
- [Open-Meteo down or the box offline] → the 3-hour rule, then time only; tries every 15 minutes, never blocking the tick. The box keeps playing offline as required.
- [A wrong place picked] → the website says the name it found; the person can retype with a state or a ZIP.
- [Strip overlaps the address code] → two lines and text sized from the viewer's width (Decision 3); checked on the box picture portrait and landscape.

## Testability

- FakeMpv (`scheduler/tests/fake_mpv.js`) throws on unknown commands, so it gains `osd-overlay`, keeping `osd.overlays[id]` (the data, or removed on `none`) so tests can ask what is up at any fake second.
- `tv-overlays`: text, sky and icon, unknown code, time only, yesterday's high and low, sizes and placement through `overlay.js` and the exported `stripPlacement`; the minute redraw, 15-minute tries, the 3-hour rule and its one warning, the weather coming back, an old place's answer dropped, up while playing, and down on black / nothing fits / switched off / no place through `player.test.js` with FakeMpv, the fake clock and an injected `fetchWeather`.
- `box-player` "Takes a picture of the TV": the existing tests keep their names; the requirement only adds that the strip is in the picture, which `window` mode gives.
- `override-website`: through `website.test.js` with an injected `geocode`, reading the saved file and the log; the page checkbox by the page's HTML, as the address-code switch test does.
- `setup.test.js` checks `fonts-dejavu-core` is in setup's apt list, as it does for `qrencode`.
- Rehearsal: the change touches `player.js`, `mpv.js`, `website.js` and setup's apt list, so `box.e2e.sh` / `inside.sh` cover it; `inside.sh` gains a check that `POST /api/overlay {"show":true}` is saved and logged, and that the player writes `/run/tvbox/strip.json` with `showing: false` (no place, so nothing drawn; no network lookups in the rehearsal).

## Getting it onto the box

Anything under `scheduler/` changes, so setup is rerun on each box: `cd ~/tvBox && git pull && sudo bash scheduler/setup.sh` (the person types the password). Then on tvbox's advanced page: tick "Show the time and weather on the TV", type the place, Set. Check the status line, the log's `Time and weather` lines, and the picture of the TV for the strip, portrait and landscape. It stays off on tvbox2 until switched on there. To undo on a box without a new update: untick the switch.

## Design review

An independent reviewer (review-opsx-design, read-only) reviewed the proposal, specs and design against `scheduler/` and its tests.

- **BLOCKING: the one-line strip doesn't fit a portrait TV** (1080 px wide, beside the 120 px code). Settled with the user: two lines (time, then weather), with text sized from the viewer's width (Decision 3), and `\q2` so libass doesn't wrap at the panel width. The user also asked for a weather icon (Decision 2).
- **WARNING: the band isn't an ASS override** → mpv OSD style flags in `mpvArgs` (Decision 1). Later dropped: see below.
- **WARNING: named-argument command form** → positional `osd-overlay` arguments; FakeMpv gains `osd-overlay` (Testability).
- **WARNING: retry storm offline, and switching on didn't fetch** → 15 minutes counted from the last try, a fetch on switching on, old-place answers dropped (spec and Decision 5).
- **WARNING: spec gaps** → scenarios for the weather coming back, the exact warning line, and yesterday's high and low after midnight.
- **WARNING: weak snapshot scenario** → dropped; the box-player "Takes a picture of the TV" requirement is modified instead.
- The user asked for the overlay to have an alpha channel. It first had a black band at 50% alpha behind solid text; after seeing it, the user asked for no band and the text and icon at 50% alpha instead (spec scenario and Decision 1).
- Suggestions taken: `strip.json`, a geocode timeout and US ZIPs, clearing the place, a setup test for the font, rollback by unticking.
