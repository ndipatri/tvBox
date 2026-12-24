## ADDED Requirements

### Requirement: A page says what it is about
`GET /api/pages` SHALL give, as `about`, the `<meta name="description">` in the first 16 KB of a page's `index.html`: on one line, without control characters, and cut at 160 characters. A page without one, or with an empty one, SHALL have no `about`.

#### Scenario: a page's description is listed with it
- **GIVEN** the page `menu`, whose `index.html` has `<meta name="description" content="Today's soups &amp; prices.">`
- **WHEN** the pages are listed
- **THEN** its `about` is `Today's soups & prices.`

#### Scenario: a description is found however it is written
- **WHEN** the attributes are in the other order, in capitals, in single quotes, or on several lines
- **THEN** the description is the same
- **AND** one inside an HTML comment, a script or a template, or for another `name`, isn't used

#### Scenario: a long description is cut
- **WHEN** a description has several lines, control characters and over 160 characters
- **THEN** `about` is one line of 160 characters ending in `…`

#### Scenario: the log says when the pages can't be listed
- **GIVEN** the pages' folder can't be read
- **WHEN** the pages are listed
- **THEN** there are none, and the log says why

#### Scenario: a page that says nothing has no description
- **WHEN** a page has no `index.html`, or one with no description or an empty one
- **THEN** it is listed without `about`
