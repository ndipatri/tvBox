## Why

On tvbox, Christmas was edited to play uploads too, then **Save filters** was tapped with the editor still open. Save sends only the list, and an edit is only put into the list by the editor's **Done** button, a small plain button at the bottom of the editor that is easy to miss, so the change was quietly lost.

## What Changes

- **Save filters keeps what's open in the editor:** with the editor open, Save first puts its changes into the list, as Done would, then saves.
- **Done stands out:** the editor's button is a highlighted (primary) button, labelled **Done editing**, next to **Cancel**.
- This PR also archives the finished `edit-github-filters` change.

## Capabilities

### Modified Capabilities

- `override-website`: the page edits filters with no PIN; saving keeps an open edit, and Done editing is highlighted.

## Impact

- **Code:** `scheduler/website.js` (the page's Filters section: `applyEdit`, Save, the editor's buttons).
- **Tests:** `website.test.js`.
- **Boxes:** needs an update (setup, with sudo) on each box.
