# tags: changes

## MODIFIED Requirements

### Requirement: The box adds its own tags to uploads
The website SHALL add or remove a box tag on an upload, with no PIN, keeping box tags in `tags.json` in the video folder, and SHALL log each change. It SHALL refuse to tag a video from GitHub. A tag name SHALL be 1 to 30 lowercase letters, digits and dashes, not starting or ending with a dash. `upload` SHALL not be added or removed this way. A box tag SHALL be accepted even when it repeats a folder tag.

#### Scenario: the website adds a box tag to an upload
- **GIVEN** `photos/00001-a.jpg`
- **WHEN** the website is asked to tag `photos/00001-a.jpg` with `favorites`
- **THEN** the upload's tags are `upload` and `favorites`
- **AND** the website answers `Tagged 00001-a.jpg favorites.`
- **AND** the log says `Tags: photos/00001-a.jpg + favorites.`

#### Scenario: the website removes a box tag from an upload
- **GIVEN** `photos/00001-a.jpg` with the box tag `favorites`
- **WHEN** the website is asked to remove `favorites` from it
- **THEN** its only tag is `upload`
- **AND** the website answers `Took favorites off 00001-a.jpg.`

#### Scenario: a box tag can repeat a folder tag
- **GIVEN** `photos/00001-a.jpg` and a `halloween` folder
- **WHEN** the website is asked to tag `photos/00001-a.jpg` with `halloween`
- **THEN** the upload's tags are `upload` and `halloween`

#### Scenario: the website refuses a tag name it can't use
- **GIVEN** `photos/00001-a.jpg`
- **WHEN** the website is asked to tag it with `Fav Orites`, then an empty tag, then `-x`, then a 31-letter tag
- **THEN** each is refused with `Not a tag name:` followed by `Use lowercase letters, digits and dashes.`
- **AND** when asked to tag it with `upload`, or to take `upload` off it, it is refused with `upload is given to every upload by the box.`
- **AND** the upload's tags are unchanged

#### Scenario: the website refuses to tag a video from GitHub
- **GIVEN** `halloween/fuzzy.mp4`
- **WHEN** the website is asked to tag it with `favorites`, then to take `halloween` off it
- **THEN** each is refused with `halloween/fuzzy.mp4 comes from GitHub: its tag comes from its folder there.`
- **AND** `tags.json` is unchanged

#### Scenario: the website refuses to tag something that isn't an item
- **GIVEN** `photos/00001-a.jpg`, a `halloween` folder with `poster.jpg`, and the status file
- **WHEN** the website is asked to tag `../status`, then `halloween/poster.jpg`, then `photos/missing.jpg` with `favorites`
- **THEN** each is refused with `No item` and the path
- **AND** `tags.json` is unchanged
