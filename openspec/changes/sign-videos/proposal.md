# Proposal

## Why

Pages on the TV now run live and can play a video, but a cafe sign can only have a picture at its top. Putting a video there by hand took an agent, a computer with ffmpeg, a changed copy of the sign and a page time set to match. The owner wants to choose a video from their phone.

## What Changes

- The big picture at the top of a cafe sign can be a video. It plays without sound, round and round.
- The sign's phone app gets a button, **Choose a video**. It opens a new page of the box's website, where the owner picks one of the videos on the box, or one from the phone.
- The box makes its own copy of the video for the page: small enough for the page, without sound, and without where it was filmed. The one picked stays as it was.
- A website in a playlist can have `wholeVideo`: its turn lasts until the video on the page has played once, and the video starts from its beginning each turn. New pages get it. A page with no video keeps its turn of 10 seconds, or its own time.
- Agents, the box's chat included, get a tool that puts a video on a page.
- The pages server gives videos their type, and any part of one that is asked for.

## Capabilities

### New Capabilities
- `page-videos`: how a video gets on a page the box hosts, how it is served, and how a page stays on the TV until its video ends.

### Modified Capabilities
- `espresso-sign`: the top of the sign can be a video, chosen from its phone app.
- `visitor-page`: the box's website has one more page, for choosing a page's video.
- `hosted-pages`: a new page's playlist shows its whole video.
- `live-pages`: a video goes on from where it was, unless its website has `wholeVideo`.
- `website-filters`: a website's `wholeVideo`.
- `agent-tools`: a tool that puts a video on a page, and `wholeVideo` on a website.

## Impact

- `scheduler/`: `website.js`, `pages.js`, `logic.js`, `player.js`, `page_slots.js`, `live_page.js`, `in_page.js`, `mcp.js`, `chat.js`, `small_picture.js`, and two new files, for making the video and for the page that chooses it.
- `scheduler/setup.sh` installs `ffmpeg` by name, and copies the two new files.
- `pages/espresso-station/`: the sign, its phone app and `store.js`. A sign already on a box keeps its own copies until they are put on it again.
- README and the guides for agents.
- Builds on `live-pages`, which must be archived before this is.
