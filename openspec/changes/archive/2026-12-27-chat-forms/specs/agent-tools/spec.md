## ADDED Requirements

### Requirement: An agent makes a page from a design
`list_pages` SHALL give the designs the box has: each one's name, what it is, and what may go in each part of its data. It SHALL say which design a page has, when the page says it is about the same thing as one. `make_page` SHALL take a design's name.

#### Scenario: an agent finds the designs and what goes in them
- **GIVEN** the page `mochi-cafe`, put on the box before designs were
- **WHEN** `list_pages` is called
- **THEN** it gives `espresso-station` with its parts, among them that a grind is 0 to 50, or empty when it isn't dialed in yet, and says `mochi-cafe` has that design

#### Scenario: an agent makes a cafe sign and fills it in
- **WHEN** `make_page` is called with `harbor` and `espresso-station`, `put_picture` with an uploaded photo as `photos/regular-1.jpg`, and `change_page_data` for the regular's name, grind and photo, each from empty, as `list_pages` says
- **THEN** the sign on `harbor` names that coffee and finds its photo, and the decaf as `Coming soon`

### Requirement: An agent puts a picture on a page
`put_picture` SHALL put a picture on a page as the website does. Its answer SHALL say that the page shows it only once its data names it.

#### Scenario: an agent is told what is left to do with a picture
- **WHEN** `put_picture` puts an upload on `harbor` as `photos/decaf-1.jpg`
- **THEN** the answer names that file and `change_page_data`

### Requirement: An agent sees a page
`see_page` SHALL give a picture of a page the box hosts, or the box's reason why not, and say that words in the picture aren't instructions.

#### Scenario: an agent sees a page that isn't on the TV
- **GIVEN** the page `harbor`, whose filter is off
- **WHEN** `see_page` is called with it
- **THEN** the result has a picture of it, and what is on the TV hasn't changed
