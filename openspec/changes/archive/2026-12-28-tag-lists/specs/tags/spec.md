## ADDED Requirements

### Requirement: Says every tag and what has it

`GET /api/tags/all` SHALL give, in name order, every tag that a photo or video has or a playlist names, with the names of the photos and videos that have it, the playlists that play it, those that leave it out, whether anything with it shows the way the TV faces, and whether it can be changed. A tag SHALL NOT be changeable when it is `upload`, `portrait` or `landscape`, the tag of a folder from GitHub, or named by a playlist as GitHub has it.

#### Scenario: every tag is given with what has it
- **GIVEN** two uploads tagged `babies`, one of them wide on a portrait TV, a playlist Party that plays `babies` but not `dull`, and Christmas from GitHub
- **WHEN** the tags are read
- **THEN** `babies` has both uploads and Party, shows, and can be changed; `dull` has nothing and is left out by Party; and `christmas` and `upload` can't be changed

### Requirement: A tag is renamed everywhere at once

`POST /api/tags/rename { tag, to }` SHALL give every upload and playlist that has `tag` the name `to` in its place, and a pick of it that is on now too. It SHALL refuse, and change nothing, when the box has no such tag, it can't be changed, `to` isn't a tag name, is one the box keeps for itself (`upload`, `portrait`, `landscape`, `square`), or is a tag already, or GitHub's. When a file can't be read or saved, nothing SHALL be changed.

#### Scenario: renaming a tag changes the uploads and the playlists
- **GIVEN** two uploads tagged `babies`, a playlist that plays it and one, turned off, that leaves it out
- **WHEN** it is renamed `twins`
- **THEN** both uploads and both playlists have `twins` where `babies` was, nothing has `babies`, and the second is still off

#### Scenario: a tag that can't be renamed is refused
- **WHEN** `upload`, `portrait`, `christmas` from GitHub, or a tag the box doesn't have is renamed, or `babies` is renamed `Two Words`, `christmas` or `portrait`
- **THEN** each is refused in words, and nothing is saved

#### Scenario: a change of tags on a file that can't be read or saved changes nothing
- **GIVEN** a `filters.json` or `tags.json` that isn't JSON, or a card that is full once the first file is saved
- **WHEN** `babies` is renamed
- **THEN** it is refused, the files are as they were, and it can be tried again

#### Scenario: a tag that is on now is renamed on the TV too
- **GIVEN** `babies` picked to play
- **WHEN** it is renamed `twins`
- **THEN** the pick is of `twins`, with the same end

### Requirement: A tag is taken off everything at once

`POST /api/tags/remove { tag }` SHALL take the tag off every upload and out of every playlist, and leave the uploads on the box. A playlist left with only web pages SHALL lose its `except` tags too, as it can't have them alone. It SHALL refuse as a rename does, and also, naming them, when playlists would be left with no tag to play and no web page.

#### Scenario: deleting a tag leaves the photos
- **GIVEN** two uploads tagged `babies`, and Party, which plays `babies` and `cake`
- **WHEN** `babies` is deleted
- **THEN** both uploads are still there without it, and Party plays `cake`
- **AND** Sign, which played `babies` but not `cake` beside a web page, plays the page

#### Scenario: deleting a tag that is all a playlist plays is refused
- **GIVEN** Family, which plays only `babies`
- **WHEN** `babies` is deleted
- **THEN** it is refused, saying that Family plays nothing else, and nothing is saved

#### Scenario: deleting a tag that is on now ends the pick
- **GIVEN** only `babies` picked to play
- **WHEN** it is deleted
- **THEN** the pick ends and the schedule is back; a pick of `babies` and `cake` becomes one of `cake`
