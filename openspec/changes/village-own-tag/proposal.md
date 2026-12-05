## Why

tvbox2 should play only Mochi at Christmas, while tvbox plays Mochi and the snowy village. Every box shares the GitHub Christmas filter, and a box can't untag a GitHub video, so today no box can leave the village out.

## What Changes

- **The village gets its own tag:** `playlists/christmas/snowy_village.mp4` moves to `playlists/christmas/village/`, so its tag is `christmas-village`.
- **The GitHub Christmas filter plays both:** any of `christmas` and `christmas-village`, so every box still plays Mochi and then the village.
- **A box that wants Mochi only** gets a custom filter on its website (any of `christmas`, except `christmas-village`, the same days and times). Custom filters come first, so it wins.
- README and the tvbox-schedule skill say how.

## Capabilities

### Modified Capabilities

- `filters`: the GitHub filters requirement names `christmas-village` in Christmas, and two scenarios show the village playing from its folder and a box leaving it out.

## Impact

- **Content:** `playlists/christmas/village/snowy_village.mp4`, `playlists/filters.json`, `playlists/README.md`.
- **Tests:** `scheduler.test.js`.
- **Boxes:** at the next sync the old copy goes to `~/video-scheduler/.removed/` and the new folder's copy comes in. tvbox2 gets its custom filter by hand.
