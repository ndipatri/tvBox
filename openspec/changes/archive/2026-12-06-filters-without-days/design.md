## Context

`filterError` refuses a filter with no schedule entries, for the box and the website alike, and the website drops custom filters without any when it starts, a clean-up from when tags couldn't be played under Play and such filters were pointless. The scheduler (`scheduledFilter`, `nextScheduleChange`) works from each filter's compiled entries, and Play (`/api/show`) plays any filter by name, scheduled or not.

## Goals / Non-Goals

**Goals:** a filter with no days and times can be saved and kept, and plays when picked.

**Non-Goals:** any change to how scheduled filters play, or to Play.

## Decisions

**No entries means never scheduled.** `filterError` stops requiring entries. A filter with none compiles to no entries, so `scheduledFilter` never picks it and `nextScheduleChange` never counts it: nothing else in the scheduler changes. An entry that is there must still be valid (days, times), as now.

**The start-up clean-up goes.** `dropUnscheduled` in `website.js` is removed outright. Filters it would drop are now usable, so keeping it would delete what people make on purpose. No box has one left to drop (it ran on every start).

**The row says so.** A filter with no entries reads "Only when picked under Play." after what it shows, in place of its days and times.

## Risks / Trade-offs

- **A filter saved without days by mistake** never plays on its own. Its row says "Only when picked under Play.", so it's visible on the page.

## Testability

`scheduler.test.js`: a filter with no entries is usable and never scheduled, and plays when picked. `website.test.js`: the website saves one and keeps it when it starts again; the row's text.

## Rehearsal

`inside.sh` saves a website filter with no days and times and plays it under Play; the website filter section already does the rest.
