# Spec Delta

## MODIFIED Requirements

### Requirement: A page is made with a name
`POST /api/pages` with `{ name }` SHALL make an empty page of that name and answer with its name, its address by name, its address by the box's current IP, and as `filter` the name of the filter that shows it. A name SHALL be 1 to 40 lowercase letters, digits and dashes, starting with a letter or digit. The log SHALL say `Pages: made <name>`.

#### Scenario: making a page gives its addresses
- **GIVEN** a box named `tvbox` at `10.0.0.25`, with no pages
- **WHEN** the website is sent `POST /api/pages` with `{ "name": "cafe" }`
- **THEN** it answers 201 with exactly the name `cafe`, the address `http://tvbox.local:8090/cafe/`, the IP address `http://10.0.0.25:8090/cafe/` and the filter `Cafe`
- **AND** `~/video-scheduler/pages/cafe/` exists and is empty, and the log says `Pages: made cafe`

#### Scenario: a page name already in use is refused
- **GIVEN** the page `cafe` with `index.html`
- **WHEN** the website is sent `POST /api/pages` with `{ "name": "cafe" }`
- **THEN** it answers 409 with `There's already a page called cafe.`
- **AND** cafe's files are unchanged

#### Scenario: a bad page name is refused
- **WHEN** the website is sent `POST /api/pages` with `{ "name": "Cafe Sign!" }`
- **THEN** it answers 400 with `A page name is 1 to 40 lowercase letters, digits and dashes.`
- **AND** nothing is added to `~/video-scheduler/pages/`

## ADDED Requirements

### Requirement: Making a page makes its filter, off
Making a page SHALL add a filter of the box's own that shows it by its address by name, refreshed every 60 minutes, all day from 01-01 to 12-31. It SHALL be first in the list and turned off. With `hideAddressCode` true, the filter SHALL hide the box's QR code while the page shows. The log SHALL say `Pages: made the filter <filter> for <page>, off.` The rest of the list SHALL stay as it was.

#### Scenario: making a page makes its filter, turned off
- **GIVEN** a box named `tvbox` with the filter Late, and Christmas from GitHub
- **WHEN** the page `mochi-cafe` is made
- **THEN** the filters are Mochi Cafe, Late, Christmas, and Mochi Cafe is off
- **AND** it shows `http://tvbox.local:8090/mochi-cafe/`, refreshed every 60 minutes, from 01-01 to 12-31 with no times
- **AND** the log says `Pages: made the filter Mochi Cafe for mochi-cafe, off.`

#### Scenario: a new page's filter turned on plays all day
- **GIVEN** the page `mochi-cafe` just made, and Christmas from GitHub, on every December evening
- **WHEN** Mochi Cafe is turned on
- **THEN** it is what is scheduled at 3 AM on February 29, 2028, and at 8 PM on December 25, 2026
- **AND** before it was turned on, nothing was scheduled at the first and Christmas was at the second

#### Scenario: a page made to hide the box's QR code
- **WHEN** a page is made with `{ "name": "cafe", "hideAddressCode": true }`
- **THEN** its filter hides the box's QR code while the page shows
- **AND** with `"hideAddressCode": "yes"` it answers 400 and makes no page and no filter

### Requirement: A page's filter gets a name that is free
The filter's name SHALL be the page's with a capital on each word and spaces for the dashes, cut to fit 30 characters. When a filter has that name, or it is one the box keeps for itself, it SHALL have ` page` after it, then ` page 2` and up.

#### Scenario: a page's filter takes a name that is free
- **GIVEN** the box's own filter `Cafe`, and Christmas from GitHub
- **WHEN** the pages `cafe`, `christmas`, `black` and one of 40 letters are made
- **THEN** their filters are `Cafe page`, `Christmas page`, `Black page` and one of 30 characters or fewer, and all are usable

### Requirement: A page with a filter gets no second one
When a filter the box can use already shows the page, making it SHALL add none, change none, and answer with that filter's name.

#### Scenario: a page made again keeps the filter it had
- **GIVEN** the page `cafe`, whose filter was renamed `Coffee` and given hours, then removed
- **WHEN** the page `cafe` is made again
- **THEN** the filters are as they were, and the answer's `filter` is `Coffee`

### Requirement: A page is made even when its filter can't be
When `filters.json` is there but can't be read as a list of filters, or the filter can't be saved, the page SHALL still be made. The answer SHALL have no `filter`, the log SHALL say why, and `filters.json` SHALL be left as it is. A filter in the list that the box can't use SHALL NOT stop a new one being added, and SHALL be left as it is.

#### Scenario: a page is made while the filters can't be read
- **GIVEN** a `filters.json` that isn't JSON
- **WHEN** the page `cafe` is made
- **THEN** it answers 201 with no `filter`, `filters.json` is unchanged, and the log has a warning naming `cafe`

#### Scenario: a filter the box can't use doesn't stop a page's filter
- **GIVEN** `filters.json` with a filter that has a bad time, then Late
- **WHEN** the page `cafe` is made
- **THEN** `filters.json` has Cafe, then the two others exactly as they were
