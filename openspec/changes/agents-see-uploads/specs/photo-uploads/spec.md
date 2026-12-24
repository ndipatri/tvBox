## ADDED Requirements

### Requirement: The website gives a small picture of an upload
`GET /api/uploads/picture?name=<upload>` SHALL answer a JPEG of the photo, or of the frame a tenth of the way into the video, upright, at most 512 pixels on a side. It SHALL be made by a program of its own, one at a time, stopped after 20 seconds, and nothing SHALL be kept. An upload that isn't there SHALL be a 404, and one no picture can be made of a 500, logged.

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

#### Scenario: a small picture that takes too long is given up
- **WHEN** the program making one doesn't end
- **THEN** it is stopped, and the ask fails saying it took too long
