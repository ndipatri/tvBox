# website-filters Specification

## Purpose
TBD - created by archiving change website-filters. Update Purpose after archive.

## Requirements

### Requirement: A filter can show a website instead of tags
A filter SHALL have either "any of" tags (and optionally "except" tags) or a website, `{ "url": …, "refreshMinutes": … }`, never both. Like any filter, it may have days and times or none (then it plays only when picked under Play). The address SHALL start with `http://` or `https://` and be at most 2000 characters; `refreshMinutes` SHALL be a whole number from 1 to 1440, and 1 when left out. The box SHALL skip a filter that breaks these, logged once like any bad filter, and the website SHALL refuse to save one.

#### Scenario: a website filter is usable
- **GIVEN** `filters.json` holding Weather: the website `https://example.com/weather`, refreshed every 5 minutes, every day from 07:00 to 09:00
- **WHEN** the box reads the filters
- **THEN** Weather is usable, showing that address, refreshed every 5 minutes
- **AND** it is scheduled at 8 AM on Dec 7, 2026

#### Scenario: a filter with both tags and a website is skipped
- **GIVEN** `filters.json` holding Both (any of `christmas`, and the website `https://example.com`), then Party
- **WHEN** the box reads the filters
- **THEN** the filters are just Party
- **AND** `ERROR: Ignoring filter 1 (Both): a filter shows tags or a website, not both.` is logged once

#### Scenario: a website filter with a bad address or refresh is skipped
- **GIVEN** website filters with the address `ftp://example.com`, the address `example.com`, an address of 2001 characters, `refreshMinutes` 0, and `refreshMinutes` 1.5
- **WHEN** the box reads each
- **THEN** each is skipped and logged, naming the filter and what's wrong
- **AND** one with no `refreshMinutes` is usable, refreshed every minute

### Requirement: The box shows a website filter's page
While a website filter plays, on its schedule or picked under Play, the box SHALL load its page with headless Chromium at the TV's size, hold a picture of it on screen, and log `<filter>: showing <url>`. It SHALL load the page again every `refreshMinutes`, and at once at the new size when the TV is turned. The address code and See the TV SHALL work as for any picture.

#### Scenario: the box takes a picture of a page at the TV's size
- **WHEN** the box asks for a picture of `https://example.com/weather` for a portrait TV, then for a landscape one
- **THEN** Chromium is run headless with a fresh profile, scrollbars hidden, the window 1080 × 1920 and then 1920 × 1080, saving a picture to a new file each time in `/run/tvbox/web/`
- **AND** a run that takes over 60 seconds is stopped and counts as a failure

#### Scenario: a website filter shows its page
- **GIVEN** the website filter Weather (`https://example.com/weather`) and a portrait TV
- **WHEN** Weather starts playing
- **THEN** mpv is given the page's picture, held on screen
- **AND** the log says `Weather: showing https://example.com/weather`

#### Scenario: the page is loaded again on its refresh
- **GIVEN** Weather showing, refreshed every 5 minutes
- **WHEN** 5 minutes pass
- **THEN** a new picture is taken and replaces the one on screen, and the old picture's file is deleted
- **AND** no new picture is taken before then

#### Scenario: turning the TV loads the page at its new shape
- **GIVEN** Weather showing on a portrait TV
- **WHEN** the TV is turned to landscape
- **THEN** a picture is taken at 1920 × 1080 at once and replaces the one on screen

### Requirement: A page that can't be loaded
When a page can't be loaded (Chromium fails, takes over 60 seconds, or saves no picture), the box SHALL keep the picture on screen, or the screen black if there is none yet, and log `WARNING: Couldn't load <url> for <filter>: <why>` once until a load works again, then `Loaded <url> for <filter> again.` It SHALL keep trying on the refresh.

#### Scenario: a page that stops loading keeps its last picture
- **GIVEN** Weather showing, refreshed every minute
- **WHEN** the next two loads fail, then one works
- **THEN** the first picture stays on screen through the failures
- **AND** the warning is logged once, then `Loaded https://example.com/weather for Weather again.`, and the new picture replaces the old

#### Scenario: a page that never loads leaves the screen black
- **GIVEN** the website filter Weather, whose page can't be loaded
- **WHEN** Weather starts playing
- **THEN** mpv shows nothing (black)
- **AND** the warning is logged once

### Requirement: A website filter plays on its own under Play
The website SHALL refuse to play a website filter together with tags or other filters (`A website filter plays on its own.`, nothing changed), and the page SHALL unpick the other choices when a website filter is picked, and unpick a picked website filter when another choice is picked.

#### Scenario: the website plays a website filter only on its own
- **GIVEN** the website filter Weather and the tag `favorites`
- **WHEN** the website is asked to play Weather and `favorites` together, then Weather and Christmas
- **THEN** each is refused with `A website filter plays on its own.` and nothing is changed
- **AND** asked to play Weather alone, it plays Weather

### Requirement: The page edits website filters
The filter editor SHALL offer "Shows" with two choices, tags or a website. For a website, it SHALL offer the address and "Refresh every N minutes" (1 when empty) in place of the tag ticks, and save the filter with `website` and no tags. A website filter's row SHALL describe it as `Shows <url>, refreshed every N minutes`.

#### Scenario: the website saves a website filter
- **GIVEN** the website running
- **WHEN** it is asked to save Weather (the website `https://example.com/weather`, refreshed every 5 minutes, every day 07:00–09:00)
- **THEN** `filters.json` holds Weather with that website and no tags
- **AND** asked to save it with the address `example.com`, it refuses, naming Weather and the address

#### Scenario: the page offers website filters
- **WHEN** someone opens the page
- **THEN** the filter editor has "Shows" with tags and a website, an address field and "Refresh every N minutes"
- **AND** a website filter's row reads `Shows https://example.com/weather, refreshed every 5 minutes`

### Requirement: Setup installs Chromium
Setup SHALL install Chromium for website filters, with mpv and the other packages.

#### Scenario: setup installs Chromium
- **WHEN** setup runs on a fresh box
- **THEN** `chromium` is installed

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
