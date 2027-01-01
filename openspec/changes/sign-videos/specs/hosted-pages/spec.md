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
