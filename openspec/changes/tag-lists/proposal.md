# Tags in the chat's lists

## Why

The owner asked the chat for all their tags and got a list with no buttons. The list tool knows playlists, photos and videos, and pages, so tags went in as something else. The box also has no way to rename a tag or take it off everything: only one upload at a time, and the playlists by hand.

## What Changes

- A list can be of `tags`. **Play** is on any tag with something that shows the way the TV faces. **Edit** and **Delete** are on the tags people made.
- The box can rename a tag everywhere in one step: on the uploads, in the playlists and in what is picked now.
- The box can take a tag off everything in one step, after **Yes**. The photos and videos stay.
- An agent can read every tag with what has it, which playlists use it, and whether it can be changed.

## Capabilities

### Modified Capabilities

- `tags`: a tag is renamed, or taken off everything, in one step.
- `agent-tools`: `list_tags`, `rename_tag` and `remove_tag`.
- `box-chat`: a list of tags, its buttons, and the question before a tag is deleted.

## Impact

- `scheduler/website.js`, `mcp.js`, `list.js` and `chat.js`, the README and the tvbox-schedule skill. New addresses: `GET /api/tags/all`, `POST /api/tags/rename` and `POST /api/tags/remove`. No new file on the box.
