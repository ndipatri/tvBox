# overrides Specification

## Purpose
Lets the person change what is on screen for a while from the box's website, for previews or to switch the screen off, without the change outliving the schedule.

## Requirements

### Requirement: Override until the schedule changes
An override with no time limit SHALL end when the schedule next changes, after which the schedule SHALL apply again.

#### Scenario: an override "until the schedule changes" ends at the next period
- **GIVEN** the starting playlists, and an override to black with no time limit, set on Oct 20, 2026 at 5 PM
- **WHEN** the scheduler decides what to show at 7:29 PM and at 7:30 PM
- **THEN** at 7:29 PM the status is `black (override until the schedule changes at 7:30 PM)`
- **AND** at 7:30 PM Halloween grownup plays

### Requirement: A picked playlist that's gone ends the override
When the override names a playlist the box no longer has, and the box's playlist files have no mistakes in them, the box SHALL end the override, removing the override file, follow the schedule, and log why once.

#### Scenario: an override naming a playlist that's gone is ended and logged
- **GIVEN** the starting playlists, and an override for the playlist Easter until cleared
- **WHEN** the scheduler decides what to show at 6 PM on Oct 20, 2026
- **THEN** the override file is gone and Halloween kid plays
- **AND** `Ending the override: there is no playlist called Easter any more.` is logged

### Requirement: An override can name single items
An override SHALL also be able to name items, by their path in the video folder. It SHALL play those along with what its playlists pick, and the status SHALL name them last. When it names nothing else and none of them is on the box any more, the box SHALL end it and log why once.

#### Scenario: an override plays one video by itself
- **GIVEN** `christmas/mochi.mp4` and `christmas/snow.mp4`, and an override for the item `christmas/mochi.mp4` until cleared
- **WHEN** the box plays two items
- **THEN** both are `christmas/mochi.mp4`
- **AND** the status is `christmas/mochi.mp4 (override until cleared)`

#### Scenario: an override plays an item along with a playlist
- **GIVEN** `christmas/mochi.mp4`, `christmas/snow.mp4` and `halloween/fuzzy.mp4`, and an override for the playlist Halloween kid and the item `christmas/snow.mp4`
- **WHEN** the box plays three items
- **THEN** they are `halloween/fuzzy.mp4`, `christmas/snow.mp4`, then `halloween/fuzzy.mp4` again

#### Scenario: an override whose only item is gone is ended and logged
- **GIVEN** an override for the item `christmas/gone.mp4`, which isn't on the box
- **WHEN** the scheduler decides what to show
- **THEN** the override file is gone, the schedule applies, and `Ending the override: christmas/gone.mp4 isn't on the box any more.` is logged

#### Scenario: override file validation for items
- **WHEN** override files name items that aren't a list, `mochi.mp4` with no folder, or `christmas/a + b.mp4`
- **THEN** each is ignored, with `bad "items"`

### Requirement: Override with playlists
An override SHALL play everything each playlist it names plays, whatever the schedule, or black when it names nothing, and the status SHALL name the playlists, joined with ` + `, and how long the override lasts.

#### Scenario: an override plays the chosen playlists whatever the schedule
- **GIVEN** the starting playlists, `halloween/fuzzy.mp4`, `thanksgiving/dusk.mp4` and `christmas/tree.mp4`, and an override for Halloween kid and Thanksgiving until cleared
- **WHEN** the box plays at 6 PM on Jan 15, 2026, three items
- **THEN** they are `thanksgiving/dusk.mp4`, `halloween/fuzzy.mp4`, then `thanksgiving/dusk.mp4` again
- **AND** the status is `Halloween kid + Thanksgiving (override until cleared)`

### Requirement: An override that names a tag ends
An override file that names a tag, or a filter or playlist from before tags could be played, SHALL be removed and logged, and the schedule SHALL apply.

#### Scenario: an override that names a tag is ended and logged
- **GIVEN** override files for the tag `halloween`, for that and the playlist Halloween kid, and for the old `{"playlist":"halloween/grownup"}`
- **WHEN** the scheduler decides what to show at 6 PM on Oct 20, 2026, each time
- **THEN** Halloween kid plays by its schedule, the override file is gone, and the log says why

### Requirement: A renamed playlist stays picked
When a playlist picked by hand is renamed, it SHALL go on playing.

#### Scenario: renaming a playlist that is picked keeps it on
- **GIVEN** `babies` picked until cleared
- **WHEN** it is renamed `Kids`
- **THEN** Kids is picked until cleared, and what is on screen goes on

### Requirement: Override file checks
An override SHALL name playlists as a list of playlist names, items as a list of paths, at least one in all, or black, as `black: true` or in the old form, tags `null`. An empty list of tags SHALL be passed over. Anything else SHALL be ignored and logged once.

#### Scenario: override file validation
- **WHEN** the scheduler reads override files
- **THEN** `{"filters":["Halloween kid"],...}`, `{"filters":[],"items":["christmas/tree.mp4"],...}` `{"black":true,...}`, and the old `{"tags":null,"filters":[]}` and `{"tags":[],"filters":["Halloween kid"]}` are accepted
- **AND** `{"filters":[]}`, `{"filters":"Halloween kid"}`, `{"filters":["Kid (old)"]}` and `{"black":true,"filters":["Halloween kid"]}` are rejected
