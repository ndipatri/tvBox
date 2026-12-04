## Context

Each GitHub filter in `playlists/filters.json` names the tags it plays and its days and times; a season folder's videos get its tag. No code changes: the scheduler already handles a plain date range with an evening window.

## Decisions

**Every evening in December, 5–11 pm.** The window is a holiday display, so Christmas plays through the whole month, Christmas Eve, Christmas Day and the days after included, like Halloween does in October. Outside those hours the screen is black as before (or shows the address code on a box set to keep it up on a dark screen).

**One tag, `christmas`.** One video for now, kid-friendly; a `christmas/grownup/` folder and a grown-up filter can come later if needed.

**Last in the list.** Christmas doesn't overlap any other GitHub filter, so order only matters for how the website lists them.

## Testability

`scheduler.test.js` checks the starting filters by name and pins Christmas's days (8 PM on each December day, and not 4 PM or 11:30 PM) through `scheduled`, as the Thanksgiving test does.

## Rehearsal

Content only, but `inside.sh` names the filters, so the rehearsal is run.

## Box-only

On the real TV: the video plays when Christmas is picked under Play.
