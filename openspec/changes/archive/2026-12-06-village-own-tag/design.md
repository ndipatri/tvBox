## Context

A video's GitHub tag comes from its folder, and the shared filters in `playlists/filters.json` reach every box. A box's own filters (`~/video-scheduler/filters.json`, made on its website) come before the GitHub ones, and a filter can leave tags out with `except`.

## Decisions

**A subfolder, like `halloween/grownup`.** It's the existing way to give some of a season's videos their own tag. No code changes.

**The shared filter plays both tags.** Nothing changes on a box until someone gives it its own filter, so tvbox (and any new box) keeps playing the village.

**Leaving it out is a box setting, not a GitHub one.** Which box shows what is local; a custom filter "Christmas no village" (any of `christmas`, except `christmas-village`, Dec 1–31, 17:00–23:00) does it on tvbox2. Filter names can't hold commas.

**File order is unchanged.** A filter plays its videos in file-name order with all its folders mixed, so Mochi still plays before the village.

## Testability

`scheduler.test.js` plays the starting Christmas filter over `christmas/` and `christmas/village/` and gets both, then adds the custom filter and gets Mochi only, scheduled in its place on a December evening.

## Rehearsal

Content only, and `inside.sh` names filters but not their tags, so the rehearsal is run as usual.
