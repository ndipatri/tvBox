## ADDED Requirements

### Requirement: The website gives a small picture of an upload
`GET /api/uploads/picture?name=<upload>` SHALL answer a JPEG of the photo, or of the frame a tenth of the way into the video, upright, at most 512 pixels on a side. It SHALL be made by a program of its own, one at a time, stopped after 10 seconds, and nothing SHALL be kept, even after a restart midway. An upload that isn't there SHALL be a 404, one no picture can be made of a 500, logged, and one too many waiting a 503.

#### Scenario: the website gives a small picture of an upload
- **GIVEN** the upload `00001-beach.jpg`
- **WHEN** its small picture is asked for, then that of `00009-gone.jpg` and of `../filters.json`
- **THEN** the first is a JPEG, and the others are answered 404

#### Scenario: an upload that can't be shown small says so
- **GIVEN** an upload that isn't really a picture
- **WHEN** its small picture is asked for
- **THEN** the answer is 500, saying the box couldn't make one, and the log says why

#### Scenario: small pictures are made one at a time and not kept
- **WHEN** three are asked for at once, and the second can't be made
- **THEN** each starts after the one before has ended, the third still comes, and no file is left behind

#### Scenario: a small picture says why it could not be made
- **WHEN** mpv can't read an upload
- **THEN** the reason mpv gives is the reason logged

#### Scenario: a list of files named as a photo is not opened
- **GIVEN** an upload named `list.jpg` that is really a playlist naming another file on the box
- **WHEN** its small picture is asked for
- **THEN** none is made, and the other file isn't shown

#### Scenario: too many small pictures asked for at once are refused
- **WHEN** one is asked for with 16 waiting, or has waited 30 seconds for its turn
- **THEN** the answer is 503, saying the box is busy, and it isn't made

#### Scenario: an upload removed while its small picture waits is not found
- **WHEN** an upload is removed before its small picture is made
- **THEN** the answer is 404

#### Scenario: a small picture that takes too long is given up
- **WHEN** the program making one doesn't end
- **THEN** it is stopped, and the ask fails saying it took too long
