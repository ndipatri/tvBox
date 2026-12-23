# website-filters Specification

## Purpose
Filters can show websites: which addresses a filter may hold, how they take their turn with its videos and photos, and what the TV shows when one can't be opened. The box shows any page it is given; it knows nothing of what a page is for.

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
When a site's page can't be loaded (Chromium fails, takes over 60 seconds, or saves no picture), the box SHALL keep that site's last picture, or leave the site out (black, for a filter of only that site) when there is none yet, and log `WARNING: Couldn't load <url> for <filter>: <why>` once until a load works again, then `Loaded <url> for <filter> again.` It SHALL keep trying on the refresh. A site with no picture yet (at any shape) SHALL be tried again a minute after a failed load ends, whatever its refresh.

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

#### Scenario: a website whose first picture fails is tried again within a minute
- **GIVEN** Weather, refreshed every 60 minutes, whose first load fails
- **WHEN** a minute passes
- **THEN** its page is loaded again, not after 60 minutes
- **AND** once that load works, the picture is on screen
- **AND** after it has a picture, a failed load waits for the 60-minute refresh before the next try

#### Scenario: a website with no picture is tried again a minute after the failed load ended
- **GIVEN** Weather, refreshed every 60 minutes, whose first load takes 50 seconds and fails
- **WHEN** 59 seconds pass after it failed
- **THEN** its page has not been loaded again
- **AND** a second later it is

#### Scenario: a website whose picture fails after the TV is turned keeps its old picture
- **GIVEN** Weather, refreshed every 60 minutes, showing its portrait picture
- **WHEN** the TV is turned to landscape and the landscape load fails
- **THEN** the portrait picture stays in the round
- **AND** the page is not loaded again until its refresh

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
A site with no picture yet SHALL be left out of the round until it has one, and a filter with websites SHALL log no "Nothing in …" message while it waits. When its first picture arrives, what is queued behind the item on screen SHALL be queued again from the round, so the site has its turn in its place, without waiting for what was queued before. When the TV is turned, a site's picture at the old shape SHALL stay in the round until its picture at the new shape arrives.

#### Scenario: a website with no picture yet is left out of the round
- **GIVEN** Morning: any of `photos` (the photos a and b) and the website S1, whose first picture is still being taken
- **WHEN** Morning plays
- **THEN** mpv is given a and b only
- **AND** once S1's picture arrives, it comes right after the first b (a, b, S1), not after a and b again

#### Scenario: a website's first picture isn't kept waiting behind repeats
- **GIVEN** Mochi Cafe: one video (the snowy village) and the website S1, whose first picture is still being taken
- **WHEN** the picture arrives while the village plays for the first time
- **THEN** S1 is shown next, and from then on the village and S1 take turns

### Requirement: Play mixes website filters with anything
The website SHALL play a filter with websites together with tags or other filters, like any pick. What plays SHALL have every pick's items and every pick's websites, each address once. The page SHALL pick and unpick filters with websites like any other choice.

#### Scenario: the website plays a filter with websites together with other picks
- **GIVEN** the website filter Weather and the tag `favorites`
- **WHEN** the website is asked to play Weather and `favorites` together
- **THEN** it plays them together, and nothing is refused
- **AND** the page's picking adds Weather to the picks without unpicking `favorites`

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

### Requirement: The page editor offers the box's own pages
Each website in the filter editor SHALL offer a **Page on this box** list of the box's hosted pages. Picking one SHALL put its address in the website's address box. It SHALL be saved like any other address. The list SHALL be left out when the box has no pages.

#### Scenario: picking a page on the box fills in its address
- **GIVEN** a box named `tvbox` with the page `cafe`
- **WHEN** a website in the filter editor picks `cafe` from Page on this box
- **THEN** its address box holds `http://tvbox.local:8090/cafe/`
- **AND** saving the filter saves that website with that address

#### Scenario: the editor has no page list when the box has no pages
- **GIVEN** no pages on the box
- **WHEN** a website is opened in the filter editor
- **THEN** it has no Page on this box list

### Requirement: The box loads its own pages by its IP
When the box takes a picture of an address on its own name (`<box>.local`), Chromium SHALL be given that address with the name swapped for the box's current IP, or `127.0.0.1` when it has none. A page then loads without the box finding itself by name, and links the page makes from its own address work on any phone.

#### Scenario: the box opens its own page by its IP
- **GIVEN** a box named `tvbox` at `10.0.0.25`
- **WHEN** the box takes a picture of `http://tvbox.local:8090/cafe/`
- **THEN** Chromium is given `http://10.0.0.25:8090/cafe/`

#### Scenario: the box with no IP opens its own page on itself
- **GIVEN** a box named `tvbox` with no IP address
- **WHEN** the box takes a picture of `http://tvbox.local:8090/cafe/`
- **THEN** Chromium is given `http://127.0.0.1:8090/cafe/`

#### Scenario: another site's address is left as it is
- **GIVEN** a box named `tvbox` at `10.0.0.25`
- **WHEN** the box takes a picture of `https://example.com/weather`
- **THEN** Chromium is given `https://example.com/weather`

### Requirement: A change to a page on the box refreshes its picture
When a hosted page's files are saved or removed, or an earlier version is put back, any website showing that page's address (by the box's name, its IP, or `127.0.0.1`, on port 8090) SHALL be due 5 seconds after the last change, and again a minute after a picture of it that failed. Other websites SHALL keep their refresh.

#### Scenario: saving to a page on the box takes its picture again
- **GIVEN** the website filter Cafe showing `http://tvbox.local:8090/cafe/`, refreshed every 60 minutes, its picture taken at 9:00 AM
- **WHEN** someone saves `cafe.json` to the page `cafe` at 9:10:00 AM, and nothing more is saved
- **THEN** a new picture of the page is taken at 9:10:05 AM and replaces the one on screen

#### Scenario: a changed page whose picture fails is tried again a minute later
- **GIVEN** the website filter Cafe showing `http://tvbox.local:8090/cafe/`, refreshed every 60 minutes, its picture taken at 9:00 AM
- **WHEN** someone saves to the page `cafe` at 9:10:00 AM, and the picture taken at 9:10:05 fails
- **THEN** another is taken at 9:11:05 AM

#### Scenario: saving to another page leaves a website's refresh alone
- **GIVEN** the website filter Cafe showing `http://tvbox.local:8090/cafe/`, refreshed every 60 minutes, its picture taken at 9:00 AM
- **WHEN** someone saves `menu.json` to the page `bakery` at 9:10:00 AM
- **THEN** no new picture of Cafe's page is taken before 10:00 AM
