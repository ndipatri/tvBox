# Design

## Context

See proposal.md for why. What is there today:

- A GitHub filter's switch is its name in `github-filters-off.json`. `logic.readFilters` sets `off` on it, and `scheduledFilter` and the next-change times skip what is `off`. The box's own filters never get `off`.
- `POST /api/filters` replaces the whole list, guarded by a version, a hash of the list. The advanced page and the agent tools both save this way.
- `pages.make` makes an empty folder. The website calls it from `POST /api/pages`.

## Goals / Non-Goals

**Goals:** one tap, or one sentence to an agent, puts a page on the TV. A new page never changes what is playing.

**Non-Goals:** schedules for pages already on a box; a schedule file inside a page; changing how GitHub filters are switched.

## Decisions

### An own filter's switch is `off: true` in the filter
It is saved in `filters.json`, so a page's filter is written, off, in one step. Rejected: its name in the list of GitHub ones. That is a second file, so there would be a moment when the filter is on, and a rename would turn it on.

`compileFilter` stays as it is: `readFilters` sets `off: e.off === true` where it sets `source: 'custom'`. An own filter's `off` that isn't true or false is refused in `saveFilters` and skipped with a log line in `readFilters`, not in `filterError`, which GitHub's filters go through too. `tidyFilter` keeps `off: true` for own filters only, so false and GitHub ones drop it.

### The switch belongs to the box, not to the list a save sends
A tick on the page takes effect at once, while other changes wait for **Save filters**. So the list on an open page can be older than the switch.

- `filtersGiven` leaves `off` out of the hash, so a tick doesn't make anyone's page out of date, as for GitHub filters.
- `filtersGiven` adds `was`, the saved name, to each own filter after the hash. The page and the agent tools send it back, as they do `github`.
- `saveFilters` takes the switch from the box's own filter called `was`; if there is none, from the one of the same name (ignoring capitals); if none, from what was sent. `tidyFilter` drops `was`. By name alone, a rename from an old page, or a rename to a name just deleted, would turn a filter on by accident. The second step covers a save sent again after its answer was lost.
- The check for "the list is what is saved already" runs after this, on the text as it would be saved. Every writer puts `off` last, so the same filters give the same text.

### `POST /api/github-filters` takes any filter's name
Rejected: a new address. The old one works, and the page, the agent tool and the rehearsal use it. `switchGithubFilter` becomes `switchFilter`: a usable GitHub filter goes as now; otherwise one of the box's own, found in the raw list by its exact name, gets or loses `off` and the file is written. Everything else in the file stays as it is, filters the box can't use included.

### The website makes the filter, after the page
`pages.js` knows files, not filters, so `website.js` does it when `pages.make` answers 201. `hideAddressCode` is checked before the page is made.

1. Read `filters.json` strictly: missing is an empty list; there but not a list of filters means stop, with a warning. `readRawFilters` can't be used for this, since it gives an empty list for both.
2. If a filter from `readFilters`, so one the box can use, shows the page, answer with its name. It shows it when a website in it is on the pages port, at the box's name, its address now or `127.0.0.1`, with the page as the first part of the path. The player has this as `hostedPage`: it moves to `logic.js`, and both use it.
3. Pick a free name: the title, then ` page`, ` page 2` and up, the title cut, then trimmed, so the whole fits 30. Free means no filter in the raw list or GitHub's has it, and `isFilterName` and the kept names allow it.
4. Put the new filter first and write the file. The raw entries after it are written back untouched. `saveFilters` isn't used: it refuses the whole list for one bad filter.
5. A failure is logged and the page's 201 stands.

It refreshes every 60 minutes because the TV already shows a change to a page the box hosts within about a minute.

### The page
The switch moves out of the GitHub-only branch of `drawFilters`. For an own filter it reads and sets `f.off`, and shows when the filter has days and times or is off. After a tick it changes `off` on that filter in place, so unsaved changes stay. `applyEdit` carries `off` and `was` from the filter that was opened. After a save, the page puts its own current `off` on the filters in the answer, by name: a tick made while the save was on its way is newer. A tick on a filter not saved yet gets the box's refusal, and the tick goes back.

### The agent tools
`switch_filter` replaces `switch_shared_filter`. Its description says a pick goes first and `back_to_schedule` ends it. The `filter` argument gains `off`. When `save_filter` replaces an own filter, `putFilter` gives the new one its `was`, so the box keeps the switch. `get_filters` leaves `was` out. `make_page` gains `hideAddressCode` and answers with the filter, whether it was just made, and what to do next. `remove_filter`'s refusal names the new tool.

The tool reads the filters before and after, to say whether one was added and whether it is off.

### `mcp-server` is archived first
Its spec isn't in `openspec/specs/` yet, and this change modifies it. It is merged and its tasks are done. What is left of it is on the boxes, and is carried to this change's follow-up.

### Tests
Every scenario is reached through what the tests load now: `readFilters`, `scheduledFilter` and the status in `scheduler.test.js` and `player.test.js`; the website's handler with fake files in `website.test.js`; real folders in `pages.test.js`'s style for making a page; `/mcp` in `mcp.test.js`. The page's switch needs a new helper: `filtersPage` in `website.test.js` replaces `drawFilters` with a stand-in, so it never runs the switch. The new one runs the real `drawFilters` with small fake elements.

## Risks / Trade-offs

- **A still page on all day can mark some screens.** → It starts off, and the espresso guide advises hours before turning it on.
- **Turned on while empty, a page shows as a page that isn't there.** → The guide puts the files on first.
- **Going back to older software:** it ignores `off`, so a page's filter would be on all day. → Delete the filter first, or turn it on knowingly.
- **Making a page puts open filter lists out of date**, since one was added. Someone editing filters then is told to reload, as when anyone else changes them. → Rare; `make_page` tells the agent.
- **A pick "until the schedule changes" never ends while an all-day filter is on**, since nothing changes. → The guides say to use **Back to the schedule** or a number of minutes.
- **Bringing back a page whose filter was deleted makes none.** → It is then picked or given a filter by hand, as now.
- **More filters in the list.** → One per page, and they can be deleted.

## The rehearsal

It runs `website.js`, `logic.js` and `player.js`. Its checks for switching Christmas off and for making the pages `cafe` and `harbor` cover the old behaviour. New in `inside.sh`: a page just made leaves the TV as it was, its filter is off, turning it on shows the page, and turning it off goes back. Two later parts change: `cafe`'s filter is removed with the page, and the filter for `harbor` is no longer saved as a second `Harbor`, which would be refused without the rehearsal noticing. It makes the page with `hideAddressCode` and turns its filter on.

## Getting it onto the box

Setup on both boxes: `cd ~/tvBox && git pull && sudo bash scheduler/setup.sh`. The status line and the log are the same as before until a filter is switched.

Then on the cafe box, with the owner's OK: give the Mochi Cafe filter there 01-01 to 12-31 with no times, put it at the top, and turn it off. It keeps the village videos it takes turns with. The owner turns it on, and **Back to the schedule** ends the pick that shows it now.

## Design review

An independent reviewer checked the plan against the code. All of it is settled above.

- **BLOCKING, renaming could turn a filter on:** from an old page, or to a name just deleted. Fixed with `was`, and two scenarios.
- **BLOCKING, an agent's rename didn't match its spec:** fixed the same way, with a scenario.
- **WARNING:** a tick during a save (a scenario); the current `filters` spec (now modified); open lists out of date and picks that never end (Risks); task 5.1's check; the test helper; the rehearsal's `Harbor` and `Cafe`; `make_page`'s advice.
- **SUGGESTION:** the name's trim, GitHub's bad `off`, `off` last, restoring a page: all taken.
