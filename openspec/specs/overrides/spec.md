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

### Requirement: Override with tags and playlists
An override SHALL play everything with any of the tags it names, plus everything each playlist it names picks, whatever the schedule, or black when it names nothing, and the status SHALL name the tags, each with `#`, then the playlists, joined with ` + `, and how long the override lasts.

#### Scenario: an override plays the chosen tags whatever the schedule
- **GIVEN** the starting playlists, `halloween/fuzzy.mp4`, `thanksgiving/dusk.mp4` and `christmas/tree.mp4`, and an override for the tags `halloween` and `thanksgiving` until cleared
- **WHEN** the box plays at 6 PM on Jan 15, 2026, four items
- **THEN** they are `thanksgiving/dusk.mp4`, `halloween/fuzzy.mp4`, then the same two again
- **AND** the status is `#halloween + #thanksgiving (override until cleared)`

#### Scenario: chosen tags with nothing in them show black and say so once
- **GIVEN** an override for the tag `easter` until cleared, and nothing tagged `easter`
- **WHEN** the box tries to play twice
- **THEN** nothing plays
- **AND** `Nothing tagged easter yet. Showing black until something is.` is logged once, and no error is logged

#### Scenario: an override plays chosen tags and playlists together
- **GIVEN** the starting playlists, `halloween/fuzzy.mp4`, `halloween/grownup/jump.mp4` and `photos/00001-a.jpg` tagged `favorites`, and an override for the tag `favorites` and the playlist Halloween kid until cleared
- **WHEN** the box plays at 6 PM on Jan 15, 2026, three items
- **THEN** they are `photos/00001-a.jpg`, `halloween/fuzzy.mp4`, then `photos/00001-a.jpg` again
- **AND** the status is `#favorites + Halloween kid (override until cleared)`

### Requirement: A picked playlist that's gone ends the override
When the override names a playlist the box no longer has, and the box's playlist files have no mistakes in them, the box SHALL end the override, removing the override file, follow the schedule, and log why once.

#### Scenario: an override naming a playlist that's gone is ended and logged
- **GIVEN** the starting playlists, and an override for the playlist Easter until cleared
- **WHEN** the scheduler decides what to show at 6 PM on Oct 20, 2026
- **THEN** the override file is gone and Halloween kid plays
- **AND** `Ending the override: there is no playlist called Easter any more.` is logged

### Requirement: An override from before tags ends
An override file naming a filter or a playlist, from before tags could be played, SHALL be removed and logged, and the schedule SHALL apply.

#### Scenario: an override from before tags is ended and logged
- **GIVEN** the starting playlists, and an override file in the old form naming the playlist Thanksgiving (`{"filter": "Thanksgiving"}`), then one naming the playlist `halloween/grownup`
- **WHEN** the scheduler decides what to show at 6 PM on Oct 20, 2026, each time
- **THEN** Halloween kid plays and the override file is gone each time
- **AND** `Ending an override from before tags could be played (Thanksgiving).` and `Ending an override from before tags could be played (halloween/grownup).` are logged

### Requirement: Override file checks for tags
An override SHALL name its tags as a list of tag names and its playlists as a list of playlist names, at least one in all, or tags `null` for black. Anything else SHALL be ignored and logged once.

#### Scenario: override file validation for tags
- **GIVEN** override files
- **WHEN** the scheduler reads them
- **THEN** `{"tags":["halloween","halloween-kid"],...}`, `{"tags":[],"filters":["Halloween kid"],...}` and `{"tags":null,...}` are accepted
- **AND** `{"tags":[]}`, `{"tags":["Fav Orites"]}`, `{"tags":"halloween"}`, `{"tags":[7]}` and `{"tags":[],"filters":["Kid (old)"]}` are rejected

### Requirement: Override with single items
An override SHALL also be able to name items, by their path in the video folder. It SHALL play those along with what its tags and playlists pick, and the status SHALL name them last. When it names nothing else and none of them is on the box any more, the box SHALL end it and log why once.

#### Scenario: an override plays one video by itself
- **GIVEN** `christmas/mochi.mp4` and `christmas/snow.mp4`, and an override for the item `christmas/mochi.mp4` until cleared
- **WHEN** the box plays two items
- **THEN** both are `christmas/mochi.mp4`
- **AND** the status is `christmas/mochi.mp4 (override until cleared)`

#### Scenario: an override plays an item along with a tag
- **GIVEN** `christmas/mochi.mp4`, `christmas/snow.mp4` and `halloween/fuzzy.mp4`, and an override for the tag `halloween` and the item `christmas/snow.mp4`
- **WHEN** the box plays three items
- **THEN** they are `halloween/fuzzy.mp4`, `christmas/snow.mp4`, then `halloween/fuzzy.mp4` again

#### Scenario: an override whose only item is gone is ended and logged
- **GIVEN** an override for the item `christmas/gone.mp4`, which isn't on the box
- **WHEN** the scheduler decides what to show
- **THEN** the override file is gone, the schedule applies, and `Ending the override: christmas/gone.mp4 isn't on the box any more.` is logged

#### Scenario: override file validation for items
- **WHEN** override files name items that aren't a list, `mochi.mp4` with no folder, or `christmas/a + b.mp4`
- **THEN** each is ignored, with `bad "items"`
