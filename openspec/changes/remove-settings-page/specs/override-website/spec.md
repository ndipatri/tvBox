# override-website: changes

## ADDED Requirements

### Requirement: Gives the last lines of the log
The website SHALL give the last 20 lines of the box's log, oldest first, and no lines when there is no log yet.

#### Scenario: the website shows the last lines of the log
- **GIVEN** the log has 30 lines, `line 1` to `line 30`
- **WHEN** the website is asked for the recent activity
- **THEN** it answers with `line 11` to `line 30`, in that order

#### Scenario: the website shows no log lines when there is no log yet
- **GIVEN** no log file
- **WHEN** the website is asked for the recent activity
- **THEN** it answers with no lines

### Requirement: Lists what can be played
The website SHALL list, as what can be picked, every tag in use that no GitHub filter names (in its any of or except), in name order, and every filter, custom then GitHub.

#### Scenario: the website lists the tags as choices
- **GIVEN** the starting GitHub filters, `halloween/fuzzy.mp4`, `halloween/grownup/jump.mp4`, `thanksgiving/dusk.mp4`, `christmas/tree.mp4`, and `photos/00001-a.jpg` tagged `favorites`
- **WHEN** the website is asked for its choices
- **THEN** the tags are `christmas`, `favorites` and `upload`, leaving out the tags the GitHub filters name
- **AND** the filters are Halloween kid, Halloween grownup and Thanksgiving

### Requirement: Is told which way the TV faces
The website SHALL let anyone on the home network say, without the PIN, whether the TV is now portrait or landscape. It SHALL save the choice on the box, log it, and give the one saved (portrait when nothing is).

#### Scenario: the website saves which way the TV faces
- **GIVEN** nothing saved about the TV
- **WHEN** someone posts `{"orientation": "landscape"}` to `/api/screen`
- **THEN** the box saves landscape and logs `Screen: landscape.`
- **AND** the answer says the picture is turned for a landscape TV
- **AND** `GET /api/screen` answers landscape (portrait before)

#### Scenario: the website refuses an unknown orientation
- **WHEN** someone posts `{"orientation": "sideways"}` to `/api/screen`
- **THEN** the answer is 400 and nothing is saved

### Requirement: Switches the TV's address code
The website SHALL let anyone on the box's network switch the address code on the TV on or off, and switch whether it stays up when the screen is dark, with no PIN, each saved on the box without changing the other (the code on, and off on a dark screen, when never set), and SHALL give the box's address with them.

#### Scenario: the address code is on until switched off
- **GIVEN** a box where the address code was never switched
- **WHEN** `GET /api/address-code` is asked for
- **THEN** it answers `{ show: true, onDark: false, url: "http://10.0.0.25/" }`

#### Scenario: the address code is switched off and on with no PIN
- **WHEN** `POST /api/address-code { show: false }` is sent with no PIN
- **THEN** the box saves it, and `GET /api/address-code` answers `show: false`
- **AND** `{ show: true }` turns it back on, and anything but true or false is refused

#### Scenario: the address code is kept up on a dark screen when switched so
- **WHEN** `POST /api/address-code { onDark: true }` is sent with no PIN
- **THEN** the box saves it, keeping the code's own switch, and `GET /api/address-code` answers `onDark: true`
- **AND** the log says `Address code on a dark screen: on.`, `{ onDark: false }` turns it off again, and anything but true or false is refused

### Requirement: Turns an upside-down picture over
The website SHALL let anyone on the home network say, without the PIN, that the picture comes out upside down (or no longer does) for a way the TV faces. It SHALL save that on the box, apart from which way the TV faces and for portrait and landscape separately, log it, and answer `GET /api/flip` with both.

#### Scenario: the website saves a flip for the way the TV faces
- **GIVEN** nothing saved about flipping
- **WHEN** someone posts `{"orientation": "portrait", "flipped": true}` to `/api/flip`
- **THEN** the box saves portrait as turned over and logs `Picture: turned over for a portrait TV.`
- **AND** the answer says `The picture is turned over for a portrait TV.`
- **AND** `GET /api/flip` answers portrait true and landscape false (both false before)
- **AND** flipping landscape keeps portrait, and posting `"flipped": false` for portrait says `The picture is the usual way up for a portrait TV.` and logs `Picture: the usual way up for a portrait TV.`
- **AND** which way the TV faces is not changed

#### Scenario: the website refuses a flip it doesn't understand
- **WHEN** someone posts `{"orientation": "sideways", "flipped": true}`, `{"orientation": "portrait", "flipped": "yes"}` or `{}` to `/api/flip`
- **THEN** each answer is 400 and nothing is saved

### Requirement: Follows a tilt switch or not
The website SHALL let anyone on the home network, without the PIN, switch the box's tilt switch on or off and say whether it reads the wrong way round (closed while landscape). It SHALL save that on the box, log it, and answer `GET /api/tilt` with it (off, closed while portrait, when nothing is saved).

#### Scenario: the website switches the tilt switch on and off
- **GIVEN** nothing saved about a tilt switch
- **WHEN** someone posts `{"on": true}` to `/api/tilt`
- **THEN** the box saves it on, closed while portrait, logs `Tilt switch: on, closed while portrait.`, and answers `The box follows the tilt switch on the TV.`
- **AND** `GET /api/tilt` answered off, closed while portrait, before
- **AND** posting `{"on": true, "closed": "landscape"}` saves closed while landscape
- **AND** posting `{"on": false}` saves it off, keeps closed while landscape, logs `Tilt switch: off.`, and answers `The box doesn't read a tilt switch. Say which way the TV faces when you turn it.`

#### Scenario: the website refuses a tilt setting it doesn't understand
- **WHEN** someone posts `{}`, `{"on": "yes"}` or `{"on": true, "closed": "sideways"}` to `/api/tilt`
- **THEN** each answer is 400 and nothing is saved

### Requirement: Gives a picture of the TV
The website SHALL let anyone on the home network, without the PIN, see a picture of what the TV shows: `GET /api/tv` SHALL answer the player's JPEG with how far it is turned (`X-Turned`), or 503 `Can't see the TV right now.` when there is none.

#### Scenario: the website answers with a picture of the TV
- **GIVEN** the player has a picture of the TV, turned 270
- **WHEN** someone asks for `GET /api/tv`
- **THEN** the answer is 200, `image/jpeg`, the picture's bytes, with `X-Turned: 270`

#### Scenario: the website says when it can't see the TV
- **GIVEN** the player has no picture of the TV, or no player to ask
- **WHEN** someone asks for `GET /api/tv`
- **THEN** the answer is 503 `Can't see the TV right now.`

### Requirement: Switches the time and weather on and off
The website SHALL let anyone on the box's network, with no PIN, switch the time and weather overlay on or off, saved on the box without changing its place (off, with no place, when never set), and log it.

#### Scenario: the overlay is off with no place until set
- **GIVEN** a box where the overlay was never set
- **WHEN** `GET /api/overlay` is asked for
- **THEN** it answers `{ show: false, place: null }`

#### Scenario: the overlay is switched on and off with no PIN
- **WHEN** `POST /api/overlay { show: true }` is sent with no PIN
- **THEN** the box saves it, keeping its place, and `GET /api/overlay` answers `show: true`
- **AND** the log says `Time and weather: on.`, `{ show: false }` turns it off again, and anything but true or false is refused

### Requirement: Sets the place for the weather
The website SHALL look up the place it is given (a town, with a state or country after a comma, or a US ZIP code), giving up after 10 seconds, and save the first match in that state or country, or the first match when none is named. It SHALL answer with the match's name and log it, or refuse with "Couldn't find that place." and save nothing. An empty place SHALL clear it, so nothing is drawn. The place SHALL be kept only on the box, and setting it SHALL NOT change the overlay's switch.

#### Scenario: a place is looked up and saved
- **GIVEN** the lookup for `Portland` answering Portland, Oregon, United States, at 45.52, -122.68
- **WHEN** `POST /api/overlay { place: "Portland, OR" }` is sent with no PIN
- **THEN** the box saves that place, keeping the overlay's switch, and answers `{ message: "Weather for Portland, Oregon." }`
- **AND** `GET /api/overlay` answers `place: "Portland, Oregon"`, and the log says `Time and weather place: Portland, Oregon.`

#### Scenario: the state after the comma picks the match
- **GIVEN** the lookup for `Portland` answering Portland, Maine first and Portland, Oregon second
- **WHEN** `POST /api/overlay { place: "Portland, OR" }` is sent
- **THEN** the box saves Portland, Oregon

#### Scenario: an empty place clears it
- **GIVEN** the box with Portland, Oregon as its place
- **WHEN** `POST /api/overlay { place: "" }` is sent
- **THEN** the box saves no place, keeping the switch, and `GET /api/overlay` answers `place: null`

#### Scenario: a place that can't be found is refused
- **GIVEN** the lookup finding nothing for `Nowheresville`
- **WHEN** `POST /api/overlay { place: "Nowheresville" }` is sent
- **THEN** the box answers 400 with `Couldn't find that place.` and keeps the place it had

### Requirement: Follows roboPower or not
The website SHALL let anyone on the home network, without the PIN, switch roboPower on or off and set its threshold (a whole number from 1 to 4095). It SHALL save that on the box, log it, and answer `GET /api/power` with it (off, threshold 1000, when nothing is saved) and roboPower's latest reading (none when it is 10 seconds old or more).

#### Scenario: the website switches roboPower on and sets its threshold
- **GIVEN** nothing saved about roboPower
- **WHEN** someone posts `{"on": true}` to `/api/power`
- **THEN** the box saves it on with threshold 1000, logs `roboPower: on, threshold 1000.`, and answers `The TV turns on while the device reads more than 1000, and off 5 seconds after it stops.`
- **AND** `GET /api/power` answered off with threshold 1000 before
- **AND** posting `{"threshold": 900}` keeps it on with threshold 900
- **AND** posting `{"on": false}` saves it off, keeps threshold 900, logs `roboPower: off.`, and answers `The TV turns on and off with the shows again.`

#### Scenario: the website refuses a roboPower setting it doesn't understand
- **WHEN** someone posts `{}`, `{"on": "yes"}`, `{"threshold": 0}`, `{"threshold": 4096}` or `{"threshold": 12.5}` to `/api/power`
- **THEN** each answer is 400 and nothing is saved

#### Scenario: the website shows roboPower's reading
- **GIVEN** roboPower's latest reading is 1712, 3 seconds old, with threshold 1000
- **WHEN** someone gets `/api/power`
- **THEN** the answer includes the reading 1712, 3 seconds old, and that it is above the threshold
- **AND** with no reading yet, or one 10 seconds old, the reading is null and not above the threshold

## MODIFIED Requirements

### Requirement: Syncs on request
The website SHALL start a sync when asked, the same sync the hourly timer runs, and SHALL answer at once. While a sync it started is still running, it SHALL not start another, and SHALL say so.

#### Scenario: the website starts a sync when asked
- **GIVEN** no sync running
- **WHEN** the website is asked to sync
- **THEN** it starts one sync
- **AND** it answers `Checking GitHub for new videos. New ones play within a minute or two.`

#### Scenario: the website doesn't start a second sync while one is running
- **GIVEN** a sync the website started is still running
- **WHEN** the website is asked to sync again
- **THEN** it starts no other sync
- **AND** it answers `Already checking for new videos.`

### Requirement: Shows what is on screen
The website SHALL show the box's current status line, and say when the box has not written one yet.

#### Scenario: the website shows what is on screen now
- **GIVEN** the status file holds `Halloween kid (scheduled until 7:30 PM)`
- **WHEN** the website is asked for the status
- **THEN** it answers with that status line

#### Scenario: the website says when the box has not started yet
- **GIVEN** no status file
- **WHEN** the website is asked for the status
- **THEN** it answers with no status line

### Requirement: Shows tags for a while
The website SHALL write an override for one or more tags in use and filters the box has, or black, lasting until the schedule changes, for a number of minutes, or until switched back (until the schedule changes when no duration is given), and SHALL say in plain words what it did, naming the tags with `#`, then the filters.

#### Scenario: the website shows tags until the schedule changes
- **GIVEN** `halloween/grownup/jump.mp4`, at 6:00 PM on Oct 20, 2026
- **WHEN** the website is asked to show the tag `halloween-grownup` until the schedule changes
- **THEN** the override file asks for the tags `halloween-grownup`, set at 6:00 PM, with no end time and not until cleared
- **AND** the website answers `Showing #halloween-grownup until the schedule next changes.`

#### Scenario: the website shows tags for a number of minutes
- **GIVEN** `photos/00001-a.jpg` tagged `favorites`, at 6:00 PM on Oct 20, 2026
- **WHEN** the website is asked to show the tag `favorites` for 30 minutes
- **THEN** the override file asks for `favorites` ending at 6:30 PM
- **AND** the website answers `Showing #favorites until 6:30 PM, then back to the schedule.`

#### Scenario: the website shows several tags until switched back
- **GIVEN** `halloween/fuzzy.mp4` and `thanksgiving/dusk.mp4`, at 6:00 PM on Oct 20, 2026
- **WHEN** the website is asked to show the tags `halloween` and `thanksgiving` until switched back
- **THEN** the override file asks for `halloween` and `thanksgiving` until cleared
- **AND** the website answers `Showing #halloween + #thanksgiving until someone goes back to the schedule.`

#### Scenario: the website turns the screen black
- **GIVEN** it is 6:00 PM on Oct 20, 2026
- **WHEN** the website is asked to show black until the schedule changes
- **THEN** the override file asks for no tags
- **AND** the website answers `Showing black until the schedule next changes.`

#### Scenario: the website shows a tag and a filter together
- **GIVEN** the starting filters, and `photos/00001-a.jpg` tagged `favorites`, at 6:00 PM on Oct 20, 2026
- **WHEN** the website is asked to show the tag `favorites` and the filter Halloween kid until switched back
- **THEN** the override file asks for the tag `favorites` and the filter Halloween kid until cleared
- **AND** the website answers `Showing #favorites + Halloween kid until someone goes back to the schedule.`

### Requirement: Turns filters off and on
The website SHALL let anyone on the home network, without the PIN, turn any filter off on this box or back on (`POST /api/github-filters {name, on}`), save it (a GitHub filter's name in `github-filters-off.json`, `off` in one of the box's own), log it, and answer `GET /api/filters` with the names of the GitHub filters turned off (`off`). It SHALL refuse a name that isn't a filter on the box, or an `on` that isn't true or false.

#### Scenario: the website turns a GitHub filter off and on
- **GIVEN** the starting filters, none turned off
- **WHEN** someone posts `{"name": "Christmas", "on": false}` to `/api/github-filters`
- **THEN** the box saves `{"off": ["Christmas"]}`, logs `GitHub filter Christmas: off on this box.`, and answers `Christmas won't play on its schedule on this box. It can still be picked by hand.`
- **AND** `GET /api/filters` answers `off` as `["Christmas"]` (it was `[]` before)
- **AND** posting `{"name": "Christmas", "on": true}` logs `GitHub filter Christmas: on.`, answers `Christmas plays on its schedule again.`, and `off` is `[]` again

#### Scenario: the website turns one of the box's own filters off and on
- **GIVEN** the box's own filter Party, on, with days and times
- **WHEN** someone posts `{"name": "Party", "on": false}` to `/api/github-filters`
- **THEN** Party has `off` true in `filters.json`, the log says `Filter Party: off on this box.`, and the answer is `Party won't play on its schedule on this box. It can still be picked by hand.`
- **AND** posting it with `on` true takes `off` out, logs `Filter Party: on.`, and answers `Party plays on its schedule again.`

#### Scenario: turning on a filter with no days and times says so
- **GIVEN** the box's own filter Party, with no days and times
- **WHEN** it is turned on
- **THEN** the answer is `Party is on, but it has no days and times, so it only plays when picked by hand.`

#### Scenario: the website refuses to turn off a filter it doesn't have
- **GIVEN** the custom filter Party and the starting GitHub filters
- **WHEN** someone posts Easter, no name, or Christmas or Party with `on` as `"no"`
- **THEN** each answer is 400 and nothing is saved

## REMOVED Requirements

### Requirement: The page starts on until switched back
**Reason**: The settings page is gone.
**Migration**: `play` always needs an end; a request that gives none still lasts until the schedule changes, now under "Shows tags for a while".

### Requirement: Shows recent activity and offers new videos
**Reason**: The settings page is gone.
**Migration**: `read_log` and `get_new_videos`. The log itself is under "Gives the last lines of the log".

### Requirement: The page tags items
**Reason**: The settings page is gone.
**Migration**: `list_uploads`, `see_uploads` and `tag_upload`.

### Requirement: Offers the tags under Play
**Reason**: The settings page is gone.
**Migration**: `what_can_play` and `play`. The list itself is under "Lists what can be played".

### Requirement: The page highlights the playing tags
**Reason**: The settings page is gone.
**Migration**: `see_tv` and `what_can_play` say what is on.

### Requirement: Says which way the TV faces
**Reason**: It said what the settings page showed too.
**Migration**: "Is told which way the TV faces" says the rest, unchanged.

### Requirement: The page shows each upload's measured shape
**Reason**: The settings page is gone.
**Migration**: `list_uploads` gives each upload's shape.

### Requirement: Switches the address code on the TV
**Reason**: It said what the settings page showed too.
**Migration**: "Switches the TV's address code" says the rest, unchanged.

### Requirement: The advanced page is at /advanced
**Reason**: The settings page is gone.
**Migration**: An agent connected at `/mcp`, or plain HTTP. The visitor page stays at `/`.

### Requirement: The page edits filters with no PIN
**Reason**: The settings page is gone.
**Migration**: `get_filters`, `save_filter`, `move_filter` and `remove_filter`.

### Requirement: Turns the picture over
**Reason**: It said what the settings page showed too.
**Migration**: "Turns an upside-down picture over" says the rest, unchanged.

### Requirement: Switches the tilt switch on and off
**Reason**: It said what the settings page showed too.
**Migration**: "Follows a tilt switch or not" says the rest, unchanged.

### Requirement: Shows a picture of the TV
**Reason**: It said what the settings page showed too.
**Migration**: "Gives a picture of the TV" says the rest, unchanged.

### Requirement: Switches the time and weather overlay and sets its place
**Reason**: It said what the settings page showed too.
**Migration**: "Switches the time and weather on and off" and "Sets the place for the weather" say the rest.

### Requirement: Switches roboPower on and off
**Reason**: It said what the settings page showed too.
**Migration**: "Follows roboPower or not" says the rest, unchanged.

### Requirement: The page has a switch on every filter with a schedule
**Reason**: The settings page is gone.
**Migration**: `switch_filter`.
