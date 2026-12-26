# The tools tell all the box knows

## Why

Asked to play "the Mochi Christmas video", the box's chat said there was no such video. There is: `christmas/mochi_santa_helper.mp4`. The tools name only the uploads. Of the videos that come from GitHub they give the tags, so an agent can't tell which videos a box has, and nothing can play just one.

The tools are the only way to run the box, so they have to give everything the box and its repo know about it. An audit (see the design) found more that they leave out.

## What Changes

- `what_can_play` names every video and photo on the box, GitHub's too, with what each shows, its tags, length and shape, and whether it suits the way the TV faces.
- `play` takes `items`: one or more videos or photos by name.
- `get_filters` says what each filter plays now.
- `see_uploads` also shows a frame of a video from GitHub.
- `about_box`, new: the box's name, addresses, clock, free space, how long a photo stays, when GitHub was last checked and how that went, whether the box's software is behind GitHub's, and the videos set aside.
- `read_guide`, new: the README, a section at a time.
- `read_log` can give more lines, or only those with some words in them.
- Agents are told to look in `what_can_play` before they say something isn't there.
- `playlists/videos.json`, new: a name, a sentence and a length for each video. Every video needs one.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `agent-tools`: what the tools give, and playing one item.
- `overrides`: an override can name items.
- `video-sync`: the box gets the videos' descriptions, the guide, and a note of how the last check went.

## Impact

`mcp.js`, `website.js`, `logic.js`, `sync_videos.sh`, `setup.sh`, their tests, the rehearsal, the README and the guides for agents. No packages. Both boxes need setup.

## Not in this change

The chat's key, PIN and spending, and the Wi‑Fi's password, stay out of the tools on purpose: anyone on the Wi‑Fi can use them.
