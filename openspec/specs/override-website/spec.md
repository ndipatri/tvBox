# override-website Specification

## Purpose
Lets anyone on the home network see what the TV is showing and change it for a while from a phone or laptop, replacing the Mac's `show` command.

## Requirements

### Requirement: Back to the schedule
The website SHALL remove the override when asked to go back to the schedule.

#### Scenario: the website goes back to the schedule
- **GIVEN** an override file asking for Favorites
- **WHEN** the website is asked to go back to the schedule
- **THEN** the override file is gone
- **AND** the website answers `Override cancelled. Following the schedule.`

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
The website SHALL write an override for one or more tags in use and playlists the box has, or black, lasting until the schedule changes, for a number of minutes, or until switched back (until the schedule changes when no duration is given), and SHALL say in plain words what it did, naming the tags with `#`, then the playlists.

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

#### Scenario: the website shows a tag and a playlist together
- **GIVEN** the starting playlists, and `photos/00001-a.jpg` tagged `favorites`, at 6:00 PM on Oct 20, 2026
- **WHEN** the website is asked to show the tag `favorites` and the playlist Halloween kid until switched back
- **THEN** the override file asks for the tag `favorites` and the playlist Halloween kid until cleared
- **AND** the website answers `Showing #favorites + Halloween kid until someone goes back to the schedule.`

### Requirement: Refuses bad choices of tags
The website SHALL refuse, without writing an override, a tag no item has, a playlist the box doesn't have, nothing picked at all, and a number of minutes that is not a whole number above zero.

#### Scenario: the website refuses a tag no item has
- **GIVEN** `halloween/fuzzy.mp4` and no override file
- **WHEN** the website is asked to show the tags `halloween` and `easter`, then `../x`
- **THEN** each request is refused with `No tag called` and the tag
- **AND** no override file is written

#### Scenario: the website refuses a playlist it doesn't have
- **GIVEN** the starting playlists and no override file
- **WHEN** the website is asked to show the playlist Easter
- **THEN** it is refused with `No playlist called Easter on the box.`
- **AND** no override file is written

#### Scenario: the website refuses to show no tags
- **GIVEN** no override file
- **WHEN** the website is asked to show no tags and no playlists
- **THEN** it is refused with `Pick one or more tags or playlists to play.`
- **AND** no override file is written

#### Scenario: the website refuses minutes that aren't a whole number above zero
- **GIVEN** `halloween/fuzzy.mp4` and no override file
- **WHEN** the website is asked to show the tag `halloween` for 0, then -5, then 2.5, then `soon` minutes
- **THEN** each request is refused with `Not a number of minutes`
- **AND** no override file is written

### Requirement: Only the box's own address changes the box
The website SHALL refuse any request other than `GET` or `HEAD`, uploads included, with 403 `Open the box by its own address to change it.` and nothing changed, unless its `Host` is one of the box's own kinds of address and its `Origin`, when it has one, is that same host and port. The kinds are those hosted pages use: an IP address, `localhost`, a name with no dot, and a name ending in `.local`, `.lan`, `.localdomain`, `.home`, `.home.arpa` or `.internal`.

#### Scenario: another site can't change the box
- **GIVEN** a box named `tvbox` at `10.0.0.25`
- **WHEN** the website is sent `POST /api/show` and then `POST /api/uploads?name=a.jpg`, each with `Host: 10.0.0.25` and `Origin: http://example.com`
- **THEN** it answers 403 with `Open the box by its own address to change it.` both times, nothing different is shown, and nothing is added to `photos/`

#### Scenario: a site made to look like the box can't change it
- **GIVEN** a box named `tvbox` with the page `cafe`
- **WHEN** the website is sent `POST /api/pages/remove` with `{ "name": "cafe" }`, `Host: evil.example.com` and `Origin: http://evil.example.com`
- **THEN** it answers 403 with `Open the box by its own address to change it.`, and cafe is still there

#### Scenario: the box is changed by any of its own addresses
- **GIVEN** a box named `tvbox` at `10.0.0.25`
- **WHEN** the website is sent `POST /api/schedule` with the `Host`, and an `Origin` to match, of `tvbox.local`, `10.0.0.25`, `tvbox`, `tvbox.lan` and `localhost`, and then with `Host: 10.0.0.25` and no `Origin`
- **THEN** it answers 200 each time

### Requirement: Turns playlists off and on
The website SHALL let anyone on the home network, without the PIN, turn any playlist off on this box or back on (`POST /api/github-filters {name, on}`), save it (a GitHub playlist's name in `github-filters-off.json`, `off` in one of the box's own), log it, and answer `GET /api/filters` with the names of the GitHub playlists turned off (`off`). It SHALL refuse a name that isn't a playlist on the box, or an `on` that isn't true or false.

#### Scenario: the website turns a GitHub playlist off and on
- **GIVEN** the starting playlists, none turned off
- **WHEN** someone posts `{"name": "Christmas", "on": false}` to `/api/github-filters`
- **THEN** the box saves `{"off": ["Christmas"]}`, logs `GitHub playlist Christmas: off on this box.`, and answers `Christmas won't play on its schedule on this box. It can still be picked by hand.`
- **AND** `GET /api/filters` answers `off` as `["Christmas"]` (it was `[]` before)
- **AND** posting `{"name": "Christmas", "on": true}` logs `GitHub playlist Christmas: on.`, answers `Christmas plays on its schedule again.`, and `off` is `[]` again

#### Scenario: the website turns one of the box's own playlists off and on
- **GIVEN** the box's own playlist Party, on, with days and times
- **WHEN** someone posts `{"name": "Party", "on": false}` to `/api/github-filters`
- **THEN** Party has `off` true in `filters.json`, the log says `Playlist Party: off on this box.`, and the answer is `Party won't play on its schedule on this box. It can still be picked by hand.`
- **AND** posting it with `on` true takes `off` out, logs `Playlist Party: on.`, and answers `Party plays on its schedule again.`

#### Scenario: turning on a playlist with no days and times says so
- **GIVEN** the box's own playlist Party, with no days and times
- **WHEN** it is turned on
- **THEN** the answer is `Party is on, but it has no days and times, so it only plays when picked by hand.`

#### Scenario: the website refuses to turn off a playlist it doesn't have
- **GIVEN** the custom playlist Party and the starting GitHub playlists
- **WHEN** someone posts Easter, no name, or Christmas or Party with `on` as `"no"`
- **THEN** each answer is 400 and nothing is saved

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
The website SHALL list, as what can be picked, every tag in use that no GitHub playlist names (in its any of or except), in name order, and every playlist, custom then GitHub.

#### Scenario: the website lists the tags as choices
- **GIVEN** the starting GitHub playlists, `halloween/fuzzy.mp4`, `halloween/grownup/jump.mp4`, `thanksgiving/dusk.mp4`, `christmas/tree.mp4`, and `photos/00001-a.jpg` tagged `favorites`
- **WHEN** the website is asked for its choices
- **THEN** the tags are `christmas`, `favorites` and `upload`, leaving out the tags the GitHub playlists name
- **AND** the playlists are Halloween kid, Halloween grownup and Thanksgiving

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
The website SHALL let anyone on the home network, without the PIN, see a picture of what the TV shows: `GET /api/tv` SHALL answer the player's JPEG with how far it is turned (`X-Turned`). With none it SHALL answer 503: the player's reason and `black: true` when the TV is black or asleep, and `Can't see the TV right now.` otherwise.

#### Scenario: the website answers with a picture of the TV
- **GIVEN** the player has a picture of the TV, turned 270
- **WHEN** someone asks for `GET /api/tv`
- **THEN** the answer is 200, `image/jpeg`, the picture's bytes, with `X-Turned: 270`

#### Scenario: the website says when it can't see the TV
- **GIVEN** the player has no picture of the TV, or no player to ask
- **WHEN** someone asks for `GET /api/tv`
- **THEN** the answer is 503 `Can't see the TV right now.`

#### Scenario: the website says when the TV is black
- **GIVEN** the player says `The TV is black: nothing is on now.`
- **WHEN** someone asks for `GET /api/tv`
- **THEN** the answer is 503 with those words and `black: true`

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
