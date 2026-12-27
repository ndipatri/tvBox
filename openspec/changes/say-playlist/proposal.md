# Say playlist, not filter

## Why

A filter is a named set of things to show and when to show them. "Filter" says only how the box picks them. The owner finds the word wrong, and "playlist" is what people would say anyway.

## What Changes

- **Everything a person or an AI reads says playlist:** the chat, the agent tools, the box's messages and log, the README and the guides.
- **BREAKING for agents:** the tools are renamed. `get_filters`, `save_filter`, `move_filter`, `remove_filter` and `switch_filter` become `get_playlists`, `save_playlist`, `move_playlist`, `remove_playlist` and `switch_playlist`. In what they take and give, `filter`, `filters` and `address_for_a_filter` become `playlist`, `playlists` and `address_for_a_playlist`. An old name is refused with the new one.
- **The chat knows the old word.** "Make a filter for the party" still works.
- **What is stored stays as it is.** No box's playlists are touched, and an older version could be put back.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `filters`: the word people see, and that nothing stored changes.
- `agent-tools`: the new names, and what an old one gets.
- `box-chat`: the old word is understood.

The specs' wording changes everywhere else too, with no change in what they require (see the design).

## Impact

`mcp.js`, `chat.js`, `website.js`, `logic.js`, `player.js` and `sync_videos.sh` (words only, but for `mcp.js`); the README, `playlists/README.md` and six guides for agents; 14 specs and their tests. No packages. Both boxes need setup. An agent on a computer has to connect again to see the new names.

## Assumed product decisions

- **The files keep their names,** `filters.json` and the others, on the boxes and on GitHub, and so do the words inside them. Rejected: renaming them, since every box would have to convert its own, and a mistake there loses playlists. The owner never sees them.
- **The old tool names aren't kept as second names.** An AI given both would have more to read and could mix them up. Rejected: keeping them for a while.
- **The shared ones are "playlists from GitHub"**, as "filters from GitHub" now.
- **The folder `playlists/` on GitHub stays.** It holds the videos and the shared playlists, so the name fits better than before.
