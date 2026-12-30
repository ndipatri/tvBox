# Playlists

One folder per season (`halloween`, `thanksgiving`, `christmas`, …). Playlists name a folder in one word: `halloween/` is `halloween`, `halloween/grownup/` is `halloween-grownup`. A folder doesn't include the ones inside it.

```
halloween/            named: halloween
└── grownup/          named: halloween-grownup
christmas/            named: christmas
└── village/          named: christmas-village (the snowy village, so a box can leave it out)
new-year/             named: new-year
videos.json           what each video is called, what it shows and how long it is, so it can be asked for
filters.json          the playlists every box shares: which folders play on which days and at which times
```

`filters.json` holds the shared playlists (Halloween kid, Halloween grownup, Thanksgiving, New Year, Christmas). Each one names the folders it plays (`anyOf`, and optionally `except`) and its days and times, which every playlist needs; see the tvbox-schedule skill for the format. A change here reaches every box with its next sync. Each box can also have its own custom playlists. Where two overlap, the one higher in the box's list wins.

The box copies these into `~/video-scheduler/` a minute after it starts and then every hour. This folder is the master copy: once a season folder exists here, videos in that season on the box that aren't in it are moved to `~/video-scheduler/.removed/`.

- Every video needs its entry in `videos.json`: `title` and `length` as in the main README's table, and `shows`, a sentence that says what someone would call it by. A test checks.
- `.mp4`, `.m4v` or `.mov`, 1080 × 1920 portrait, under 100 MB each (GitHub's limit).
- A playlist plays its videos in file-name order, all its folders mixed; a number prefix (`1-`, `2-`, …) sets the order.
- Videos that start and end on black loop without a visible jump.

See the main [README](../README.md).
