## Context

The address code is drawn by the player's `followCode()`, run each tick: it draws the code when an item starts with a new address, and otherwise leaves it up from item to item, so it never blinks. A website's turns are ordinary playlist items whose path is the page's picture, `playlist.sitePictures[url].file` (see `playlistItems()` in `logic.js`). The websites of the filters playing come from `sitesOf(playlist)`, which reads each site as `{ url, refreshMinutes, filter }`, one entry per address. Websites are checked by `websiteError()` and tidied by `websitesOf()` in `logic.js`, and by `tidyFilter()` and `sitesFrom()` in `website.js`; both tidy steps drop any field they don't know.

## Goals / Non-Goals

**Goals:** the code steps aside for exactly the pages marked, and is back the moment anything else starts; a filter saved, edited or synced from GitHub keeps the setting.

**Non-Goals:** moving the code, or hiding it for anything but a page's picture; changing the box-wide switch or the dark-screen switch.

## Decisions

- **Stored as `hideAddressCode: true` on the website, left out when false.** Filters without it read and save exactly as now, and a box not yet updated ignores it (its checks don't refuse unknown fields). Alternative, a list of addresses on the filter: two places to keep in step when a website is removed.
- **Carried through every tidy step.** `websitesOf()`, `sitesOf()`, `tidyFilter()` and `sitesFrom()` keep the setting, so it survives being read, played, edited and saved. `sitesOf()` keeps one entry per address, as now, marked as hiding when any filter playing hides it.
- **Recognised by the picture on screen.** When `followCode()` sees a new current entry, it checks whether the entry's file is the picture of a site that hides the code (`playlist.sitePictures[url].file` for those sites). If so it calls `hideCode()`. That resets `lastShow`, so the next item that isn't such a page draws the code straight away. Alternative, a flag on the playlist entry: the picture file is already the key the player uses for a site's turn, and a refreshed picture gets a new file but stays in `sitePictures`.
- **Within the tick.** The check runs on the same tick that notices the new item, as drawing does now, so the code can show over the page for up to one tick (a second) before it goes.
- **The black-screen and switched-off paths are untouched.** A page's picture is never on a black screen, so those keep their current rules.

## Risks / Trade-offs

- [The code shows over the page for up to a second as its turn starts] → It's the same delay as drawing; a page with its own code still has it the rest of its turn.
- [A box not updated keeps its code over the page] → The README and the Espresso Station guide say to update the box first.
- [The emulator's TV picture] → It reads `address-code.json`, which `hideCode()` already writes, so it shows the code going and coming back with no change.

## Migration Plan

Merge, then run setup on each box (needs sudo). Nothing to convert: filters without the setting behave as before. To roll back, untick the setting, or go back to the earlier code: the old code ignores the field.
