# Spec Delta

## MODIFIED Requirements

### Requirement: Making a page makes its playlist, off
Making a page SHALL add a playlist of the box's own that shows it by its address by name, refreshed every 60 minutes, with `wholeVideo`, all day from 01-01 to 12-31. It SHALL be first in the list and turned off. With `hideAddressCode` true, the playlist SHALL hide the box's QR code while the page shows. The log SHALL say `Pages: made the playlist <playlist> for <page>, off.` The rest of the list SHALL stay as it was.

#### Scenario: making a page makes its playlist, turned off
- **GIVEN** a box named `tvbox` with the playlist Late, and Christmas from GitHub
- **WHEN** the page `mochi-cafe` is made
- **THEN** the playlists are Mochi Cafe, Late, Christmas, and Mochi Cafe is off
- **AND** it shows `http://tvbox.local:8090/mochi-cafe/`, refreshed every 60 minutes, with `wholeVideo`, from 01-01 to 12-31 with no times
- **AND** the log says `Pages: made the playlist Mochi Cafe for mochi-cafe, off.`

#### Scenario: a new page's playlist turned on plays all day
- **GIVEN** the page `mochi-cafe` just made, and Christmas from GitHub, on every December evening
- **WHEN** Mochi Cafe is turned on
- **THEN** it is what is scheduled at 3 AM on February 29, 2028, and at 8 PM on December 25, 2026
- **AND** before it was turned on, nothing was scheduled at the first and Christmas was at the second

#### Scenario: a page made to hide the box's QR code
- **WHEN** a page is made with `{ "name": "cafe", "hideAddressCode": true }`
- **THEN** its playlist hides the box's QR code while the page shows
- **AND** with `"hideAddressCode": "yes"` it answers 400 and makes no page and no playlist

### Requirement: A page can start from a design
`POST /api/pages` SHALL also take `design`, one of those in `pages/designs.json`. The page SHALL then have the design's files, and its data files with every value empty, before anyone can open it. The playlist made for it SHALL take the box's QR code down when the design has a code of its own. Changing the design later SHALL NOT change a page made from it.

#### Scenario: a page starts from a design
- **GIVEN** a box with the design `espresso-station` and no pages
- **WHEN** the website is sent `POST /api/pages` with the name `harbor` and that design
- **THEN** `harbor` has the design's 3 files, a `beans.json` and a `cafe.json` with every part there and empty, and its playlist Harbor is off and takes the box's QR code down

#### Scenario: a design the box doesn't have is refused
- **WHEN** a page is made with the design `menu-board`
- **THEN** it answers 400 with `The box has no design called menu-board.`, and no page is made

#### Scenario: a page that can't be filled isn't left half made
- **GIVEN** a card with too little room for the design's files
- **WHEN** a page is made from it
- **THEN** it is refused, and there is no such page and no playlist for it

#### Scenario: a sign made from the design looks like a new one
- **GIVEN** `harbor`, just made from `espresso-station`
- **WHEN** the sign reads its two files
- **THEN** it shows the same stand-ins as a sign with neither file, and no error
