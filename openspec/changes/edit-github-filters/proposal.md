## Why

The GitHub filters reach every box and are read-only on the website: a box can only turn one off, or add its own filter above it under another name. To change Christmas's days on tvbox2, we had to make "Christmas no village" and turn Christmas off. Once a GitHub filter is on a box, it should be editable there like any other filter.

## What Changes

- **One list of filters per box**, in any order: the box's own filters and the GitHub filters, mixed, each movable up and down. It's saved in the box's `filters.json`:
  - a GitHub filter the box hasn't changed is saved as a marker, `{"github": "Christmas"}`, holding its place, and still follows GitHub;
  - a GitHub filter edited on the box is saved in full, with `"github": "Christmas"`, and is the box's from then on: GitHub's later changes to it don't reach that box.
- **GitHub filters not in the box's list come after it**, in GitHub's order, so a box with only its own filters works as today (its filters first), and a new GitHub filter arrives at the bottom.
- A GitHub filter GitHub drops leaves the box, unless it was edited there.
- **The website** lists the one list (`GET /api/filters` → `{ filters, github, off }`, each GitHub one marked `github`, and `edited` when changed on the box) and saves it (`POST /api/filters`). A GitHub filter sent the same as GitHub's is saved as a marker; one that differs is saved as the box's. A GitHub filter keeps its name.
- **The page** shows one Filters list: every filter has ↑, ↓ and Edit; GitHub ones say "From GitHub" (or "From GitHub, changed on this box", with **Use GitHub's version**), keep their name in the editor, have no Delete, and keep the "Plays on its schedule on this box" tick.
- The separate read-only "From GitHub" list goes.
- This PR also archives the finished `village-own-tag` and `github-filter-off` changes.

## Capabilities

### Modified Capabilities

- `filters`: the box keeps its filters in one order; the website saves GitHub filters as GitHub's or the box's; custom copies are dropped, but not edited GitHub filters.
- `override-website`: the page edits every filter in one list.

## Impact

- **Code:** `scheduler/logic.js` (`readFilters`, `listFilters`), `scheduler/website.js` (`saveFilters`, `GET /api/filters`, the page's Filters section).
- **Tests:** `scheduler.test.js`, `website.test.js`, `inside.sh`.
- **Boxes:** nothing to migrate: an existing `filters.json` holds only the box's own filters, which keep coming first. Needs an update (setup, with sudo) on each box to get it.
