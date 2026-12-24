# website-filters: changes

## ADDED Requirements

### Requirement: The website saves website filters
The website SHALL save a filter with `websites`, each an address and the minutes between refreshes (1 when left out), in their order, with tags or without, and SHALL refuse an address it can't use, naming the filter and the address.

#### Scenario: the website saves a website filter
- **GIVEN** the website running
- **WHEN** it is asked to save Weather (the websites `https://example.com/weather`, refreshed every 5 minutes, and `https://abcnews.go.com/`, every day 07:00–09:00), and Morning (any of `photos` and the same two websites)
- **THEN** `filters.json` holds Weather with those two websites in order and no tags, and Morning with `photos` and those websites
- **AND** asked to save it with the address `example.com`, it refuses, naming Weather and the address

### Requirement: The website saves whether a website hides the address code
A website in a filter SHALL be saved with `"hideAddressCode": true` when it is sent so, and without the setting when it isn't.

#### Scenario: the website saves a website that hides the address code
- **GIVEN** the filter Cafe with two websites, the setting on the first only
- **WHEN** it is saved
- **THEN** `filters.json` holds the first website with `"hideAddressCode": true` and the second without the setting

## MODIFIED Requirements

### Requirement: The box shows a website filter's page
While a filter with websites plays, on its schedule or picked by hand, the box SHALL keep a picture of each of its sites, taken with headless Chromium at the TV's size, one picture at a time. It SHALL take each site again every `refreshMinutes`, and at once for a new address or when the TV is turned. A filter of one website and nothing else SHALL hold that site's picture on screen, logging `<filter>: showing <url>` once, and SHALL swap in each new picture with no black between. The address code and `GET /api/tv` SHALL work as for any picture.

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

### Requirement: A site that refuses the box gets a note on the TV
Instead of a picture of a refusing site, the box SHALL show a note drawn at the TV's size: the filter, the site, what it answered, and to pick another site. It SHALL log `WARNING: <host> won't let the box show it (<what it answered>); showing a note on the TV instead.` once until a picture of the page goes up again, then `Loaded <url> for <filter> again.`.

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

### Requirement: Play mixes website filters with anything
The website SHALL play a filter with websites together with tags or other filters, like any pick. What plays SHALL have every pick's items and every pick's websites, each address once.

#### Scenario: the website plays a filter with websites together with other picks
- **GIVEN** the website filter Weather and the tag `favorites`
- **WHEN** the website is asked to play Weather and `favorites` together
- **THEN** it plays them together, and nothing is refused

## REMOVED Requirements

### Requirement: The page edits website filters
**Reason**: The settings page is gone.
**Migration**: `save_filter`. What the box saves is under "The website saves website filters".

### Requirement: The page edits whether a website hides the address code
**Reason**: The settings page is gone.
**Migration**: `save_filter`. What the box saves is under "The website saves whether a website hides the address code".

### Requirement: The page editor offers the box's own pages
**Reason**: The settings page is gone.
**Migration**: `list_pages` gives each page's address for a filter.
