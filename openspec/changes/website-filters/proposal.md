## Why

A filter can only play videos and photos. Some things worth showing in the window are web pages: the weather, a countdown, a calendar, a scoreboard. A filter should be able to show a web page on its schedule, read-only, since the box has no keyboard or mouse.

## What Changes

- **A filter can show a website instead of tags:** `"website": { "url": "https://…", "refreshMinutes": 1 }` in place of "any of" and "except". It has days and times like any filter, and can be one of the box's own filters or a GitHub filter.
- **The box shows the page as a picture:** Chromium, installed by setup and running out of sight (headless), loads the page at the TV's size (1080 × 1920 portrait, 1920 × 1080 landscape) and saves a picture of it; mpv shows that picture, held on screen like a lone photo. It's loaded again every `refreshMinutes` (1 by default), and again at the new shape when the TV is turned. The page doesn't move between refreshes, and nothing on it can be tapped.
- **Everything else keeps working:** the address code, portrait turning, See the TV, overrides and the schedule treat a website filter like any other.
- **A page that can't be loaded** keeps its last picture, or leaves the screen black if there's none yet, and the log says why.
- **Played on its own:** under Play, a website filter can't be combined with tags or other filters.
- **The page:** the filter editor offers "Shows: tags / a website", with the address and how often to refresh.
- README, the tvbox-schedule skill and the emulator skill say how.

## Capabilities

### New Capabilities

- `website-filters`: filters that show a web page on their schedule: what makes one usable, how the box loads and shows the page, what happens when it can't, playing one from Play, and editing one on the page.

## Impact

- **Code:** `scheduler/logic.js` (checking website filters; a website filter's playlist), a new `scheduler/webshot.js` (runs Chromium for a picture of a page), `scheduler/player.js` (shows and refreshes the page), `scheduler/website.js` (saving, Play, the editor), `scheduler/setup.sh` (installs `chromium`).
- **Tests:** `scheduler.test.js`, `player.test.js` (with a fake renderer), `website.test.js`, a `webshot` test, and the rehearsal (the test image gets Chromium; a page served inside the container is shown).
- **Boxes:** each needs an update (setup, with sudo); Chromium is about 300 MB to install. Chromium uses roughly 300 MB of memory while loading a page, then exits; the Pi 5s have 4 GB.
- **Out of scope:** pages that need a login, interacting with a page, and a live (moving) page; those can come later.
