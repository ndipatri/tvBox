# Proposal

## Why

The TV by the espresso machine should show the time and today's weather. Putting them inside a web page doesn't work: the box shows a website as a picture taken now and then, so a clock in the page goes stale. They also belong to the box, not to any one thing it plays. So tvBox gets a new idea, an overlay: something the box draws itself on top of whatever is on the TV, kept live.

## What Changes

- A box can show a **time and weather overlay**: a two-line strip at the bottom-left of the picture (as the viewer sees it). The first line is the time. The second is a coloured weather icon, the temperature now, the sky and today's high and low:
  ```
  7:42 PM
  ⛅ 38° Partly cloudy · H 45° L 31°
  ```
- The strip has an alpha channel: its text, icon and their dark outline are at 50% alpha, with no band behind them, so the picture shows through.
- It is drawn by the player on top of everything mpv shows (videos, photos, website pictures), stays up from item to item, and turns with the TV, like the address code. It leaves the bottom-right corner to the address code.
- The time is redrawn at every new minute. The weather is fetched from Open-Meteo (free, no key) every 15 minutes. If the weather can't be fetched, the last weather stays up for up to 3 hours, then the strip shows only the time.
- It is **hidden whenever the screen is black** (black chosen, nothing scheduled, or nothing that fits the TV), so the window stays dark at night.
- It is **per box** and **off as shipped**. On the box's website, the TV section gets a Time and weather switch and a Place box (a town, e.g. "Bryn Mawr, PA"). The box looks the place up, says what it found, and saves it only on the box (`~/video-scheduler/overlay.json`), never in the repo or on GitHub.
- The log says when the overlay is switched on or off, which place it found, and, once per outage, when the weather can't be fetched.
- The picture of the TV on the website (`/api/tv`) includes the strip, as it includes the address code.

## Capabilities

### New Capabilities
- `tv-overlays`: what the box draws by itself on top of what it plays, starting with the time and weather strip: what it shows, where, when it is up, and how it stays current.

### Modified Capabilities
- `override-website`: the TV section gains the time and weather switch and its place, saved on the box with no PIN, like the other TV settings.
- `box-player`: the picture of the TV includes the strip as well as the address code.

## Impact

- `scheduler/player.js` (drawing and redrawing the strip with mpv, hiding it on black), a new `scheduler/overlay.js` (the text, the weather fetch and its parsing, the place lookup), `scheduler/logic.js` (reading `overlay.json`), `scheduler/website.js` (API and the TV section of the page), `scheduler/mpv.js` (the band's OSD style), `scheduler/setup.sh` (the `fonts-dejavu-core` package), the emulator's picture of the TV, and the rehearsal.
- New network calls from the box to `api.open-meteo.com` and `geocoding-api.open-meteo.com`. No key, no new npm packages (Node's built-in `fetch`).
- README: a short plain line on switching it on. The tvbox-schedule skill: the API and the file.
- Both boxes get it on their next update; it stays off until switched on.
