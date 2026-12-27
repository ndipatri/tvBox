## ADDED Requirements

### Requirement: People see the word playlist
What decides what plays and when SHALL be called a playlist wherever a person or an agent reads about it: on the box's pages, in the chat, in the tools, in the box's messages and log, in the README and in the guides. What is stored SHALL keep its names and its form, so no box's playlists change.

#### Scenario: nothing people read says filter
- **WHEN** every tool, the chat's rules and pages, the box's pages, its messages and the README are searched for the word filter
- **THEN** it is only in the names of files, and in the chat's rule about the old word

#### Scenario: a box keeps its playlists when the word changes
- **GIVEN** a box with playlists of its own, changes to ones from GitHub, one switched off, and one picked by hand
- **WHEN** the new version starts
- **THEN** the same things play at the same times, and no stored file has changed
