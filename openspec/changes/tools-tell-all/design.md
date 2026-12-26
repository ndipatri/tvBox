# Design

## The audit

What the old settings page showed, and what the box and its repo keep, against what the tools gave before this change.

| What | Where it's kept | Before | Now |
|---|---|---|---|
| What's on and why, a picture of the TV | the player | `see_tv` | the same |
| Tags and filters to play | box and GitHub | `what_can_play` | the same |
| Videos from GitHub: names, tags, shapes | the season folders | **tags only** | `what_can_play` |
| What each video shows, and its length | **only the README** | **no** | `what_can_play`, from `playlists/videos.json` |
| Uploads: tags, shape, address | box | `list_uploads` | also in `what_can_play` |
| A picture of an item | box | **uploads only** | `see_uploads` |
| Filters, GitHub's own, which are off | box and GitHub | `get_filters` | the same |
| What a filter plays | worked out | **no** | `get_filters` |
| TV settings, roboPower's reading, the QR code's address | box | `get_tv_settings` | the same |
| How long a photo stays | `config.js` | **no** | `about_box` |
| Pages, versions, removed ones, their files | box | `list_pages`, `read_page` | the same |
| Recent activity | the log | **last 20 lines** | `read_log`, up to 200, or those with some words |
| When GitHub was checked, and whether it worked | the log | **only while in the last 20 lines** | `about_box` |
| The commit the box has, and whether its software is older | git | **no** | `about_box` |
| Videos no longer in GitHub, set aside | `.removed/` | **no** | `about_box` |
| Name, addresses, clock, free space | box | **no** | `about_box` |
| The guide | the README | **no** | `read_guide` |
| The chat's key, PIN and spending | `chat.json` | no | no, on purpose |

A test keeps the first part of this true: every address the website answers with `GET` has a tool that asks it, or is on a short list with the reason.

## Decisions

**One list of what can be played.** The agent already calls `what_can_play` first. A second list beside `list_uploads` is how it came to say there was nothing.

**An item is named by its path,** `christmas/mochi_santa_helper.mp4`. No tag or filter name can have a `/`, so a pick's name, `#family + Christmas + christmas/tree.mp4`, still says which is which. An item with ` + ` in its name can't be picked by itself.

**An item that wouldn't show is refused,** with why. For a tag or filter the box shows black until something suits the TV; for one item that is never what was asked.

**An override whose only items are gone ends,** as for a filter.

**Descriptions are in `playlists/videos.json`,** not read out of the README's tables, which are for people. A test checks that every video has one and that the README names it with the same length.

**The sync leaves a note, `github.json`.** The log can't be relied on: it is trimmed and says other things.

**"Behind GitHub" compares the last commit that changed `scheduler/`,** tests aside. A new video doesn't need setup.

## Risks

- `what_can_play` grows with the uploads, and the chat pays for its length. A hundred uploads add a few thousand tokens, under a cent.
