# Tasks

## 1. The strip's text, icon and placement (pure functions)

- [x] 1.1 Add `scheduler/overlay.js` with `skyFor(code)` (sky, icon, colour per the spec's table), `stripLines(now, weather)` (time line; weather line with the 3-hour and same-day rules) and `stripEvent(lines, icon, placement)` (the ASS event: `\an1\pos\frz\q2\fs`, solid `\1a`/`\3a`, the icon in its `\c` colour, `\N` between lines); verify with tests named after the scenarios "the strip reads the time, then the icon, temperature, sky, high and low", "the strip names the sky and its icon from the weather code", "an unknown weather code leaves out the sky and icon", "the strip shows only the time before any weather arrives" and "yesterday's high and low are not shown after midnight".
- [x] 1.2 Add `stripPlacement(turned, width, height, margin)` (export it beside `codeCorner`), with size `round(min(viewerWidth / 26, min(w, h) / 20))` and `frz = (360 - turned) % 360`; verify with tests "the strip sits bottom-left however the TV faces" and "the strip text is sized to the viewer's width".

## 2. The setting on the box and the website

- [x] 2.1 Add `logic.readOverlay()` (off and no place when missing or unreadable, logged once) and `OVERLAY_PATH` (`~/video-scheduler/overlay.json`); verify through the website tests in 2.2.
- [x] 2.2 Add `GET /api/overlay` and `POST /api/overlay { show }` / `{ place }` to `website.js`, with the injected `geocode` (Open-Meteo search, 10 s timeout, `countryCode=US` for a 5-digit ZIP, state-code mapping, empty place clears), the log lines, and 400 `Couldn't find that place.`; verify with tests "the overlay is off with no place until set", "the overlay is switched on and off with no PIN", "a place is looked up and saved", "the state after the comma picks the match", "an empty place clears it" and "a place that can't be found is refused".
- [x] 2.3 Add the TV-section checkbox "Show the time and weather on the TV", the Place box with Set, and the saved place or "No place set" to the advanced page; verify with the test "the page has the time and weather switch under TV".
- [x] 2.4 Document `/api/overlay` and `overlay.json` in `.claude/skills/tvbox-schedule/SKILL.md`, and add one plain README line on switching the time and weather on; verify by reading both.

## 3. Drawing it with mpv

- [x] 3.1 Teach FakeMpv `osd-overlay` (positional `id, format, data, res_x, res_y, z, hidden, compute_bounds`), keeping `osd.overlays[id]` and removing it on `none`; verify the existing player tests still pass.
- [x] 3.2 Add `--osd-border-style=background-box`, `--osd-back-color=#80000000` and a dark `--osd-outline-color` to `mpvArgs`, and `fonts-dejavu-core` to setup's apt list; verify with the test "the strip's band lets the picture through" (mpv args and the event's solid text alpha) and a `setup.test.js` check for the package beside the `qrencode` one.
- [x] 3.3 Add `followStrip()` to the player tick after `followCode()`: up while an item is on screen and the overlay is on with a place, down (format `none`) on black, nothing fitting, switched off or no place; redraw only when the event changes; redraw at once after a turn; write `/run/tvbox/strip.json`; verify with tests "the strip stays up while items play", "the strip goes away on black", "the strip goes away when nothing fits the TV", "switching the overlay off takes the strip away at once", "the overlay without a place shows nothing" and "the time changes on the minute".
- [x] 3.4 Add the weather fetch to the player (injected `fetchWeather`, Open-Meteo forecast in °F with `timezone=auto`, 10 s timeout, not awaited by the tick, one at a time, every 15 minutes from the last try, at once on switching on, start and a new place, old-place answers dropped, the warning and `Weather is back.` log lines); verify with tests "the weather is fetched every 15 minutes", "a failed fetch keeps the last weather for 3 hours", "the weather coming back is logged once" and "a weather answer for an old place is thrown away".
- [x] 3.5 Keep the box-player "Takes a picture of the TV" tests passing unchanged (the requirement now names the strip); verify `node --test scheduler/tests/` and `node openspec/check-scenarios.js` both pass.

## 4. The emulator and the rehearsal

- [x] 4.1 Make `scheduler/tests/e2e/emulator/tv.js` draw the strip from `/run/tvbox/strip.json` (two lines, the icon, the band at 50% alpha, turned like the picture); verify by starting the emulator, switching the overlay on with a place, and looking at http://localhost:8081/ portrait and landscape.
- [x] 4.2 Add an `inside.sh` check that `POST /api/overlay {"show":true}` is saved and logged and that `/run/tvbox/strip.json` says `showing: false` with no place; verify `bash scheduler/tests/e2e/box.e2e.sh` passes.

## 5. On the real box

- [ ] 5.1 After setup on tvbox, switch the overlay on with "Bryn Mawr, PA" and check the picture from `/api/tv`, portrait and landscape: the strip shows (so `osd-overlay` works with `--osd-level=0` and in `window` captures), the band lets the picture through, the icon draws (`fc-list | grep -i dejavu`; if ⛅ is missing, Partly cloudy falls back to ☁), and the strip clears the address code. If `osd-overlay` doesn't show, switch to the pixel-overlay fallback in design.md before merging.

## Workflow follow-up

- After the PR is merged, on each box: `cd ~/tvBox && git pull && sudo bash scheduler/setup.sh`, then check the website and the log.
- Archive `time-weather-overlay` (and the earlier `retry-missing-picture`) in a following PR.
