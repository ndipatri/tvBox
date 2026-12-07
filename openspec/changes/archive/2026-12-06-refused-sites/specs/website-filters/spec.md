## ADDED Requirements

### Requirement: The box checks whether a site lets it in
Before each picture of a page, the box SHALL ask for it as itself (the headless Chrome user agent Chromium sends), reading at most the start of the answer. A site SHALL count as refusing the box when it answers with a status of 400 or above, or with a page under 512 bytes that has no HTML in it. A check that can't reach the site SHALL leave the picture to Chromium, as before.

#### Scenario: the box checks whether a site lets it in
- **GIVEN** a web server answering `/forbidden` with 403, `/blocked` with 200 and just `Unknown Error`, `/moved` with a redirect to `/page`, and `/page` with an HTML page
- **WHEN** the box checks each
- **THEN** `/forbidden` is refused (`it answered 403 Forbidden`), `/blocked` is refused (`it answered only "Unknown Error"`), and `/moved` and `/page` are let in
- **AND** every request says it is HeadlessChrome, and a server that can't be reached is not counted as refusing

### Requirement: A site that refuses the box gets a note on the TV
Instead of a picture of a refusing site, the box SHALL show a note drawn at the TV's size: the filter, the site, what it answered, and to pick another site under Filters. It SHALL log `WARNING: <host> won't let the box show it (<what it answered>); showing a note on the TV instead.` once until a picture of the page goes up again, then `Loaded <url> for <filter> again.`.

#### Scenario: a site that refuses the box gets a note on the TV
- **GIVEN** the website filter CNN, for `http://cnn.com`, whose site answers only `Unknown Error`
- **WHEN** CNN starts playing on a portrait TV
- **THEN** mpv holds a picture of the note, taken at 1080 × 1920, naming CNN, `cnn.com` and `Unknown Error`, and not a picture of the site
- **AND** `WARNING: cnn.com won't let the box show it (it answered only "Unknown Error"); showing a note on the TV instead.` is logged once over several refreshes

#### Scenario: a site that lets the box in again is shown
- **GIVEN** CNN showing its note
- **WHEN** on a refresh the site lets the box in
- **THEN** the picture of the page replaces the note
- **AND** `Loaded http://cnn.com for CNN again.` is logged
