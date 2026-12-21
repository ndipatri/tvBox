## ADDED Requirements

### Requirement: A website can hide the box's address code
A website in a filter MAY have `"hideAddressCode": true`, meaning the box's address code is taken down while that page is on screen. Anything but `true` or leaving it out SHALL make the filter unusable: the box SHALL skip it, logged once naming the filter and what's wrong, and the website SHALL refuse to save it.

#### Scenario: a website that hides the address code is kept
- **GIVEN** `filters.json` holding Cafe: the websites `https://example.com/sign` (refreshed every 5 minutes, `"hideAddressCode": true`) and `https://example.com/news` (no setting)
- **WHEN** the box reads the filters
- **THEN** Cafe is usable, with the sign hiding the address code and the news not

#### Scenario: a website's hide setting is true or left out
- **GIVEN** Cafe with the website `https://example.com/sign` and `"hideAddressCode": "yes"`
- **WHEN** the box reads it, and when the website is asked to save it
- **THEN** the box skips it, logged naming Cafe and that the setting is true or left out
- **AND** the website refuses to save it, naming Cafe

### Requirement: The page edits whether a website hides the address code
The filter editor SHALL have a tick on each website row, "Hide the box's QR code while this page shows", unticked by default, saved as `"hideAddressCode": true` when ticked and left out when not. A filter's row SHALL describe such a website as `<url>, refreshed every N minutes, without the box's QR code`.

#### Scenario: the page saves a website that hides the address code
- **GIVEN** the filter editor with Cafe's two website rows, the tick on the first only
- **WHEN** it is saved
- **THEN** `filters.json` holds the first website with `"hideAddressCode": true` and the second without the setting
- **AND** the page offers the tick, unticked, on each new website row, and Cafe's row reads `Shows https://example.com/sign, refreshed every 5 minutes, without the box's QR code; https://example.com/news, refreshed every minute`
