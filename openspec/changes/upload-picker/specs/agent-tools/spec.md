## MODIFIED Requirements

### Requirement: Files from a form become uploads
The tool `add_uploads` SHALL put photos and videos picked in a form of the chat among the box's uploads, in the order given, each with the tag given, or with none but `upload`: all of them, or none if a name or the tag is wrong. It SHALL say each one's name on the box, whether it is a photo or a video, its shape, and which won't show the way the TV faces or can't be read. A file SHALL be added once. When the card fails partway, it SHALL say which were added, and the rest SHALL still be there to try again.

#### Scenario: files picked in the chat become uploads with a tag
- **GIVEN** a photo and a video picked in a form
- **WHEN** the AI uses `add_uploads` with both and the tag `party`
- **THEN** both are uploads tagged `party`, in that order, with the bytes that were sent, and a playlist for `party` plays them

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

#### Scenario: a file that couldn't be added without a tag can be tried again
- **GIVEN** a card that fails while the second of two files is added with no tag
- **WHEN** the AI is told
- **THEN** it says which was added and which can be tried again, and names no tag

#### Scenario: add_uploads without a tag
- **GIVEN** a photo picked in a form
- **WHEN** the AI uses `add_uploads` with it and no tag, or an empty one
- **THEN** it is on the box with only the tag `upload`, and the answer says `Added 1 upload.`

### Requirement: An agent looks after the uploads
`list_uploads` SHALL give each upload with its tags, its shape and an address to view it, and how to send a new one. `tag_upload` SHALL add one tag to the uploads named, or take one off them, in one save, and SHALL change none if any name isn't an upload. `remove_uploads` SHALL delete the ones named, and SHALL delete none if any name isn't an upload. Both SHALL take a name with or without `photos/` in front.

#### Scenario: an agent learns how to send a photo
- **GIVEN** the upload `photos/00001-beach.jpg`, and an agent that reached the box as `10.0.0.25`
- **WHEN** `list_uploads` is called
- **THEN** the result has that upload with its tags and `http://10.0.0.25/photos/00001-beach.jpg`, and `POST http://10.0.0.25/api/uploads?name=`

#### Scenario: an agent tags an upload
- **WHEN** `tag_upload` is called with `photos/00001-beach.jpg`, adding `family`
- **THEN** it is tagged `family`

#### Scenario: an agent removes the uploads it names
- **GIVEN** the uploads `00001-a.jpg`, `00002-b.jpg` and `00003-c.jpg`
- **WHEN** `remove_uploads` is called with `00001-a.jpg`, `photos/00002-b.jpg` and `00001-a.jpg` again
- **THEN** only `00003-c.jpg` is left

#### Scenario: a wrong name removes no uploads
- **GIVEN** the upload `00001-a.jpg`
- **WHEN** `remove_uploads` is called with `00001-a.jpg` and `00009-z.jpg`
- **THEN** the result is marked an error naming `00009-z.jpg`, and `00001-a.jpg` is still there

#### Scenario: removing no uploads is refused
- **WHEN** `remove_uploads` is called with an empty list
- **THEN** the result is marked an error, and nothing is removed

#### Scenario: an agent tags many uploads at once
- **GIVEN** 100 uploads
- **WHEN** `tag_upload` is called once with all of them, adding `party`
- **THEN** all have it, and `tags.json` is saved once
- **AND** with one name that isn't an upload, none is changed
