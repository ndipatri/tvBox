## Context

A season is a folder in `playlists/` and an entry in `playlists/filters.json`. The higher playlist wins where two overlap, and a time whose stop is before its start crosses midnight and belongs to the day it starts on.

## Decisions

- **Two schedule entries, one per day.** The evenings end at different times. One range, `12-31` to `01-01`, would give both the same times: until 1 AM on January 2 as well.
- **Above Christmas, rather than ending Christmas on December 30.** A box that has New Year off still has Christmas on New Year's Eve.
- **A folder of its own, `new-year`,** and not one inside `christmas`: a box that plays everything in `christmas` would otherwise need to leave it out, and it isn't a Christmas video.

## Risks

- A box with its own order gets New Year at the bottom. Checked on the owner's boxes: tvbox2 has its own Christmas playlist until 11 PM on December 31, so New Year has to be moved above it there. The cafe box shows its sign all day, which stays.
- The sync is hourly, so it has to be merged at least an hour before 5 PM on December 31.
