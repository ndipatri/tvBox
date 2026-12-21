## ADDED Requirements

### Requirement: A half-loaded page doesn't replace a good picture
When pieces of a page from its own host never arrive, the box SHALL keep a good picture it has at the TV's shape, log `WARNING: Only part of <url> loaded for <filter> (<piece>: <error>); keeping its last picture.` once until the page loads whole, and try again a minute after the try ends. After an hour of such tries, or with no good picture, it SHALL show the half-loaded page.

#### Scenario: the box notices a page that only half loaded
- **GIVEN** a page whose own `beans.json` never arrives
- **WHEN** the box takes its picture
- **THEN** the picture is marked incomplete, with `/sign/beans.json: ERR_EMPTY_RESPONSE`
- **AND** a piece from another host, one cancelled by the page, or one that arrives when asked for again doesn't count

#### Scenario: a half-loaded page doesn't replace a good picture
- **GIVEN** Weather showing a good picture, refreshed every 5 minutes
- **WHEN** its next two loads are half loaded, then one is whole
- **THEN** the good picture stays, the tries are a minute apart, and the warning is logged once
- **AND** the whole page then replaces it, with `Loaded https://example.com/weather for Weather again.`

#### Scenario: a page that only ever half loads is shown after an hour
- **GIVEN** Weather showing a good picture
- **WHEN** every load for an hour is half loaded
- **THEN** the good picture stays for the hour, and then the half-loaded page is shown

#### Scenario: a half-loaded page is shown when there is nothing better
- **GIVEN** Weather with no picture yet, and none kept
- **WHEN** its first load is half loaded
- **THEN** it is shown, and replaced within a minute of the page loading whole

### Requirement: A refusal doesn't replace a good picture at once
When a site that has a good picture at the TV's shape answers with a refusal or an error, the box SHALL keep that picture for an hour from the first such answer, trying again each minute, and log `WARNING: <host> won't let the box show it (<what it answered>); keeping its last picture.` once. Then it SHALL show the note.

#### Scenario: a site's refusal doesn't replace a good picture for an hour
- **GIVEN** Weather showing a good picture
- **WHEN** the site answers `503 Service Unavailable` for over an hour
- **THEN** the good picture stays for the hour, and then the note is shown

### Requirement: The last good picture is kept across restarts
The box SHALL keep a copy of each website's last good picture, at each shape, on its card, at most once an hour for each and 20 in all. When a page can't be loaded whole and the site has no picture yet, the box SHALL show the copy, and try the page again each minute.

#### Scenario: a site's last good picture is kept on the card
- **GIVEN** two good pictures of a site, one after the other
- **WHEN** the box asks for the kept one
- **THEN** it gets a copy of the latest, at the same shape only
- **AND** no more than 20 pictures are kept

#### Scenario: a good picture is kept on the card at most once an hour
- **GIVEN** Weather refreshed every 5 minutes
- **WHEN** it loads well for an hour
- **THEN** its picture is copied to the card at the start and again after an hour

#### Scenario: a box started with no network shows the last picture it kept
- **GIVEN** a box that kept Weather's picture, restarted
- **WHEN** the page can't be loaded, or only half loads
- **THEN** the kept picture is shown, and the page replaces it within a minute of loading whole
- **AND** when the page loads the first time, the kept picture isn't shown
