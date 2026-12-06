## Why

Every filter must have days and times today, so a filter meant only for picking under Play can't be saved. That rules out the main use of website filters: a weather or dashboard page put up by hand when wanted, not on a timer. Tag filters are the same: "Christmas photos" kept to play now and then shouldn't need a made-up schedule.

## What Changes

- **A filter may have no days and times.** It's never scheduled, and plays only when picked under Play (for any of the usual lengths of time). This goes for tag and website filters alike.
- **The website saves one** instead of refusing it, and the box keeps one in `filters.json` instead of skipping it.
- **The box no longer deletes them.** The website stops dropping custom filters without days and times when it starts (a clean-up from before tags could be played, which would now delete filters people made on purpose).
- **The page** describes one as "Only when picked under Play" in its row.

## Capabilities

### Modified Capabilities

- `filters`: the "A filter needs days and times" requirement goes; a filter with no days and times is kept and plays only when picked; the website's list of what it refuses no longer includes "no days and times".
- `website-filters`: a website filter, like any other, may have no days and times.

## Impact

- **Code:** `scheduler/logic.js` (`filterError`), `scheduler/website.js` (`dropUnscheduled` removed, the row's text).
- **Tests:** `scheduler.test.js`, `website.test.js`, `inside.sh`.
- **Boxes:** nothing to migrate. Needs an update (git pull and setup, with sudo) on each box.
- This PR also archives the finished `website-filters` change.
