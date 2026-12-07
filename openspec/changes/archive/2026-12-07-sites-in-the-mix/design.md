# Design

## Context

See proposal.md, Why. Today the filter checks in `logic.js` (`filterError`, `compileFilter`) allow tags or one `website`. The player keeps two separate paths:
- a tag filter goes through `logic.keepPlaying`, which queues items from `playlistItems` (name order, `nextVideo`, `QUEUE_AHEAD = 3`, a lone photo held with `image-display-duration=inf`);
- a website filter goes through `player.js`'s `showPage` / `putUpPicture`, which load the picture straight into mpv and hold it.

The website refuses to mix a website filter with other picks, and its editor chooses between tags and a website.

## Goals / Non-Goals

**Goals:**
- One path for everything on screen: a site's picture is an entry in the same round as photos and videos.
- Pictures stay fresh in the background, one Chromium at a time.
- The old `website` format keeps working.

**Non-goals:**
- Per-site display times. Every site stays up as long as a photo (`photoSeconds`, 10).
- Live or interactive pages. A site is still a picture.
- Shuffling. The round stays in name order.

## Decisions

### 1. The format: `websites`, with `website` still read
`compileFilter` gives every filter `websites: [{url, refreshMinutes}]`, empty for a tag-only filter, built from `websites` or from the old `website`.

`filterError` requires at least one tag or one site, so a filter with neither is still refused as `it has no "any of" tags`, which keeps the existing filters scenario. `websiteError` is reused for each site. New errors cover:
- more than 10 sites;
- the same address twice;
- `website` and `websites` together;

In the editor, the saved file and `tidyFilter`, only `websites` is ever written. Both marker checks, `isMarker` in `logic.js` and its copy in `website.js`, also require `websites === undefined`. Otherwise a GitHub filter edited on the box to only websites would be read as a marker and replaced by GitHub's version.

*Alternative:* convert `filters.json` once on startup. Rejected because GitHub filters and `github-filters.json` are written elsewhere and must be read as they are.

### 2. Sites are entries in the round
`playlistItems(playlist)` returns the items, then interleaves site entries `{ name: url, path: <picture file>, site: url }`:
- site k goes after item ⌈k·n/m⌉, and with no items the round is just the sites;
- a site joins only when `playlist.sitePictures[url]` has a file taken for the current shape.

The player owns `playlist.sitePictures`; logic only reads it. Site entries skip `itemShape` / `suitsScreen` / `photoOptions`, since a site's picture is already the screen's size. They are queued with `panscan=0` and mpv's normal `image-display-duration` (`photoSeconds`).

`nextVideo` and `resumeAt` work by place in the round, not by name:
- Each entry has a key: its path for items, `site:<url>` for sites.
- `lastQueued` keeps the key and the index it had in the round. The next entry is the one after the last key.
- When that key is gone (a site left out, an item untagged), it continues from the remembered index.

The player keeps `playlist.siteOfFile` (picture path → url) for every picture it has made, including replaced ones that are still queued. That way an mpv filename maps back to its key:
- `keepPlaying` logs `<filter>: showing <url>` when the playing entry's key changes, not its path. A lone site's refresh therefore logs nothing new.
- `nowPlaying` and `setAside`'s `resumeAt` use keys, and `nowPlaying.name` is the address.
- `refilterNow` maps what is on screen to its key in the same way, and uses the same key-based next entry in place of `compareVideos`.
- `turnFor` skips the panscan refit for a site picture.

`playlistItems`'s `none` message is not given for a filter with websites: their own warnings say what's wrong, and the screen is black meanwhile.

*Alternative:* keep `showPage` and let the player cut sites in between items. Rejected because it gives two writers of mpv's playlist and duplicates the hold, queue-ahead and failure logic.

### 3. A lone site uses the lone-photo hold
A filter of one site and nothing else has a round of one picture. `keepPlaying` already holds a lone photo with `image-display-duration=inf`. When the round's only path changes, because a refresh produced a new file, it releases the hold, queues the new picture held, and removes the old entry only after the new one is queued. So there is no black between pictures, which is what `putUpPicture` did by hand. `showPage`, `putUpPicture` and `page` go. Their warnings (can't load, refused, loaded again) move per site into `sitePictures[url]`.

### 4. Taking pictures: `keepSitePictures(playlist)` in the player
Each tick, before `keepPlaying`:
1. Finished Chromium results are put into `sitePictures[url]` as `{file, shape, tried, failing, refusedUrl}`. A result for an address or shape that is gone meanwhile is deleted unseen. Warnings are logged once, as today.
2. If Chromium is free, it starts on the first site that is due, in listed order. A site with no picture at the current shape comes first; otherwise a site is due on `tried.at + refreshMinutes`. One `pageLoading` flag for the whole box, as today.
3. A replaced picture's file goes into `playlist.oldPictures`. Each tick deletes those no longer among mpv's playlist entries, so a queued picture is never deleted under mpv.

`sitesOf(playlist)` replaces `websiteOf`. It returns the sites of every filter picked, in pick order, each address once (the first one's refresh wins). Tag picks have no sites.

When a filter stops, or a site leaves it:
- its Chromium is aborted (one `AbortController` per run, as today);
- its pictures are deleted, at once when mpv is stopped (filter change), otherwise through `oldPictures`.

When the TV is turned, a site's picture at the old shape stays in the round (fitted whole) until its picture at the new shape arrives, as the page stays up today. A site with no picture at the current shape is first in line for Chromium. `refilterNow` no longer returns early for website filters.

Each site in `sitesOf` carries the name of the filter it came from. Warnings and the note use that name, not a Play mix's playlist name.

### 5. The website
- `show()` no longer refuses mixes.
- `choices().websites` and the page's website-only picking go: `pickWith(picks, choice)` just toggles.
- The editor always shows the tag ticks, plus a Websites list (rows with `.url` and `.refresh`, a remove ×, and "Add a website").
- Saving sends `anyOf`/`except` when ticked and `websites` for rows with an address. An empty "any of" with sites is allowed.
- `whatItShows` gives `Any of …; shows <url>, refreshed every N minutes; <url>, …`, or just the sites' part for a site-only filter.
- Backticks and `${` stay out of the page template, as now.

## Risks / Trade-offs

- **Chromium is slow on a Pi** (10–20 s a picture). With many sites on short refreshes, pictures fall behind their refresh. → One at a time, with the most-needed site first. A late refresh just means a slightly older picture. Documented in the skill.
- **Pictures fill `/run/tvbox/web` (tmpfs, in memory).** Up to 10 sites plus at most a few replaced ones queued, about 1–2 MB each, is fine on a Pi 5. → Replaced pictures are deleted as soon as mpv is past them.
- **A site's picture can be a turn old.** It is taken in the background, not as its turn comes. → Accepted: it is at most refreshMinutes plus one round old.
- **After a turn of the TV, a site briefly shows its old-shape picture, fitted with black around it.** → It is replaced as soon as it is retaken, with the newest shape first.

## Testability

- **The filters scenarios** (usable, old single website, bad websites) go in `scheduler.test.js`, through `readFilters` / `checkFilters`, which the loader already exposes.
- **The round scenarios** (take turns, wait for picture, only websites, refreshed site's next turn), the lone-site scenarios, and the can't-load and note scenarios go in `player.test.js`. They use its fake mpv and a fake `webshot`. The existing `cnnBox` and Weather helpers are adapted to `websites`.
- **The page scenarios** go in `website.test.js`: saving through `handle`, Play mixing through `show`, the editor and row text through the page's functions, already extracted for `describeFilter` and `pickWith`.
- **"the box takes a picture of a page at the TV's size"** stays in `webshot.test.js`, unchanged.

Existing tests that change:
- **Adapted:** the lone-site player tests expect site entries queued as `panscan=0,image-display-duration=inf`, not the old `HELD` options, and an old file deleted a tick after the swap. This covers "the page is loaded again on its refresh", "a page that stops loading keeps its last picture", the note tests and turning.
- **Removed, with their scenarios:** "a website filter is usable", "a filter with both tags and a website is skipped", "a website filter with a bad address or refresh is skipped", and "the website plays a website filter only on its own".
- **Changed:** `pickWith`'s three-argument calls and the `choices().websites` checks.

## Rehearsal

This change touches `player.js` and `website.js`, so the rehearsal covers it. The existing "A website filter" section in `inside.sh` keeps its lone-site checks (held, refresh, refused note, can't load).

New check: save Weather as any of `upload` (the rehearsal's red upload) plus two sites, the magenta page and a new cyan page served from the same local server. Then check that:
- the log has `Weather: showing` for both addresses;
- frames show red, magenta and cyan in turn.

## Getting it onto the box

Setup needs rerunning on both boxes: `git pull` in `~/tvBox`, then `sudo bash ~/tvBox/scheduler/setup.sh`.

Afterwards, check:
- the website's status line, and the log's first lines after the restart;
- tvbox's CNN filter, saved in the old format, still shows ABC News;
- a filter saved with tags and two websites shows them in turn.

## Design review

An independent review (review-opsx-design, run as a read-only subagent) found 1 BLOCKING and 7 WARNING findings. All are settled above:

- **BLOCKING: a GitHub edit with only `websites` was read as a marker.** Both marker checks now also test `websites`. A new scenario: "a GitHub filter edited to show only websites stays the box's edit".
- **WARNING: "showing" was logged on every refresh.** It is now logged when the entry's key changes, using `siteOfFile`.
- **WARNING: `refilterNow` and the fallback when the last key is gone.** Both now go by key, then by the remembered index.
- **WARNING: turning the TV went black, with a wrong "Nothing in" message.** The old-shape picture now stays until the new one arrives, and a filter with websites gives no `none` message. The spec says both.
- **WARNING: the refresh scenario was ambiguous with `QUEUE_AHEAD`.** It now says "the turns after the ones already queued".
- **WARNING: test changes were unlisted.** The tests to adapt, remove and change are now listed under Testability.

Suggestions taken:
- Each site carries its own filter's name.
- `turnFor` skips site pictures.
- The `except`-without-`anyOf` rule is dropped.
