## Context

A box's filters are its custom filters (`filters.json`, made on its website) followed by the GitHub filters (`github-filters.json`, copied by sync from the repo). `scheduledFilter` plays the first one whose schedule covers now. Custom filters can't take a GitHub filter's name, so a box can't replace one, only come before it, which doesn't help on nights its own filter leaves dark.

## Decisions

**Turn off by name, in a file of its own.** `github-filters-off.json` holds `{"off": [names]}`. Sync never touches it, so it survives GitHub updates. A name GitHub drops just stops matching; the website prunes names that aren't GitHub filters when it saves.

**Off means off the schedule only.** `readFilters` keeps the filter, marked `off: true`; `scheduledFilter` and `nextScheduleChange` skip it. Play, overrides, and the tags-in-use list (which hides tags GitHub filters name) treat it as before, so it can still be picked under Play.

**An unreadable file turns nothing off,** with one warning, like the other settings files.

**No PIN,** like saving filters and the TV switches.

**On the page:** a tick box under each GitHub filter, "Plays on its schedule on this box", ticked unless turned off. Changing it posts straight away and reloads the filters and status.

## Testability

`scheduler.test.js`: with tvbox2's filters (Christmas no village before the GitHub ones) and Christmas turned off, Monday Dec 7 at 8 PM is black, Friday Dec 11 and Tuesday Dec 22 play Christmas no village; an override still plays Christmas; a bad file turns nothing off, warned once. `website.test.js`: the route saves, answers, logs and refuses; the page has the switch.

## Rehearsal

`inside.sh` turns Christmas off and on through the website on the real box image and checks the file, the log and `/api/filters`.
