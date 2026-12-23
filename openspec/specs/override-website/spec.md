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
- **AND** it answers `Checking GitHub for new videos. New ones play within a minute or two; watch Recent activity below.`

#### Scenario: the website doesn't start a second sync while one is running
- **GIVEN** a sync the website started is still running
- **WHEN** the website is asked to sync again
- **THEN** it starts no other sync
- **AND** it answers `Already checking for new videos.`

### Requirement: The page starts on until switched back
The page's For how long choice SHALL start on Until switched back each time the page is opened, with the other durations still offered. A request to show something that gives no duration SHALL still last until the schedule changes.

#### Scenario: the page starts For how long on until switched back
- **GIVEN** the website running
- **WHEN** the page is opened
- **THEN** For how long has Until switched back chosen, and only that option chosen

### Requirement: Shows recent activity and offers new videos
The website SHALL show the last 20 lines of the box's log, oldest first, and no lines when there is no log yet. Its page SHALL offer to check for new videos now, in a section saying what that does, and show the recent activity, refreshed every few seconds.

#### Scenario: the website shows the last lines of the log
- **GIVEN** the log has 30 lines, `line 1` to `line 30`
- **WHEN** the website is asked for the recent activity
- **THEN** it answers with `line 11` to `line 30`, in that order

#### Scenario: the website shows no log lines when there is no log yet
- **GIVEN** no log file
- **WHEN** the website is asked for the recent activity
- **THEN** it answers with no lines

#### Scenario: the website page offers checking for new videos and shows recent activity
- **GIVEN** the website running
- **WHEN** the page is opened
- **THEN** it has a New videos from GitHub section saying `The box checks GitHub for new videos every hour by itself.`, with a Check for new videos now button that starts a sync and shows the website's answer just under it
- **AND** it has a Recent activity list filled from the website's recent activity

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
- **AND** its page shows `The box has not started yet.` when there is no status line

### Requirement: The page tags items
The page SHALL tag items in its Photos and videos section, listing every upload from the website's list, each with its box tags (each with a way to take it off), a star that adds or takes off `favorites`, and a way to add a tag, suggesting the tags in use, and SHALL say that videos from GitHub take their tags from their folders. Each change SHALL be saved straight away and confirmed next to the upload.

#### Scenario: the website page offers tagging items
- **GIVEN** the website running
- **WHEN** the page is opened
- **THEN** its Photos and videos section is filled from the website's items (the uploads), saying videos from GitHub take their tags from their folders, with box tags with a way to take each off, a favorites star, and an add-a-tag field suggesting the tags in use, each change posted to the website straight away

### Requirement: Shows tags for a while
The website SHALL write an override for one or more tags in use and filters the box has, or black, lasting until the schedule changes, for a number of minutes, or until switched back, and SHALL say in plain words what it did, naming the tags with `#`, then the filters.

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
- **AND** the website answers `Showing #halloween + #thanksgiving until you choose Back to schedule.`

#### Scenario: the website turns the screen black
- **GIVEN** it is 6:00 PM on Oct 20, 2026
- **WHEN** the website is asked to show black until the schedule changes
- **THEN** the override file asks for no tags
- **AND** the website answers `Showing black until the schedule next changes.`

#### Scenario: the website shows a tag and a filter together
- **GIVEN** the starting filters, and `photos/00001-a.jpg` tagged `favorites`, at 6:00 PM on Oct 20, 2026
- **WHEN** the website is asked to show the tag `favorites` and the filter Halloween kid until switched back
- **THEN** the override file asks for the tag `favorites` and the filter Halloween kid until cleared
- **AND** the website answers `Showing #favorites + Halloween kid until you choose Back to schedule.`

### Requirement: Refuses bad choices of tags
The website SHALL refuse, without writing an override, a tag no item has, a filter the box doesn't have, nothing picked at all, and a number of minutes that is not a whole number above zero.

#### Scenario: the website refuses a tag no item has
- **GIVEN** `halloween/fuzzy.mp4` and no override file
- **WHEN** the website is asked to show the tags `halloween` and `easter`, then `../x`
- **THEN** each request is refused with `No tag called` and the tag
- **AND** no override file is written

#### Scenario: the website refuses a filter it doesn't have
- **GIVEN** the starting filters and no override file
- **WHEN** the website is asked to show the filter Easter
- **THEN** it is refused with `No filter called Easter on the box.`
- **AND** no override file is written

#### Scenario: the website refuses to show no tags
- **GIVEN** no override file
- **WHEN** the website is asked to show no tags and no filters
- **THEN** it is refused with `Pick one or more tags or filters to play.`
- **AND** no override file is written

#### Scenario: the website refuses minutes that aren't a whole number above zero
- **GIVEN** `halloween/fuzzy.mp4` and no override file
- **WHEN** the website is asked to show the tag `halloween` for 0, then -5, then 2.5, then `soon` minutes
- **THEN** each request is refused with `Not a number of minutes`
- **AND** no override file is written

### Requirement: Offers the tags under Play
The website SHALL list every tag in use that no GitHub filter names (in its any of or except), in name order, and every filter, custom then GitHub, as its choices, and its page SHALL offer each as a button that selects it, several at a time (tags in one row, filters in another), a Play button that shows what is selected for the chosen duration, Black, the durations, and Back to schedule.

#### Scenario: the website lists the tags as choices
- **GIVEN** the starting GitHub filters, `halloween/fuzzy.mp4`, `halloween/grownup/jump.mp4`, `thanksgiving/dusk.mp4`, `christmas/tree.mp4`, and `photos/00001-a.jpg` tagged `favorites`
- **WHEN** the website is asked for its choices
- **THEN** the tags are `christmas`, `favorites` and `upload`, leaving out the tags the GitHub filters name
- **AND** the filters are Halloween kid, Halloween grownup and Thanksgiving

#### Scenario: the website page offers each choice
- **GIVEN** the website running
- **WHEN** the page is opened
- **THEN** it has a button for black and for Back to schedule, and a choice of until the schedule changes, 15, 30 or 60 minutes, or until switched back

#### Scenario: the page offers each tag under Play, to pick several and play
- **GIVEN** the website running
- **WHEN** the page is opened
- **THEN** its Play section makes a button for each of the website's tags, labelled as words, and one for each of its filters, in a row of their own, each selecting or unselecting it without showing anything
- **AND** a Play button shows what is selected for the chosen duration, and is off while nothing is selected

#### Scenario: the page labels tags as words
- **GIVEN** the page
- **WHEN** it labels the tags `halloween-grownup`, `favorites` and `upload`
- **THEN** they read `Halloween grownup`, `Favorites` and `Uploads`

### Requirement: The page highlights the playing tags
The page SHALL show the status line inside the Play section, above its buttons, and SHALL outline, and mark as current, the buttons of the tags and filters the status names (picked under Play, or a filter playing on its schedule), or Black when it is black, and none otherwise or when the box can't be reached, following the status as it changes. Until someone taps a tag or filter, the page SHALL also pick the playing tags and filters (not Black), so tapping one unpicks it and Play plays the rest; after Play, Black or Back to schedule the picks SHALL follow the status again.

#### Scenario: the page shows the status under Play and outlines what is playing
- **GIVEN** the website running
- **WHEN** the page is opened
- **THEN** the status line is inside the Play section, before its buttons, with no separate status card above it
- **AND** the buttons for what is playing are outlined and have `aria-current="true"`, and the outline is updated with the status

#### Scenario: the page works out which tags are playing from the status
- **GIVEN** the page, and the filters Halloween kid and Thanksgiving
- **WHEN** the status is `#halloween + #thanksgiving (override until cleared)`, `#favorites + Halloween kid (override until 6:30 PM)`, `Thanksgiving (scheduled until 11:00 PM)`, `black (nothing scheduled)`, `black (waiting for the clock to be set)`, and no status
- **THEN** the playing choices are the tags `halloween` and `thanksgiving`; the tag `favorites` and the filter Halloween kid; the filter Thanksgiving; black; black; and none

#### Scenario: the page starts the Play picks as what is playing
- **GIVEN** the page, with `#nick + Halloween grownup (override until cleared)` playing
- **WHEN** it is opened, and no choice has been tapped
- **THEN** Nick and Halloween grownup start out picked (black never is), following the status until a choice is tapped
- **AND** after Play, Black or Back to schedule the picks follow the status again

### Requirement: Says which way the TV faces
The website SHALL let anyone on the home network say, without the PIN, whether the TV is now portrait or landscape. It SHALL save the choice on the box, log it, and offer Portrait and Landscape on the page, marking the one saved (portrait when nothing is saved).

#### Scenario: the website saves which way the TV faces
- **GIVEN** nothing saved about the TV
- **WHEN** someone posts `{"orientation": "landscape"}` to `/api/screen`
- **THEN** the box saves landscape and logs `Screen: landscape (from the website).`
- **AND** the answer says the picture is turned for a landscape TV
- **AND** `GET /api/screen` answers landscape (portrait before)

#### Scenario: the website refuses an unknown orientation
- **WHEN** someone posts `{"orientation": "sideways"}` to `/api/screen`
- **THEN** the answer is 400 and nothing is saved

#### Scenario: the page offers Portrait and Landscape
- **WHEN** someone opens the page
- **THEN** it has a TV section with Portrait and Landscape buttons, and marks the one the box has saved

### Requirement: The page shows each upload's measured shape
The page SHALL mark the thumbnail of each upload that has neither a `portrait` nor a `landscape` tag with the shape the box measured: `portrait`, `landscape` or `square`, or `?` when it can't be measured. An upload with a shape tag SHALL show no mark.

#### Scenario: the website page marks each untagged upload's thumbnail with its measured shape
- **GIVEN** the website running
- **WHEN** the page is opened
- **THEN** it marks each upload's thumbnail with the shape from the website's items, or `?` when there is none, unless the upload is tagged `portrait` or `landscape`

### Requirement: Switches the address code on the TV
The website SHALL let anyone on the box's network switch the address code on the TV on or off, and switch whether it stays up when the screen is dark, with no PIN, each saved on the box without changing the other (the code on, and off on a dark screen, when never set), and SHALL show the box's address as text beside the switches.

#### Scenario: the address code is on until switched off
- **GIVEN** a box where the address code was never switched
- **WHEN** the page asks for `GET /api/address-code`
- **THEN** it answers `{ show: true, onDark: false, url: "http://10.0.0.25/" }`

#### Scenario: the address code is switched off and on with no PIN
- **WHEN** `POST /api/address-code { show: false }` is sent with no PIN
- **THEN** the box saves it, and `GET /api/address-code` answers `show: false`
- **AND** `{ show: true }` turns it back on, and anything but true or false is refused

#### Scenario: the page has the address code switch under TV
- **WHEN** the page loads
- **THEN** under TV there is a checkbox "Show the box's address on the TV", ticked as the box has it, and one "Keep the address up when the screen is dark", ticked as the box has it
- **AND** the address is written beside it, or "No network address" when there is none

#### Scenario: the address code is kept up on a dark screen when switched so
- **WHEN** `POST /api/address-code { onDark: true }` is sent with no PIN
- **THEN** the box saves it, keeping the code's own switch, and `GET /api/address-code` answers `onDark: true`
- **AND** the log says `Address code on a dark screen: on (from the website).`, `{ onDark: false }` turns it off again, and anything but true or false is refused

### Requirement: The advanced page is at /advanced
The website SHALL serve the full page (Play, TV, tags, uploads, filters, the log) at `/advanced`, titled tvBox, with a link to the easy page at `/`.

#### Scenario: the advanced page is at /advanced and links to the easy page
- **WHEN** a phone opens `/advanced`
- **THEN** it gets the full page, titled tvBox, with Play and Back to schedule
- **AND** a link to `/`

### Requirement: The page edits filters with no PIN
The page SHALL offer a Filters section listing all the box's filters in one list, in order: its own and the GitHub ones, each to move up or down and edit, and its own to delete, plus adding a new one. Each GitHub filter SHALL say "From GitHub", or "From GitHub, changed on this box" with **Use GitHub's version** when it is the box's version, and keep its name in the editor. Its editor SHALL cover the name, "any of" and "except" tags chosen from the tags in use, and schedule entries (days, weekdays, extra days, times). The editor's button for keeping its changes SHALL be a highlighted button, **Done editing**, next to Cancel. Saving SHALL first keep the changes in an editor still open, as Done editing would, then send the whole list, with no PIN and with the version the page was given, and show the answer there. One save SHALL be sent at a time. The page SHALL keep what was changed on it after a refused save, and what is changed while a save is sent, saying that isn't saved yet. A save with no answer after 30 seconds SHALL be given up, and one that failed for want of an answer can be sent again as it is.

#### Scenario: the website page offers editing filters with no PIN
- **GIVEN** the website running
- **WHEN** the page is opened
- **THEN** it has a Filters section filled from the website's filters in one list: each with up, down and edit, delete only for the box's own, new filter, an editor for the name (read-only for a GitHub filter), tags and schedule entries, with a highlighted Done editing and a Cancel, and a save that sends the whole list, with no PIN field, and shows the answer in the section
- **AND** GitHub filters marked "From GitHub", or "From GitHub, changed on this box" with Use GitHub's version
- **AND** no separate read-only list of GitHub filters

#### Scenario: the page moves a filter up and down
- **GIVEN** the page with the filters Halloween kid, Christmas and Favorites
- **WHEN** the person moves Favorites up, then Halloween kid down
- **THEN** the list is first Halloween kid, Favorites, Christmas, then Favorites, Halloween kid, Christmas

#### Scenario: the page puts a GitHub filter back to GitHub's version
- **GIVEN** the page's list Party, then Christmas edited on the box (Fridays only), and GitHub's Christmas (every day in December)
- **WHEN** the person taps Use GitHub's version on Christmas
- **THEN** the list is Party, then GitHub's Christmas, marked as GitHub's and not edited

#### Scenario: the page saves a filter still open in the editor
- **GIVEN** the page's list Party, then GitHub's Christmas
- **WHEN** the person edits Christmas to add the tag `upload` and taps Save filters without tapping Done editing
- **THEN** the list sent is Party, then Christmas with `upload`, marked as GitHub's Christmas and edited
- **AND** adding a new filter and tapping Save filters sends it at the end of the list

#### Scenario: the page saves with the version it was given
- **GIVEN** the page filled from the website's filters
- **WHEN** the person taps Save filters
- **THEN** the list is sent with the version that came with it
- **AND** once saved, the page goes on from the version in the answer, so a second change can be saved straight away
- **AND** a refusal is shown in the section, with the list left as the person changed it

#### Scenario: a change made on the page during a save is kept
- **GIVEN** a save sent from the page and not answered yet
- **WHEN** the person adds Party before the answer
- **THEN** Save filters can't be tapped until the answer, and Party is still on the page after it, with `Changes made since then are not saved yet: tap Save filters.`
- **AND** saving again saves Party too

#### Scenario: another page saving while a filter is open in the editor is not undone
- **GIVEN** Late opened in the editor while the page's save is being answered
- **WHEN** another page gives Late new days and saves, and this page then saves its edit of Late
- **THEN** this page's save is refused, and Late keeps the other page's days

#### Scenario: a save that gets no answer can be tapped again
- **GIVEN** a save whose answer is lost on the way, or that isn't answered within 30 seconds
- **WHEN** the page gives up on it, with `Couldn't reach the box. Tap Save filters again.`, and the person taps Save filters again
- **THEN** it is saved, whether or not the box took it the first time, as long as nothing else has changed the filters since

### Requirement: Turns the picture over
The website SHALL let anyone on the home network say, without the PIN, that the picture comes out upside down (or no longer does) for a way the TV faces. It SHALL save that on the box, apart from which way the TV faces and for portrait and landscape separately, log it, answer `GET /api/flip` with both, and offer a Flip the picture button in the page's TV section that turns the picture over, or back, for the way the box has the TV facing and is marked while it is turned over.

#### Scenario: the website saves a flip for the way the TV faces
- **GIVEN** nothing saved about flipping
- **WHEN** someone posts `{"orientation": "portrait", "flipped": true}` to `/api/flip`
- **THEN** the box saves portrait as turned over and logs `Picture: turned over for a portrait TV (from the website).`
- **AND** the answer says `The picture is turned over for a portrait TV.`
- **AND** `GET /api/flip` answers portrait true and landscape false (both false before)
- **AND** flipping landscape keeps portrait, and posting `"flipped": false` for portrait says `The picture is the usual way up for a portrait TV.` and logs `Picture: the usual way up for a portrait TV (from the website).`
- **AND** which way the TV faces is not changed

#### Scenario: the website refuses a flip it doesn't understand
- **WHEN** someone posts `{"orientation": "sideways", "flipped": true}`, `{"orientation": "portrait", "flipped": "yes"}` or `{}` to `/api/flip`
- **THEN** each answer is 400 and nothing is saved

#### Scenario: the page offers Flip the picture
- **WHEN** someone opens the page
- **THEN** its TV section has a Flip the picture button, saying it is for an upside-down picture
- **AND** the page reads the saved flip as it refreshes, and the button posts the opposite of it for the way the TV faces

### Requirement: Switches the tilt switch on and off
The website SHALL let anyone on the home network, without the PIN, switch the box's tilt switch on or off and say whether it reads the wrong way round (closed while landscape). It SHALL save that on the box, log it, answer `GET /api/tilt` with it (off, closed while portrait, when nothing is saved), and offer two switches in the page's TV section, "This TV has a tilt switch, so the box notices by itself when it's turned" and "The tilt switch gets it the wrong way round", showing what is saved.

#### Scenario: the website switches the tilt switch on and off
- **GIVEN** nothing saved about a tilt switch
- **WHEN** someone posts `{"on": true}` to `/api/tilt`
- **THEN** the box saves it on, closed while portrait, logs `Tilt switch: on, closed while portrait (from the website).`, and answers `The box follows the tilt switch on the TV.`
- **AND** `GET /api/tilt` answered off, closed while portrait, before
- **AND** posting `{"on": true, "closed": "landscape"}` saves closed while landscape
- **AND** posting `{"on": false}` saves it off, keeps closed while landscape, logs `Tilt switch: off (from the website).`, and answers `The box doesn't read a tilt switch. Tap Portrait or Landscape when you turn the TV.`

#### Scenario: the website refuses a tilt setting it doesn't understand
- **WHEN** someone posts `{}`, `{"on": "yes"}` or `{"on": true, "closed": "sideways"}` to `/api/tilt`
- **THEN** each answer is 400 and nothing is saved

#### Scenario: the page offers the tilt switch
- **WHEN** someone opens the page
- **THEN** its TV section has the two tilt switch switches, filled from `/api/tilt` as the page refreshes
- **AND** changing either posts both to `/api/tilt`

### Requirement: Shows a picture of the TV
The website SHALL let anyone on the home network, without the PIN, see a picture of what the TV shows: `GET /api/tv` SHALL answer the player's JPEG with how far it is turned (`X-Turned`), or 503 `Can't see the TV right now.` when there is none. The advanced page's TV section SHALL have a See the TV button that shows the picture turned back upright, as the TV looks to someone in front of it.

#### Scenario: the website answers with a picture of the TV
- **GIVEN** the player has a picture of the TV, turned 270
- **WHEN** someone asks for `GET /api/tv`
- **THEN** the answer is 200, `image/jpeg`, the picture's bytes, with `X-Turned: 270`

#### Scenario: the website says when it can't see the TV
- **GIVEN** the player has no picture of the TV, or no player to ask
- **WHEN** someone asks for `GET /api/tv`
- **THEN** the answer is 503 `Can't see the TV right now.`

#### Scenario: the page offers See the TV
- **WHEN** someone opens the advanced page
- **THEN** its TV section has a See the TV button that fetches `/api/tv` and draws it on the page turned back upright
- **AND** a picture turned 270 is turned 90 more, one turned 0 not at all, 90 by 270, and 180 by 180

### Requirement: Switches the time and weather overlay and sets its place

The website SHALL let anyone on the box's network, with no PIN, switch the time and weather overlay on or off and set its place, each saved on the box without changing the other (off, with no place, when never set). A place (a town, a town and its state or country after a comma, or a US ZIP code, searched in the US) SHALL be looked up, giving up after 10 seconds, when it is set: the website SHALL save the first match in the state or country named after the comma (a US state by its name or two-letter code), or the first match when none is named, with its name, region, country, latitude and longitude, and answer with that name, or refuse with "Couldn't find that place." and save nothing when there is no match or the lookup can't be reached. An empty place SHALL clear it, so nothing is drawn. The place SHALL be kept only on the box. The log SHALL say when the overlay is switched and which place was found.

#### Scenario: the overlay is off with no place until set
- **GIVEN** a box where the overlay was never set
- **WHEN** the page asks for `GET /api/overlay`
- **THEN** it answers `{ show: false, place: null }`

#### Scenario: the overlay is switched on and off with no PIN
- **WHEN** `POST /api/overlay { show: true }` is sent with no PIN
- **THEN** the box saves it, keeping its place, and `GET /api/overlay` answers `show: true`
- **AND** the log says `Time and weather: on (from the website).`, `{ show: false }` turns it off again, and anything but true or false is refused

#### Scenario: a place is looked up and saved
- **GIVEN** the lookup for `Portland` answering Portland, Oregon, United States, at 45.52, -122.68
- **WHEN** `POST /api/overlay { place: "Portland, OR" }` is sent with no PIN
- **THEN** the box saves that place, keeping the overlay's switch, and answers `{ message: "Weather for Portland, Oregon." }`
- **AND** `GET /api/overlay` answers `place: "Portland, Oregon"`, and the log says `Time and weather place: Portland, Oregon (from the website).`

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

#### Scenario: the page has the time and weather switch under TV
- **WHEN** the advanced page loads
- **THEN** under TV there is a checkbox "Show the time and weather on the TV", ticked as the box has it, and a Place box with a Set button, showing the saved place or "No place set"

### Requirement: Switches roboPower on and off
The website SHALL let anyone on the home network, without the PIN, switch roboPower on or off and set its threshold (a whole number from 1 to 4095). It SHALL save that on the box, log it, answer `GET /api/power` with it (off, threshold 1000, when nothing is saved) and roboPower's latest reading (none when it is 10 seconds old or more), and offer in the page's TV section a switch "Turn the TV on and off with a device plugged into roboPower", the threshold with a Set button, and the reading.

#### Scenario: the website switches roboPower on and sets its threshold
- **GIVEN** nothing saved about roboPower
- **WHEN** someone posts `{"on": true}` to `/api/power`
- **THEN** the box saves it on with threshold 1000, logs `roboPower: on, threshold 1000 (from the website).`, and answers `The TV turns on while the device reads more than 1000, and off 5 seconds after it stops.`
- **AND** `GET /api/power` answered off with threshold 1000 before
- **AND** posting `{"threshold": 900}` keeps it on with threshold 900
- **AND** posting `{"on": false}` saves it off, keeps threshold 900, logs `roboPower: off (from the website).`, and answers `The TV turns on and off with the shows again.`

#### Scenario: the website refuses a roboPower setting it doesn't understand
- **WHEN** someone posts `{}`, `{"on": "yes"}`, `{"threshold": 0}`, `{"threshold": 4096}` or `{"threshold": 12.5}` to `/api/power`
- **THEN** each answer is 400 and nothing is saved

#### Scenario: the website shows roboPower's reading
- **GIVEN** roboPower's latest reading is 1712, 3 seconds old, with threshold 1000
- **WHEN** someone gets `/api/power`
- **THEN** the answer includes the reading 1712, 3 seconds old, and that it is above the threshold
- **AND** with no reading yet, or one 10 seconds old, the reading is null and not above the threshold

#### Scenario: the page offers roboPower
- **WHEN** someone opens the advanced page
- **THEN** its TV section has the roboPower switch, the threshold and Set, and the reading, filled from `/api/power` as the page refreshes
- **AND** the switch posts `{"on": ...}` and Set posts `{"threshold": ...}` to `/api/power`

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

### Requirement: Turns filters off and on
The website SHALL let anyone on the home network, without the PIN, turn any filter off on this box or back on (`POST /api/github-filters {name, on}`), save it (a GitHub filter's name in `github-filters-off.json`, `off` in one of the box's own), log it, and answer `GET /api/filters` with the names of the GitHub filters turned off (`off`). It SHALL refuse a name that isn't a filter on the box, or an `on` that isn't true or false.

#### Scenario: the website turns a GitHub filter off and on
- **GIVEN** the starting filters, none turned off
- **WHEN** someone posts `{"name": "Christmas", "on": false}` to `/api/github-filters`
- **THEN** the box saves `{"off": ["Christmas"]}`, logs `GitHub filter Christmas: off on this box (from the website).`, and answers `Christmas won't play on its schedule on this box. It still plays when picked under Play.`
- **AND** `GET /api/filters` answers `off` as `["Christmas"]` (it was `[]` before)
- **AND** posting `{"name": "Christmas", "on": true}` logs `GitHub filter Christmas: on (from the website).`, answers `Christmas plays on its schedule again.`, and `off` is `[]` again

#### Scenario: the website turns one of the box's own filters off and on
- **GIVEN** the box's own filter Party, on, with days and times
- **WHEN** someone posts `{"name": "Party", "on": false}` to `/api/github-filters`
- **THEN** Party has `off` true in `filters.json`, the log says `Filter Party: off on this box (from the website).`, and the answer is `Party won't play on its schedule on this box. It still plays when picked under Play.`
- **AND** posting it with `on` true takes `off` out, logs `Filter Party: on (from the website).`, and answers `Party plays on its schedule again.`

#### Scenario: turning on a filter with no days and times says so
- **GIVEN** the box's own filter Party, with no days and times
- **WHEN** it is turned on
- **THEN** the answer is `Party is on, but it has no days and times, so it only plays when picked under Play.`

#### Scenario: the website refuses to turn off a filter it doesn't have
- **GIVEN** the custom filter Party and the starting GitHub filters
- **WHEN** someone posts Easter, no name, or Christmas or Party with `on` as `"no"`
- **THEN** each answer is 400 and nothing is saved

### Requirement: The page has a switch on every filter with a schedule
The page SHALL show a switch under each GitHub filter, and each of the box's own that has days and times or is off, "Plays on its schedule on this box", ticked unless the filter is turned off.

#### Scenario: the page offers turning GitHub filters off
- **WHEN** someone opens the page
- **THEN** each GitHub filter has the switch "Plays on its schedule on this box", ticked unless it is in `off` from `/api/filters`
- **AND** changing it posts the filter's name and the switch to `/api/github-filters`

#### Scenario: the page offers turning the box's own filters off
- **GIVEN** the box's own filters Cafe, off, and Late, on, both with days and times, and Party with none
- **WHEN** someone opens the page
- **THEN** Cafe has the switch, not ticked, Late has it ticked, and Party has none
- **AND** changing Cafe's keeps changes on the page that aren't saved yet

#### Scenario: the page keeps a filter off when it is edited
- **GIVEN** the page's editor open on Cafe, which is off
- **WHEN** its name and hours are changed, and it is done editing
- **THEN** the filter in the page's list is still off

#### Scenario: a switch changed during a save stays as it was left
- **GIVEN** a page saving its filters, with Late on
- **WHEN** Late is turned off before the save's answer arrives
- **THEN** the page still shows Late off once it has

#### Scenario: a filter renamed in a save the page has moved on from keeps its switch
- **GIVEN** a page saving Cafe, on, renamed `Old`, and `Cafe page`, off, renamed `Cafe`
- **WHEN** the list is reordered before the save's answer arrives, and saved again
- **THEN** `Old` is still on and `Cafe` still off
