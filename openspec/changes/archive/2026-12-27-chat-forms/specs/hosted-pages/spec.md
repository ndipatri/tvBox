## ADDED Requirements

### Requirement: A page can start from a design
`POST /api/pages` SHALL also take `design`, one of those in `pages/designs.json`. The page SHALL then have the design's files, and its data files with every value empty, before anyone can open it. The filter made for it SHALL take the box's QR code down when the design has a code of its own. Changing the design later SHALL NOT change a page made from it.

#### Scenario: a page starts from a design
- **GIVEN** a box with the design `espresso-station` and no pages
- **WHEN** the website is sent `POST /api/pages` with the name `harbor` and that design
- **THEN** `harbor` has the design's 8 files, a `beans.json` and a `cafe.json` with every part there and empty, and its filter Harbor is off and takes the box's QR code down

#### Scenario: a design the box doesn't have is refused
- **WHEN** a page is made with the design `menu-board`
- **THEN** it answers 400 with `The box has no design called menu-board.`, and no page is made

#### Scenario: a page that can't be filled isn't left half made
- **GIVEN** a card with too little room for the design's files
- **WHEN** a page is made from it
- **THEN** it is refused, and there is no such page and no filter for it

#### Scenario: a sign made from the design looks like a new one
- **GIVEN** `harbor`, just made from `espresso-station`
- **WHEN** the sign reads its two files
- **THEN** it shows the same stand-ins as a sign with neither file, and no error

### Requirement: A picture is put on a page
`POST /api/pages/picture` SHALL save a picture on a page: one sent to the chat, or a photo among the uploads. What it saves SHALL be a JPEG the box made itself, of at most 1600 pixels on its long side and no bigger than it was, with none of the notes in the file it came from, such as where it was taken. It SHALL NOT replace a file.

#### Scenario: an uploaded photo is put on a page
- **GIVEN** the page `harbor`, and the upload `photos/00001-bag.jpg`
- **WHEN** it is put on `harbor` as `photos/decaf-1.jpg`
- **THEN** the page has it there, made afresh at 1600 pixels at most, and the upload is as it was

#### Scenario: a picture never replaces a file
- **GIVEN** `harbor` with `photos/decaf-1.jpg`
- **WHEN** another picture is put there
- **THEN** it answers 409 with `There's already a photos/decaf-1.jpg on harbor. Give the picture a new name.`, and the file is as it was

#### Scenario: only a picture is put on a page
- **WHEN** a video among the uploads, a picture the box doesn't have, a file name that doesn't end in `.jpg`, or one out of the page's folder is given
- **THEN** each is refused with a reason, and nothing is saved

### Requirement: A page can be seen without the TV
`GET /api/pages/look` SHALL give a picture of a page the box hosts, at the TV's size and way up, without changing what the TV shows. It SHALL take only the name of a page, and one such picture at a time, apart from the ones for the TV. When the page doesn't load it SHALL say why, and give no picture.

#### Scenario: a page is pictured without the TV
- **GIVEN** the page `harbor`, a TV set to portrait, and Christmas playing
- **WHEN** a picture of `harbor` is asked for
- **THEN** the box pictures `harbor`'s own address at 1080 by 1920, answers with it, and Christmas goes on playing

#### Scenario: only the box's own pages are pictured
- **WHEN** a picture is asked of `https://example.com/`, or of a page the box doesn't have
- **THEN** it answers 404, and nothing is opened

#### Scenario: a page with nothing on it isn't pictured
- **GIVEN** the page `menu` with no `index.html`
- **WHEN** a picture of it is asked for
- **THEN** it answers 502 with why, and no picture, and nothing is left in the box's folder for them

#### Scenario: a second picture of a page waits its turn
- **GIVEN** a picture of a page being taken
- **WHEN** another is asked for
- **THEN** it answers 503 with `The box is busy with another picture of a page. Try again in a minute.`
