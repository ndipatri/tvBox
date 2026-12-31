## ADDED Requirements

### Requirement: A website can have its own time on the TV
A website in a playlist MAY have `showSeconds`, a whole number from 10 to 3600: how long each of its turns lasts. Left out, a turn SHALL be as long as a photo's. Anything else SHALL make the playlist unusable: the box SHALL skip it, logged once naming the playlist and what's wrong, and the website SHALL refuse to save it. When playlists that play together have the same address with different times, the longer SHALL count. A website that plays by itself SHALL stay up whatever its time.

#### Scenario: a website stays for its own time
- **GIVEN** Morning: the photo a, the website S1 with `showSeconds` 90, and S2 with none
- **WHEN** Morning plays
- **THEN** a and S2 have 10 seconds each, and S1 has 90

#### Scenario: a website's time is a whole number of seconds in range
- **GIVEN** playlists with `showSeconds` 9, 3601, 12.5 and `"60"`
- **WHEN** the box reads each, and the website is asked to save each
- **THEN** the box skips each, logged naming the playlist and what is taken, and the website refuses each

#### Scenario: the website saves a website's time
- **GIVEN** the playlist Morning with two websites, `showSeconds` 90 on the first only
- **WHEN** it is saved, and read again
- **THEN** the first has `showSeconds` 90 and the second has none

#### Scenario: the longer time counts when playlists play together
- **GIVEN** Morning and News, picked together, both with S1, for 30 and 90 seconds
- **WHEN** they play
- **THEN** S1's turns last 90 seconds

## MODIFIED Requirements

### Requirement: The box shows a website playlist's page
While a playlist with websites plays, on its schedule or picked by hand, the box SHALL load each of its sites out of sight at the TV's size, one at a time, and keep a picture of each. It SHALL load a site again once its last load is `refreshMinutes` old: while it is by itself on the TV, or else once its next turn is among the next 3 things to play. It SHALL do so at once for a new address, or for the page on the TV when the TV is turned. A playlist of one website and nothing else SHALL hold that site on screen, logging `<playlist>: showing <url>` once, and SHALL swap in each new load with no black between.

#### Scenario: the box takes a picture of a page at the TV's size
- **WHEN** the box loads `https://example.com/weather` for a portrait TV, then for a landscape one
- **THEN** its picture is of the page 1080 × 1920 and then 1920 × 1080, without scroll bars, in a new file each time in `/run/tvbox/web/`, and with no address code or strip on it
- **AND** a load that takes over 60 seconds is stopped and counts as a failure

#### Scenario: a website playlist shows its page
- **GIVEN** the website playlist Weather (`https://example.com/weather`) and a portrait TV
- **WHEN** Weather starts playing
- **THEN** mpv is given the page's picture, held on screen, with the page itself in front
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

#### Scenario: a page in a long round is loaded in time for its turn
- **GIVEN** a playlist of 30 photos and one website, refreshed every minute
- **WHEN** it goes round
- **THEN** the page is loaded once each round, with 3 photos or fewer before its turn

### Requirement: The box checks whether a site lets it in
Before each load of a page, the box SHALL ask for it as itself (with the user agent the browser that loads it sends), reading at most the start of the answer. A site SHALL count as refusing the box when it answers with a status of 400 or above, or with a page under 512 bytes that has no HTML in it. A check that can't reach the site SHALL leave the load to the browser.

#### Scenario: the box checks whether a site lets it in
- **GIVEN** a web server answering `/forbidden` with 403, `/blocked` with 200 and just `Unknown Error`, `/moved` with a redirect to `/page`, and `/page` with an HTML page
- **WHEN** the box checks each
- **THEN** `/forbidden` is refused (`it answered 403 Forbidden`), `/blocked` is refused (`it answered only "Unknown Error"`), and `/moved` and `/page` are let in
- **AND** every request has the same user agent as the browser that loads pages, and a server that can't be reached is not counted as refusing

### Requirement: A playlist's websites take turns with its items
While a playlist with websites plays, each site SHALL be one more item in its round. The items SHALL keep their name order, and the sites SHALL come in their listed order, spaced evenly: with n items and m sites, site k (from 1) comes after item ⌈k·n/m⌉; with no items, the sites alone take turns. Each site SHALL stay up as long as a photo, or for its own time when it has one, logging `<playlist>: showing <url>` when it comes up.

#### Scenario: a playlist's websites take turns with its items
- **GIVEN** Morning: with all uploads (the photos a to f) and the websites S1 and S2, each with a picture taken, on a portrait TV
- **WHEN** Morning plays
- **THEN** mpv is given a, b, c, S1's picture, d, e, f, S2's picture, round and round, each picture shown as long as a photo
- **AND** `Morning: showing <S1's address>` is logged when S1's picture comes up

#### Scenario: a playlist of only websites shows each in turn
- **GIVEN** the playlist News with only the websites S1, S2 and S3, each with a picture taken
- **WHEN** News plays
- **THEN** mpv is given S1's, S2's and S3's pictures in turn, round and round

#### Scenario: a refreshed website's next turn shows the new picture
- **GIVEN** Morning playing, with S1's picture queued in mpv
- **WHEN** a new picture of S1 arrives on its refresh
- **THEN** S1's turns after the ones already queued show the new picture
- **AND** the old picture's file is deleted once mpv has moved past it, and not before

### Requirement: A playlist can show websites beside its photos and videos
A playlist SHALL be able to have a list of websites `websites: [{ "url": …, "refreshMinutes": …, "showSeconds": …, "hideAddressCode": … }]`, with photos and videos or without: at most 10 websites, no address twice, each address `http://` or `https://` and at most 2000 characters, each `refreshMinutes` a whole number from 1 to 1440 (1 when left out); the last two are optional. The box SHALL skip a playlist that breaks these, logged once, and the website SHALL refuse to save one.

#### Scenario: a playlist with a folder and websites is usable
- **GIVEN** `filters.json` holding Morning: all uploads, and the websites `https://abcnews.go.com/` (refreshed every 5 minutes) and `https://example.com/weather` (no refresh given), every day from 07:00 to 09:00
- **WHEN** the box reads the playlists
- **THEN** Morning is usable, with all uploads and those two websites in that order, refreshed every 5 minutes and every minute
- **AND** it is scheduled at 8 AM on Dec 7, 2026

#### Scenario: a playlist with bad websites is skipped
- **GIVEN** playlists with: 11 websites; the same address twice; both `website` and `websites`; the address `ftp://example.com`; an address of 2001 characters; and `refreshMinutes` 0
- **WHEN** the box reads each
- **THEN** each is skipped and logged, naming the playlist and what's wrong
