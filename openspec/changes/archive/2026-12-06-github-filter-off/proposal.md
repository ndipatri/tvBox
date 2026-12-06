## Why

tvbox2 should play its own Christmas filter (Mochi only, Friday to Sunday nights, plus every night of Christmas week) and be dark on the other nights. But the GitHub Christmas filter plays every December evening on every box, so on Monday to Thursday nights it takes over on tvbox2, village and all. A box can't change or leave out a GitHub filter.

## What Changes

- **A box can turn a GitHub filter off:** saved on the box in `~/video-scheduler/github-filters-off.json` (`{"off": ["Christmas"]}`). A filter turned off doesn't play on its schedule on that box; it still plays when picked under Play. Other boxes aren't affected.
- **The website:** `POST /api/github-filters {name, on}` (no PIN, like the other filter settings) turns one off or back on, logged; `GET /api/filters` also answers `off`. On the page, each GitHub filter gets a switch, "Plays on its schedule on this box".
- README and the tvbox-schedule skill say how.

## Capabilities

### Modified Capabilities

- `filters`: a new requirement, a GitHub filter turned off on a box doesn't play on its schedule.
- `override-website`: a new requirement, the website turns GitHub filters off and on.

## Impact

- **Code:** `scheduler/logic.js` (`readGithubOff`, `off` on GitHub filters, `scheduledFilter` and `nextScheduleChange` skip them), `scheduler/website.js` (route, page switch).
- **Tests:** `scheduler.test.js`, `website.test.js`, `inside.sh`.
- **Boxes:** both need the update (setup, with sudo). Then tvbox2 turns Christmas off.
