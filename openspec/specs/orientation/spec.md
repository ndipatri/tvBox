# orientation Specification

## Purpose
Lets the owner say which way the TV must face for a photo or video to play, when the shape the box measures isn't what they want.

## Requirements

### Requirement: An upload's orientation can be set
The website SHALL set the orientation of one or more uploads to portrait, landscape or automatic, in one save, or change nothing when a name isn't an upload or the orientation is another. Automatic SHALL be what each has until it is set, and SHALL go by the measured shape. The setting SHALL be the same in every playlist and SHALL go when the upload is removed.

#### Scenario: an orientation is set and taken back
- **GIVEN** the landscape upload `photos/00001-wide.jpg` in Family and Party, on a portrait TV
- **WHEN** its orientation is set to portrait
- **THEN** both playlists play it
- **AND** once it is set to automatic, neither does

#### Scenario: a wrong name or orientation sets nothing
- **WHEN** an orientation is set for an upload and one that isn't there, or for a video from GitHub, or to `sideways`
- **THEN** it is refused with why, and no orientation changes

#### Scenario: an orientation goes with its upload
- **GIVEN** an upload set to portrait
- **WHEN** it is removed
- **THEN** `orientation.json` no longer mentions it

#### Scenario: a damaged orientation file is not written over
- **GIVEN** an `orientation.json` that can't be read
- **WHEN** an orientation is set
- **THEN** it is refused, the file is as it was, and every upload plays by its measured shape

### Requirement: A set orientation changes at once what plays
When an orientation is changed for something the playlist on screen holds, the box SHALL play by it at once, without going black while there is something else to play.

#### Scenario: an orientation is changed while its playlist plays
- **GIVEN** a portrait TV playing Family, with a tall photo on screen and a wide one that doesn't play
- **WHEN** the wide one is set to portrait
- **THEN** it is queued in its place, and once set to automatic while on screen, the box moves on to the tall one

### Requirement: Shape tags become orientations
When a box with tags changes over, an upload tagged `portrait` or `landscape` SHALL get that orientation, and one tagged both SHALL stay automatic.

#### Scenario: a photo tagged with a shape plays as it did
- **GIVEN** a wide photo tagged `portrait`, a tall one tagged `landscape`, and one tagged both
- **WHEN** the website starts
- **THEN** the first is set to portrait, the second to landscape and the third to automatic, and with the TV each way the same ones play as before
