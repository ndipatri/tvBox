## MODIFIED Requirements

### Requirement: The old single website is still read
The old single `website: { … }` SHALL be read as a list of that one site. A playlist with both `website` and `websites` SHALL be skipped, like any bad playlist.

#### Scenario: a playlist with the old single website is read as one site
- **GIVEN** `filters.json` holding CNN with `website: { "url": "https://abcnews.go.com/" }` and nothing else
- **WHEN** the box reads the playlists
- **THEN** CNN is usable, with only the website `https://abcnews.go.com/`, refreshed every minute

#### Scenario: a GitHub playlist edited to show only websites stays the box's edit
- **GIVEN** `filters.json` holding the GitHub playlist Christmas edited on the box to only the website `https://example.com/weather`
- **WHEN** the box reads the playlists, and the website saves them again
- **THEN** Christmas shows only that website, not GitHub's version
- **AND** the saved `filters.json` still holds the box's edit

### Requirement: A playlist's websites take turns with its items
While a playlist with websites plays, each site SHALL be one more item in its round. The items SHALL keep their name order, and the sites SHALL come in their listed order, spaced evenly: with n items and m sites, site k (from 1) comes after item ⌈k·n/m⌉; with no items, the sites alone take turns. Each site SHALL stay up as long as a photo, logging `<playlist>: showing <url>` when it comes up.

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

### Requirement: Play mixes website playlists with anything
The website SHALL play a playlist with websites together with other playlists or single items, like any pick. What plays SHALL have every pick's items and every pick's websites, each address once.

#### Scenario: the website plays a playlist with websites together with other picks
- **GIVEN** the website playlist Weather and the item `photos/00001-a.jpg`
- **WHEN** the website is asked to play both
- **THEN** it plays them together, and nothing is refused

### Requirement: The website saves website playlists
The website SHALL save a playlist with `websites`, each an address and the minutes between refreshes (1 when left out), in their order, with photos and videos or without, and SHALL refuse an address it can't use, naming the playlist and the address.

#### Scenario: the website saves a website playlist
- **GIVEN** the website running
- **WHEN** it is asked to save Weather (the websites `https://example.com/weather`, refreshed every 5 minutes, and `https://abcnews.go.com/`, every day 07:00–09:00), and Morning (all uploads and the same two websites)
- **THEN** `filters.json` holds Weather with those two websites in order and nothing else, and Morning with all uploads and those websites
- **AND** asked to save it with the address `example.com`, it refuses, naming Weather and the address

## ADDED Requirements

### Requirement: A playlist can show websites beside its photos and videos
A playlist SHALL be able to have a list of websites `websites: [{ "url": …, "refreshMinutes": … }]`, with photos and videos or without: at most 10 websites, no address twice, each address `http://` or `https://` and at most 2000 characters, each `refreshMinutes` a whole number from 1 to 1440 (1 when left out). The box SHALL skip a playlist that breaks these, logged once, and the website SHALL refuse to save one.

#### Scenario: a playlist with a folder and websites is usable
- **GIVEN** `filters.json` holding Morning: all uploads, and the websites `https://abcnews.go.com/` (refreshed every 5 minutes) and `https://example.com/weather` (no refresh given), every day from 07:00 to 09:00
- **WHEN** the box reads the playlists
- **THEN** Morning is usable, with all uploads and those two websites in that order, refreshed every 5 minutes and every minute
- **AND** it is scheduled at 8 AM on Dec 7, 2026

#### Scenario: a playlist with bad websites is skipped
- **GIVEN** playlists with: 11 websites; the same address twice; both `website` and `websites`; the address `ftp://example.com`; an address of 2001 characters; and `refreshMinutes` 0
- **WHEN** the box reads each
- **THEN** each is skipped and logged, naming the playlist and what's wrong

## REMOVED Requirements

### Requirement: A playlist can show websites alongside its tags
**Reason**: Tags are gone.
**Migration**: A playlist can show websites beside its photos and videos.
