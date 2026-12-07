# website-filters Specification

## Purpose
TBD - created by archiving change website-filters. Update Purpose after archive.

## Requirements

### Requirement: The box shows a website filter's page
While a filter with websites plays, on its schedule or picked under Play, the box SHALL keep a picture of each of its sites, taken with headless Chromium at the TV's size, one picture at a time. It SHALL take each site again every `refreshMinutes`, and at once for a new address or when the TV is turned. A filter of one website and nothing else SHALL hold that site's picture on screen, logging `<filter>: showing <url>` once, and SHALL swap in each new picture with no black between. The address code and See the TV SHALL work as for any picture.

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
When a site's page can't be loaded (Chromium fails, takes over 60 seconds, or saves no picture), the box SHALL keep that site's last picture, or leave the site out (black, for a filter of only that site) when there is none yet, and log `WARNING: Couldn't load <url> for <filter>: <why>` once until a load works again, then `Loaded <url> for <filter> again.` It SHALL keep trying on the refresh.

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

### Requirement: The page edits website filters
The filter editor SHALL show the tag ticks and, under them, a Websites list: each row has an address and "Refresh every N minutes" (1 when empty) and can be removed, with "Add a website" for another row. It SHALL save the ticked tags and the websites with an address, in their order, as `websites`. A filter's row SHALL describe its tags, then each website as `<url>, refreshed every N minutes`.

#### Scenario: the website saves a website filter
- **GIVEN** the website running
- **WHEN** it is asked to save Weather (the websites `https://example.com/weather`, refreshed every 5 minutes, and `https://abcnews.go.com/`, every day 07:00–09:00), and Morning (any of `photos` and the same two websites)
- **THEN** `filters.json` holds Weather with those two websites in order and no tags, and Morning with `photos` and those websites
- **AND** asked to save it with the address `example.com`, it refuses, naming Weather and the address

#### Scenario: the page offers website filters
- **WHEN** someone opens the page
- **THEN** the filter editor has the tag ticks, a Websites list with an address field and "Refresh every N minutes" in each row, and "Add a website"
- **AND** Morning's row reads `Any of photos; shows https://example.com/weather, refreshed every 5 minutes; https://abcnews.go.com/, refreshed every minute`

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

### Requirement: A filter can show websites alongside its tags
A filter SHALL have "any of" tags (optionally with "except" tags), a list of websites `websites: [{ "url": …, "refreshMinutes": … }]`, or both, and at least one of the two: at most 10 websites, no address twice, each address `http://` or `https://` and at most 2000 characters, each `refreshMinutes` a whole number from 1 to 1440 (1 when left out). The box SHALL skip a filter that breaks these, logged once, and the website SHALL refuse to save one.

#### Scenario: a filter with tags and websites is usable
- **GIVEN** `filters.json` holding Morning: any of `photos`, and the websites `https://abcnews.go.com/` (refreshed every 5 minutes) and `https://example.com/weather` (no refresh given), every day from 07:00 to 09:00
- **WHEN** the box reads the filters
- **THEN** Morning is usable, with the tag `photos` and those two websites in that order, refreshed every 5 minutes and every minute
- **AND** it is scheduled at 8 AM on Dec 7, 2026

#### Scenario: a filter with bad websites is skipped
- **GIVEN** filters with: no tags and an empty website list; 11 websites; the same address twice; both `website` and `websites`; the address `ftp://example.com`; an address of 2001 characters; and `refreshMinutes` 0
- **WHEN** the box reads each
- **THEN** each is skipped and logged, naming the filter and what's wrong

### Requirement: The old single website is still read
The old single `website: { … }` SHALL be read as a list of that one site. A filter with both `website` and `websites` SHALL be skipped, like any bad filter.

#### Scenario: a filter with the old single website is read as one site
- **GIVEN** `filters.json` holding CNN with `website: { "url": "https://abcnews.go.com/" }` and no tags
- **WHEN** the box reads the filters
- **THEN** CNN is usable, with no tags and the one website `https://abcnews.go.com/`, refreshed every minute

#### Scenario: a GitHub filter edited to show only websites stays the box's edit
- **GIVEN** `filters.json` holding the GitHub filter Christmas edited on the box to no tags and the website `https://example.com/weather`
- **WHEN** the box reads the filters, and the website saves them again
- **THEN** Christmas shows that website and no tags, not GitHub's version
- **AND** the saved `filters.json` still holds the box's edit

### Requirement: A filter's websites take turns with its items
While a filter with websites plays, each site SHALL be one more item in its round. The items SHALL keep their name order, and the sites SHALL come in their listed order, spaced evenly: with n items and m sites, site k (from 1) comes after item ⌈k·n/m⌉; with no items, the sites alone take turns. Each site SHALL stay up as long as a photo, logging `<filter>: showing <url>` when it comes up.

#### Scenario: a filter's websites take turns with its items
- **GIVEN** Morning: any of `photos` (the photos a to f) and the websites S1 and S2, each with a picture taken, on a portrait TV
- **WHEN** Morning plays
- **THEN** mpv is given a, b, c, S1's picture, d, e, f, S2's picture, round and round, each picture shown as long as a photo
- **AND** `Morning: showing <S1's address>` is logged when S1's picture comes up

#### Scenario: a filter of only websites shows each in turn
- **GIVEN** the filter News with no tags and the websites S1, S2 and S3, each with a picture taken
- **WHEN** News plays
- **THEN** mpv is given S1's, S2's and S3's pictures in turn, round and round

#### Scenario: a refreshed website's next turn shows the new picture
- **GIVEN** Morning playing, with S1's picture queued in mpv
- **WHEN** a new picture of S1 arrives on its refresh
- **THEN** S1's turns after the ones already queued show the new picture
- **AND** the old picture's file is deleted once mpv has moved past it, and not before

### Requirement: A website waits for its picture
A site with no picture yet SHALL be left out of the round until it has one, and a filter with websites SHALL log no "Nothing in …" message while it waits. When the TV is turned, a site's picture at the old shape SHALL stay in the round until its picture at the new shape arrives.

#### Scenario: a website with no picture yet is left out of the round
- **GIVEN** Morning: any of `photos` (the photos a and b) and the website S1, whose first picture is still being taken
- **WHEN** Morning plays
- **THEN** mpv is given a and b only
- **AND** once S1's picture arrives, it comes after b

### Requirement: Play mixes website filters with anything
The website SHALL play a filter with websites together with tags or other filters, like any pick. What plays SHALL have every pick's items and every pick's websites, each address once. The page SHALL pick and unpick filters with websites like any other choice.

#### Scenario: the website plays a filter with websites together with other picks
- **GIVEN** the website filter Weather and the tag `favorites`
- **WHEN** the website is asked to play Weather and `favorites` together
- **THEN** it plays them together, and nothing is refused
- **AND** the page's picking adds Weather to the picks without unpicking `favorites`
