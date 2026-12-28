## ADDED Requirements

### Requirement: Shows playlists for a while
The website SHALL write an override for one or more playlists or single items the box has, or black, lasting until the schedule changes, for a number of minutes, or until switched back (until the schedule changes when no duration is given), and SHALL say in plain words what it did.

#### Scenario: the website shows a playlist until the schedule changes
- **GIVEN** the starting playlists, at 6:00 PM on Oct 20, 2026
- **WHEN** the website is asked to show Halloween grownup until the schedule changes
- **THEN** the override file asks for it, with no end time and not until cleared, and the website answers `Showing Halloween grownup until the schedule next changes.`

#### Scenario: the website shows playlists for a number of minutes
- **GIVEN** the same
- **WHEN** it is asked to show Halloween kid and Thanksgiving for 30 minutes
- **THEN** the override file asks for both, ending at 6:30 PM, and the website answers `Showing Halloween kid + Thanksgiving until 6:30 PM, then back to the schedule.`

#### Scenario: the website turns the screen black
- **GIVEN** it is 6:00 PM on Oct 20, 2026
- **WHEN** the website is asked to show black until the schedule changes
- **THEN** the override file asks for black, and the website answers `Showing black until the schedule next changes.`

### Requirement: Refuses bad choices of what to play
The website SHALL refuse, without writing an override, a playlist or item the box doesn't have, nothing picked at all, a tag, and a number of minutes that is not a whole number above zero.

#### Scenario: the website refuses a playlist it doesn't have
- **WHEN** the website is asked to show the playlist Easter
- **THEN** it is refused with `No playlist called Easter on the box.`, and no override file is written

#### Scenario: the website refuses to show nothing
- **WHEN** the website is asked to show no playlists and no items, or only the tag `halloween`
- **THEN** it is refused with `Pick one or more playlists, photos or videos to play.`, and no override file is written

#### Scenario: the website refuses minutes that aren't a whole number above zero
- **WHEN** the website is asked to show Halloween kid for 0, then -5, then 2.5, then `soon` minutes
- **THEN** each request is refused with `Not a number of minutes`, and no override file is written

### Requirement: Lists the playlists to pick from
The website SHALL list every playlist, in the box's order, as what can be picked.

#### Scenario: the website lists the playlists as choices
- **GIVEN** the playlist Family and the starting GitHub playlists
- **WHEN** the website is asked for its choices
- **THEN** they are Family, Halloween kid, Halloween grownup, Thanksgiving and Christmas

## REMOVED Requirements

### Requirement: Shows tags for a while
**Reason**: Tags are gone.
**Migration**: Shows playlists for a while.

### Requirement: Refuses bad choices of tags
**Reason**: Tags are gone.
**Migration**: Refuses bad choices of what to play.

### Requirement: Lists what can be played
**Reason**: Tags are gone.
**Migration**: Lists the playlists to pick from.
