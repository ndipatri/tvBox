## Why

It's Christmas, and there are no Christmas videos or a Christmas filter, so the window is black all December. The first Christmas video, Mochi as Santa's helper, is ready.

## What Changes

- **A Christmas season folder:** `playlists/christmas/` (tag `christmas`), with `mochi_santa_helper.mp4`.
- **A Christmas GitHub filter:** any of `christmas`; every day Dec 1–31, 17:00–23:00. It comes last, after Thanksgiving, so a box's filters are Halloween kid, Halloween grownup, Thanksgiving, Christmas.
- README: the Christmas filter in "What's playing", the video in "The videos", its prompt in "The prompts". The skills list the new filter and the video's cost.

## Capabilities

### Modified Capabilities

- `filters`: the GitHub filters requirement adds Christmas, with a scenario pinning its days and hours.

## Impact

- **Content:** `playlists/christmas/mochi_santa_helper.mp4`, `playlists/filters.json`, `playlists/README.md`.
- **Tests:** `scheduler.test.js`, `website.test.js` and `inside.sh`, which list the GitHub filters by name.
- **Docs:** README, the tvbox-schedule and tvbox-video skills.
