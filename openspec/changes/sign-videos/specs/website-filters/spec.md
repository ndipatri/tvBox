# Spec Delta

## MODIFIED Requirements

### Requirement: A website can have its own time on the TV
A website in a playlist MAY have `showSeconds`, a whole number from 10 to 3600: how long each of its turns lasts, or at least lasts when it has `wholeVideo` too. Left out, a turn SHALL be as long as a photo's. Anything else SHALL make the playlist unusable: the box SHALL skip it, logged once naming the playlist and what's wrong, and the website SHALL refuse to save it. When playlists that play together have the same address with different times, the longer SHALL count. A website that plays by itself SHALL stay up whatever its time.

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

### Requirement: A playlist can show websites beside its photos and videos
A playlist SHALL be able to have a list of websites `websites: [{ "url": …, "refreshMinutes": …, "showSeconds": …, "hideAddressCode": …, "wholeVideo": … }]`, with photos and videos or without: at most 10 websites, no address twice, each address `http://` or `https://` and at most 2000 characters, each `refreshMinutes` a whole number from 1 to 1440 (1 when left out); the last three are optional. The box SHALL skip a playlist that breaks these, logged once, and the website SHALL refuse to save one.

#### Scenario: a playlist with a folder and websites is usable
- **GIVEN** `filters.json` holding Morning: all uploads, and the websites `https://abcnews.go.com/` (refreshed every 5 minutes) and `https://example.com/weather` (no refresh given), every day from 07:00 to 09:00
- **WHEN** the box reads the playlists
- **THEN** Morning is usable, with all uploads and those two websites in that order, refreshed every 5 minutes and every minute
- **AND** it is scheduled at 8 AM on Dec 7, 2026

#### Scenario: a playlist with bad websites is skipped
- **GIVEN** playlists with: 11 websites; the same address twice; both `website` and `websites`; the address `ftp://example.com`; an address of 2001 characters; and `refreshMinutes` 0
- **WHEN** the box reads each
- **THEN** each is skipped and logged, naming the playlist and what's wrong
