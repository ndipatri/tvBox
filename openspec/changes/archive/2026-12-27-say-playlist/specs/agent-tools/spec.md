## ADDED Requirements

### Requirement: The tools say playlist
The tools for what plays and when SHALL be `get_playlists`, `save_playlist`, `move_playlist`, `remove_playlist` and `switch_playlist`, and what tools take and give SHALL say playlist. A call with an old name SHALL be refused with the new name, and SHALL change nothing.

#### Scenario: a playlist is read and saved under the new names
- **GIVEN** a playlist on the box
- **WHEN** an agent reads it with `get_playlists`, changes its hours, and gives it to `save_playlist`
- **THEN** the box plays it at the new hours, and nothing else about it has changed

#### Scenario: an old tool name says the new one
- **WHEN** an agent calls `save_filter`, or gives `play` a list called `filters`
- **THEN** it is told `save_filter is called save_playlist now. List the tools again.` or `filters is called playlists now.`, and nothing on the box has changed
