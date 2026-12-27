## ADDED Requirements

### Requirement: Files from a form become uploads
The tool `add_uploads` SHALL put photos and videos picked in a form of the chat among the box's uploads, in the order given, each with the tag given: all of them, or none if a name or the tag is wrong. It SHALL say each one's name on the box, whether it is a photo or a video, its shape, and which won't show the way the TV faces or can't be read. A file SHALL be added once. When the card fails partway, it SHALL say which were added, and the rest SHALL still be there to try again.

#### Scenario: files picked in the chat become uploads with a tag
- **GIVEN** a photo and a video picked in a form
- **WHEN** the AI uses `add_uploads` with both and the tag `party`
- **THEN** both are uploads tagged `party`, in that order, with the bytes that were sent, and a filter for `party` plays them

#### Scenario: add_uploads adds all or none
- **WHEN** it is given one good name and one that isn't there, or a tag that isn't one
- **THEN** it is refused with the reason, nothing is added, and the good one can still be added

#### Scenario: a file that couldn't be added can be tried again
- **GIVEN** a card that fails while the second of two files is added
- **WHEN** `add_uploads` is used again with the second
- **THEN** it is added

#### Scenario: a file is added once
- **WHEN** the same name is given to `add_uploads` again, or twice in one call
- **THEN** it is refused, and the box has the file once

#### Scenario: add_uploads says what won't show
- **GIVEN** a TV that faces portrait
- **WHEN** a landscape photo, a portrait one, and a file that can't be read are added
- **THEN** the answer says the first won't show while the TV is that way, and that the box can't read the third
