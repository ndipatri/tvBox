## Context

`readFilters` builds the box's filters from `filters.json` (the box's own, made on the website) followed by `github-filters.json` (copied from the repo by sync every hour). The website saves only the box's own; GitHub filters are shown read-only, and since the last change can be turned off per box (`github-filters-off.json`).

## Goals / Non-Goals

**Goals:** edit a GitHub filter on a box (tags, days, times) and keep that edit; order every filter freely; unedited GitHub filters keep following GitHub.

**Non-Goals:** renaming or deleting GitHub filters on a box (turning one off does what deleting would, and can be undone); changing GitHub's filters from a box.

## Decisions

**Markers in `filters.json` hold a GitHub filter's place.** `{"github": "Christmas"}` means "GitHub's Christmas, here". An entry with `github` and its own tags and schedule is the box's edit. Anything else is the box's own filter, as today. So `sync` and `github-filters.json` don't change, and an existing `filters.json` needs no migration.

**Edited means different from GitHub's, decided on save.** The website compares each GitHub filter it's sent with GitHub's current one (after the same clean-up it does for every filter): the same is saved as a marker, different in full. Editing a filter back to how GitHub has it makes it follow GitHub again; **Use GitHub's version** on the page does that.

**GitHub filters not placed come last, in GitHub's order.** That keeps today's behaviour for every box (own filters first) and puts a new GitHub filter at the bottom, where it can be moved.

**A dropped GitHub filter:** a marker whose GitHub filter is gone is skipped (nothing to play); an edited one stays, as the box's.

**Names:** a GitHub filter keeps its name (the marker and the "off" setting go by it), so the website refuses another name for one. The box's own filters still can't take a GitHub name.

**Off stays as it is:** `github-filters-off.json` by name, for GitHub filters, edited or not.

**The page** edits a copy of the one list, as it does the own filters today, and sends it all with **Save filters**. The editor's name field is read-only for a GitHub filter. `githubVersion(filters, github, i)` (DOM-free) gives the list with filter `i` back to GitHub's.

## Risks / Trade-offs

- An edited GitHub filter misses GitHub's later fixes to it. The page marks it "changed on this box" and offers **Use GitHub's version**.
- `dropCustomCopies` (run once on a new box) skips entries with `github`, so it can't drop an edit.

## Testability

`scheduler.test.js` covers the merged order (markers, edits, appended and dropped GitHub filters) and an edit surviving a GitHub change; `website.test.js` covers listing, saving as marker or edit, refusing a rename, and the page's list and `githubVersion`.

## Rehearsal

`inside.sh` saves a list with an edited Christmas and a marker through the website on the real image, and checks `filters.json` and `/api/filters`.
