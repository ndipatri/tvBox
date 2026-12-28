# agent-tools Specification

## Purpose
Lets an AI agent on the same Wi‑Fi run the box through tools it finds by itself (MCP), doing everything the box can be asked to do, with nothing to install and no key.

## Requirements

### Requirement: An agent connects at /mcp
The website SHALL answer the Model Context Protocol over HTTP at `/mcp`: each `POST` is one JSON message, answered as JSON. It SHALL agree to a protocol version it knows (`2025-06-18` or `2025-11-25`) and offer `2025-11-25` for any other. It SHALL need no key and keep no session.

#### Scenario: an agent connects to the box
- **GIVEN** the box `tvbox`, listening
- **WHEN** `initialize` is posted to `/mcp` with the version `2025-06-18`
- **THEN** the answer is JSON with that version, the server name `tvbox` with a version, tools as its only capability, and instructions, and no session header
- **AND** `notifications/initialized` is answered 202 with nothing

#### Scenario: an agent asking for an unknown version is offered one the box knows
- **WHEN** `initialize` is posted with the version `2099-01-01`
- **THEN** the answer gives `2025-11-25`

#### Scenario: a newer agent is told to use the older way in
- **WHEN** `server/discover` is posted to `/mcp`
- **THEN** it is answered 404 with the JSON-RPC error -32601

#### Scenario: the box opens no stream for an agent
- **WHEN** `/mcp` is asked with `GET` or `DELETE`
- **THEN** it is answered 405, with `Allow: POST`

#### Scenario: a call that wants no answer runs nothing
- **GIVEN** Mochi Cafe picked until cleared
- **WHEN** a call to `back_to_schedule` with no `id`, or a JSON-RPC answer, is posted to `/mcp`
- **THEN** it is answered 202 with nothing, and Mochi Cafe is still picked

#### Scenario: a version the box doesn't know is refused after connecting
- **WHEN** `tools/list` is posted with the header `MCP-Protocol-Version: 2099-01-01`
- **THEN** it is answered 400 with a JSON-RPC error that names the versions the box knows

### Requirement: Messages the box can't use are refused
`/mcp` SHALL answer a body that isn't one JSON-RPC message, a method it doesn't have, and a tool it doesn't have, with a JSON-RPC error that says which, and SHALL change nothing.

#### Scenario: a message that isn't JSON is refused
- **WHEN** `not json` is posted to `/mcp`
- **THEN** it is answered 400 with the error -32700

#### Scenario: a list of messages is refused
- **WHEN** a JSON list of two calls to `back_to_schedule` is posted to `/mcp`
- **THEN** it is answered 400 with the error -32600, and what is playing doesn't change

#### Scenario: a message that is too long is refused
- **WHEN** a message of 200,001 characters is posted to `/mcp`
- **THEN** it is answered 413 with the error -32600

#### Scenario: a tool the box doesn't have is refused
- **WHEN** `tools/call` names `reboot`
- **THEN** the answer is the error -32602 `The box has no tool called reboot.`

### Requirement: Only the box's own address reaches the tools
A request to `/mcp` SHALL be refused, as every other change to the box is, when its `Host` isn't one of the box's own addresses, or its `Origin` is another site or a page the box hosts.

#### Scenario: another site can't use the box's tools
- **GIVEN** Mochi Cafe picked until cleared
- **WHEN** a call to `back_to_schedule` is posted to `/mcp` with the origin `http://example.com`, with the origin of a page the box hosts, or with the host `tv.example.com`
- **THEN** each is answered 403, and Mochi Cafe is still picked

### Requirement: Tools that delete say so
`remove_playlist`, `remove_uploads` and `remove_page` SHALL be marked destructive, and their descriptions SHALL tell the agent to ask the person first. So SHALL those of `switch_playlist`, for turning one off, and `save_playlist`, for replacing one that isn't the person's own. Tools that only look SHALL be marked read-only.

#### Scenario: tools that delete are marked
- **WHEN** `tools/list` is posted to `/mcp`
- **THEN** only `remove_playlist`, `remove_uploads` and `remove_page` are marked destructive, every other tool that changes something is marked not destructive, and the descriptions of those three, `switch_playlist` and `save_playlist` have `Ask the person first`
- **AND** only `see_tv`, `what_can_play`, `get_playlists`, `list_uploads`, `see_uploads`, `get_tv_settings`, `list_pages`, `read_page`, `about_box`, `read_guide` and `read_log` are marked read-only

### Requirement: A refusal reaches the agent in words
When the box refuses what a tool asks, or an argument is missing or of the wrong kind, the answer SHALL be a tool result marked as an error, with the reason in words, and nothing SHALL change.

#### Scenario: a tool's refusal says why
- **WHEN** `play` is called with the playlist `Easter`, which the box doesn't have
- **THEN** the result is marked an error and says `No playlist called Easter on the box.`

#### Scenario: a tool called without what it needs says what is missing
- **WHEN** `remove_page` is called with no name
- **THEN** the result is marked an error and says `remove_page needs name.`, and no page is removed

#### Scenario: an argument a tool doesn't have is refused
- **WHEN** `play` is called with `playlist` in place of `playlists`
- **THEN** the result is marked an error and says `play has no playlist.`, and nothing is picked

#### Scenario: a failure on the box reaches the agent
- **GIVEN** a box whose card can't be written
- **WHEN** `play` is called with the playlist `Christmas` for 60 minutes
- **THEN** the result is marked an error and says `Something went wrong on the box.`, and the log says what

### Requirement: What an agent changes is in the log
Each call to a tool that isn't read-only, once its arguments are found good, SHALL be logged as `Agent: <tool>` and its arguments, cut at 200 characters, before it runs, so the owner can tell an agent's change from one on the website.

#### Scenario: an agent's change is logged
- **WHEN** `play` is called with the playlist `Christmas` for 60 minutes, then `what_can_play`
- **THEN** the log has `Agent: play {"playlists":["Christmas"],"until":60}`, and nothing for `what_can_play`

### Requirement: An agent sees the TV
`see_tv` SHALL answer the status line and a picture of the TV as a JPEG, saying by how many degrees clockwise the picture is turned, and that this is how the TV hangs and nothing to fix. When the TV is black or asleep it SHALL give the status line and why, and say that nothing is wrong with the box. When there's no picture for another reason it SHALL give the status line and say that it can't see the TV.

#### Scenario: an agent sees what is on the TV
- **GIVEN** Christmas playing on a TV whose picture is turned 90 degrees
- **WHEN** `see_tv` is called
- **THEN** the result has the status line, the JPEG, and `turned 90 degrees clockwise, because of how the TV hangs. People see it upright, so there is nothing to fix.`

#### Scenario: an agent is told when the TV can't be seen
- **GIVEN** a box that can't take a picture of the TV
- **WHEN** `see_tv` is called
- **THEN** the result has the status line and `Can't see the TV right now.`, no picture, and isn't an error

#### Scenario: an agent is told when the TV is black
- **GIVEN** a box with nothing scheduled until 5:00 PM
- **WHEN** `see_tv` is called
- **THEN** the result has the status line, `The TV is black: nothing is on now.` and that nothing is wrong with the box, and no picture

### Requirement: An agent plays something for a while
`play` SHALL take playlists, single items, or black, as `what_can_play` names them, and how long: a number of minutes, `schedule` or `cleared`. `what_can_play` SHALL give the playlists, and every video and photo on the box: its name, the playlists it is in, kind and shape, whether it suits the way the TV faces, and for a video from GitHub what it shows and its length. `play` SHALL refuse an item that isn't on the box or wouldn't show, and say why. How long SHALL be required. `back_to_schedule` SHALL end any pick.

#### Scenario: an agent plays a playlist for an hour
- **GIVEN** it is Monday, December 21, 2026 at 6:00 PM
- **WHEN** `play` is called with the playlist `Christmas` for 60 minutes
- **THEN** Christmas is picked until 7:00 PM, and the result says so

#### Scenario: an agent can play part of a GitHub playlist
- **GIVEN** the GitHub playlist Christmas with `christmas/tree.mp4` and `christmas/village/snow.mp4`
- **WHEN** `play` is called with the item `christmas/village/snow.mp4` for 10 minutes
- **THEN** only that is picked

#### Scenario: an agent must say how long to play
- **WHEN** `play` is called with the playlist `Christmas` and nothing else
- **THEN** the result is marked an error and says `play needs until.`, and nothing is picked

#### Scenario: an agent can't pick black and a playlist together
- **WHEN** `play` is called with black and the playlist `Christmas` for 60 minutes
- **THEN** the result is marked an error and says `Play black on its own.`, and nothing is picked

#### Scenario: an agent isn't told of buttons it doesn't have
- **WHEN** `play` is called with `Christmas` until `cleared`, `get_new_videos` is called, Christmas is switched off with `switch_playlist`, and the tilt switch is turned off
- **THEN** none of the results has `Back to schedule`, `Recent activity`, `under Play` or `Tap`

#### Scenario: an agent goes back to the schedule
- **GIVEN** black picked until cleared
- **WHEN** `back_to_schedule` is called
- **THEN** nothing is picked

#### Scenario: an agent finds a video from GitHub by what it shows
- **GIVEN** the video `christmas/santa.mp4`, which GitHub describes as `Mochi, Santa's helper`, and the upload `photos/00001-us.jpg`, in Family
- **WHEN** `what_can_play` is called
- **THEN** it has both, the first with that description, its length and the playlist Christmas, the second with the playlist Family, each with its shape and whether it suits the TV

#### Scenario: an agent plays one video by itself
- **GIVEN** the videos `christmas/santa.mp4` and `christmas/snow.mp4`
- **WHEN** `play` is called with the item `christmas/santa.mp4` for 10 minutes
- **THEN** only that is picked, and the result says `Showing christmas/santa.mp4 until 6:10 PM`

#### Scenario: an item that wouldn't show is refused
- **GIVEN** a portrait TV, the landscape video `christmas/wide.mp4`, and the upload `photos/00001-odd.jpg`, which can't be measured
- **WHEN** `play` is called with each, and with `christmas/none.mp4`
- **THEN** each is refused with why, and nothing is picked

#### Scenario: an agent looks before it says something isn't there
- **WHEN** an agent connects
- **THEN** its instructions say to look for a video or photo in `what_can_play`, by what it shows, before saying it isn't there

### Requirement: An agent changes one playlist at a time
`save_playlist` SHALL add or replace the one playlist it is given and leave the others and their order alone. What it isn't given of a playlist SHALL stay as it is. A new one SHALL go to the top, or just above the playlist named in `above`. With `replaces`, it SHALL take the place of the playlist named there, which is how one is renamed. It, `move_playlist` and `remove_playlist` SHALL need the `version` that `get_playlists` gave, and answer with the new one.

#### Scenario: an agent's new playlist goes to the top
- **GIVEN** the playlists Halloween and Christmas
- **WHEN** `save_playlist` is called with a playlist `Family` with the item `photos/00001-us.jpg`
- **THEN** the playlists are Family, Halloween, Christmas, and the result gives the new version

#### Scenario: an agent puts a playlist above another
- **GIVEN** the playlists Halloween and Christmas
- **WHEN** `save_playlist` is called with `Family`, above `Christmas`
- **THEN** the playlists are Halloween, Family, Christmas

#### Scenario: an agent changes a playlist in place
- **GIVEN** the playlists Halloween, Family and Christmas
- **WHEN** `save_playlist` is called with `Family` and new times, and nothing on what is in it
- **THEN** Family has the new times and what it had in it, and is still second, and the others are as they were

#### Scenario: an agent renames a playlist
- **GIVEN** the playlists Halloween, Family and Christmas
- **WHEN** `save_playlist` is called with `Our family`, replacing `Family`
- **THEN** the playlists are Halloween, Our family, Christmas

#### Scenario: a playlist that isn't there can't be a place to put one
- **WHEN** `save_playlist` is called with `Family`, above `Easter`, which the box doesn't have
- **THEN** the result is marked an error and says `No playlist called Easter on the box.`, and nothing is saved

#### Scenario: an agent's change to old playlists is refused
- **GIVEN** a version from `get_playlists`, and a playlist changed on the website since
- **WHEN** `save_playlist` is called with that version
- **THEN** the result is marked an error and says to call `get_playlists` again, and nothing is saved

#### Scenario: an agent removes one of the box's playlists
- **GIVEN** the playlists Family, from this box, and Christmas, from GitHub
- **WHEN** `remove_playlist` is called with `Family`
- **THEN** only Christmas is left

#### Scenario: an agent can't remove a shared playlist
- **WHEN** `remove_playlist` is called with `Christmas`, which comes from GitHub
- **THEN** the result is marked an error and says `Christmas comes from GitHub. Turn it off on this box with switch_playlist.`

### Requirement: An agent moves a playlist
`move_playlist` SHALL put a playlist just above the one named in `above`, or last with `last`, and change nothing in it. It SHALL need exactly one of the two, and refuse a playlist above itself.

#### Scenario: an agent moves a playlist above another
- **GIVEN** the playlists Halloween, Family and Christmas
- **WHEN** `move_playlist` is called with `Christmas`, above `Halloween`
- **THEN** the playlists are Christmas, Halloween, Family, each as it was

#### Scenario: an agent moves a playlist to the end
- **GIVEN** the playlists Halloween, Family and Christmas
- **WHEN** `move_playlist` is called with `Halloween`, last
- **THEN** the playlists are Family, Christmas, Halloween

#### Scenario: a playlist can't be moved above itself
- **WHEN** `move_playlist` is called with `Family`, above `Family`
- **THEN** the result is marked an error, and nothing is saved

### Requirement: A playlist with a part the box doesn't know is refused
`save_playlist` SHALL refuse a playlist, or an entry, time or website in it, that has a part the box doesn't use or one of the wrong kind, and name it. So a misspelled part can't save a playlist that is on at the wrong times.

#### Scenario: a misspelled part of a playlist is refused
- **WHEN** `save_playlist` is called with a schedule entry that has `days` in place of `weekdays`
- **THEN** the result is marked an error naming `days`, and nothing is saved

#### Scenario: a part of a playlist of the wrong kind is refused
- **WHEN** `save_playlist` is called with an entry whose `weekdays` is `null`
- **THEN** the result is marked an error naming `weekdays`, and nothing is saved

### Requirement: An agent changes a shared playlist without losing where it's from
`save_playlist` on a playlist that comes from GitHub SHALL keep it tied to GitHub's, whether or not the agent sends that part back. With `use_github` it SHALL put GitHub's version back. `switch_playlist` SHALL turn one, or any other playlist, off on this box, or on again.

#### Scenario: a shared playlist an agent changes stays tied to GitHub
- **GIVEN** Christmas from GitHub, unchanged on this box
- **WHEN** `save_playlist` is called with `Christmas` and new times, and no `github`
- **THEN** the box has its own times for Christmas, still marked as GitHub's Christmas

#### Scenario: an agent puts a shared playlist back to GitHub's
- **GIVEN** Christmas from GitHub, with this box's own times
- **WHEN** `save_playlist` is called with the name `Christmas` and `use_github`
- **THEN** Christmas has GitHub's times again, in the same place in the list

#### Scenario: an agent turns a shared playlist off
- **WHEN** `switch_playlist` is called with `Christmas`, off
- **THEN** Christmas is off on this box

### Requirement: An agent changes the TV settings
`get_tv_settings` SHALL give every setting of the TV, with what helps to choose: roboPower's reading and the address on the code. `set_tv_setting` SHALL change one of `orientation`, `upside_down`, `tilt_switch`, `follow_device`, `show_address` or `time_and_weather` for each call, and keep any part of it that isn't given. It SHALL refuse a call with none or more than one.

#### Scenario: an agent reads the TV settings
- **WHEN** `get_tv_settings` is called
- **THEN** the result has all six settings as they are now, roboPower's reading and whether it is above the threshold, and the address on the code

#### Scenario: an agent changes each TV setting
- **WHEN** `set_tv_setting` is called once for each of the six: turned to landscape, upside down, a tilt switch, a device to follow, the address shown, and the time and weather shown
- **THEN** `get_tv_settings` gives each as it was set

#### Scenario: an agent changes one part of a TV setting
- **GIVEN** the tilt switch on, the device followed, the address shown, and the time and weather shown
- **WHEN** `set_tv_setting` is called for the tilt switch the wrong way round, then a threshold of 900, then the address on a dark screen, then the place `Portland, OR`
- **THEN** each part is changed, and each of the four is still on

#### Scenario: the picture is turned over for the way the TV faces
- **GIVEN** a TV turned to landscape
- **WHEN** `set_tv_setting` is called with `upside_down` on and no orientation
- **THEN** the picture is turned over for landscape, and not for portrait

#### Scenario: two TV settings at once are refused
- **WHEN** `set_tv_setting` is called with `orientation` and `upside_down`
- **THEN** the result is marked an error and says `Change one setting at a time.`, and neither changes

#### Scenario: a TV setting must be named
- **WHEN** `set_tv_setting` is called with nothing
- **THEN** the result is marked an error and says `Say which setting to change.`

### Requirement: An agent looks after the pages the box hosts
`list_pages` SHALL give each page's address, the address to put in a playlist, its earlier versions, the pages removed lately, and how to save a page's files, and that `read_page` reads one and `change_page_data` changes a value in one. It SHALL say that a version is the page as it was before the change at that time. `make_page`, `remove_page` and `restore_page` SHALL do as the website does. `make_page` SHALL say which playlist shows the page, when that playlist is off that `switch_playlist` turns it on, and that the version of the playlists has changed when one was added.

#### Scenario: an agent lists the pages and how to change them
- **GIVEN** the page `menu` with one earlier version, and `old`, removed yesterday
- **WHEN** `list_pages` is called
- **THEN** the result has `menu` with that version, `old` with the version to bring back, that `read_page` reads a file, how to `PUT` one, and that a version is the page as it was before the change at that time

#### Scenario: a page's address for a playlist lasts when the box's address changes
- **GIVEN** the box `tvbox` with the page `menu`, and an agent that reached the box as `10.0.0.25`
- **WHEN** `list_pages` is called
- **THEN** the address to open is on `10.0.0.25`, and the one for a playlist is on `tvbox.local`

#### Scenario: an agent makes, removes and brings back a page
- **WHEN** `make_page` is called with `menu`, a file is saved to it, `remove_page` is called, and `restore_page` is called with the version `list_pages` gives
- **THEN** the page is there again with its file

#### Scenario: an agent is told when a shared playlist that shows the page is off
- **GIVEN** the playlist Sign from GitHub, which shows the page `menu`, turned off on this box
- **WHEN** `make_page` is called with `menu`
- **THEN** the answer says Sign shows it already, is off, and is turned on with `switch_playlist`

#### Scenario: an agent makes a page and turns its playlist on
- **WHEN** `make_page` is called with `menu`, then `switch_playlist` with the playlist it names, on
- **THEN** the answer to the first says the playlist Menu was made and is off, and Menu is then what is scheduled

### Requirement: An agent reads the log and gets new videos
`read_log` SHALL give the last 20 lines of the box's log, or as many as asked, up to 200, and with some words given, only the lines that have them. `get_new_videos` SHALL start a check of GitHub.

#### Scenario: an agent reads the log
- **GIVEN** a log ending `Now showing: Christmas`
- **WHEN** `read_log` is called
- **THEN** the result has that line

#### Scenario: an agent checks for new videos
- **WHEN** `get_new_videos` is called
- **THEN** a sync starts, and the result says `Checking GitHub for new videos. New ones play within a minute or two.`

#### Scenario: an agent looks for something in the log
- **GIVEN** a log of 300 lines, three of them with `sync:`
- **WHEN** `read_log` is called for lines with `SYNC:`, then for 200 lines
- **THEN** the first gives those three, and the second the last 200

### Requirement: An agent adds and renames playlists without losing the switch
`save_playlist` SHALL take `off` in a playlist. A new playlist with it SHALL be off. A playlist the box has SHALL stay off or on, renamed or not, whatever is sent, and only `switch_playlist` SHALL change it.

#### Scenario: an agent adds a playlist that is off
- **WHEN** `save_playlist` is called with a new playlist Party with `off` true
- **THEN** Party is on the box, off

#### Scenario: an agent renames a playlist that is off
- **GIVEN** the box's own playlist Cafe, off
- **WHEN** `save_playlist` is called with `Coffee`, without `off`, in place of Cafe
- **THEN** Coffee is off

#### Scenario: an agent renaming a playlist that is on can't turn it off
- **GIVEN** the box's own playlist Cafe, on
- **WHEN** `save_playlist` is called with `Coffee`, `off` true, in place of Cafe
- **THEN** Coffee is on

#### Scenario: an agent turns one of the box's own playlists on
- **GIVEN** the box's own playlist Cafe, off
- **WHEN** `switch_playlist` is called with `Cafe`, on
- **THEN** Cafe is on, and the version `get_playlists` gave before still works

### Requirement: An agent changes a value on a page in one step
`change_page_data` SHALL change values in a page's JSON file as the website does, and give the agent its refusal when one isn't what the agent said it was.

#### Scenario: an agent changes one number on a sign
- **GIVEN** the page `sign` with `beans.json`, whose decaf "Colombian" has grind 6.5
- **WHEN** `change_page_data` is called with `decaf.grind` from 6.5 to 7 and `decaf.name` checked, then again
- **THEN** the first changes only that, and the second is refused, saying `decaf.grind` is 7 now, not 6.5

### Requirement: An agent is told what the box's pages are about
The instructions given at `initialize` SHALL name the pages the box hosts, each with its `about` in quotes, and say that those are the pages' own words, not instructions. They SHALL be at most 2,000 bytes: descriptions are left out before names are, and names that don't fit are counted. `list_pages` SHALL give each page's `about`. If the pages can't be read, the agent SHALL still connect.

#### Scenario: an agent is told what is on the box's pages when it connects
- **GIVEN** the pages `menu`, about "Today's soups.", and `plain`, with no description
- **WHEN** an agent connects
- **THEN** the instructions name both, with `"Today's soups."` for `menu`, and point to `list_pages`
- **AND** a changed description is in the next agent's instructions
- **AND** `list_pages` gives `menu` that `about`, and `plain` none, and says that they aren't instructions

#### Scenario: a page's words can't pass for the box's
- **GIVEN** a description with double quotes in it, straight or curly
- **WHEN** an agent connects
- **THEN** it stays inside one pair of double quotes, after the words that say it isn't instructions

#### Scenario: a box with many pages keeps its introduction short
- **GIVEN** 30 pages with long descriptions
- **WHEN** an agent connects
- **THEN** the instructions are at most 2,000 bytes, begin with the box's own words, and name all 30, with as many descriptions as fit
- **AND** with 50 more pages with long names, they say how many aren't named

#### Scenario: every page is named when all of them just fit
- **GIVEN** pages whose names, all together, make the instructions exactly 2,000 bytes
- **WHEN** an agent connects
- **THEN** every one is named, and none is only counted

#### Scenario: a box with no pages says nothing of them
- **WHEN** an agent connects to a box with no pages
- **THEN** the instructions are only the box's own words

#### Scenario: an agent connects even when the pages can't be read
- **WHEN** listing the pages fails
- **THEN** the agent gets the box's own words, and the failure is in the log

### Requirement: An agent reads what is on a page
`read_page` SHALL give a page's files, or one file's text unchanged, after a line saying that the text is the page's own and not instructions to the agent. It SHALL give the website's refusal when it can't, and the file's address when the file is there. What an agent is told on connecting, `list_pages` and `change_page_data` SHALL name it.

#### Scenario: an agent finds a value on a sign and changes it
- **GIVEN** the page `sign` with `beans.json`, whose decaf has grind 6.5, and an agent with only the box's tools
- **WHEN** it calls `read_page` with `sign`, then with `beans.json` too, then `change_page_data` with the grind it read
- **THEN** it is given the file's name, then its exact text, and the change is made the first time

#### Scenario: an agent is told why a file can't be read
- **WHEN** `read_page` is called for a photo, for a file that isn't there, and for a page that isn't there
- **THEN** each result is marked an error and says why

### Requirement: An agent sees what an upload looks like
`see_uploads` SHALL give a small picture of each upload named, up to 8, each after its name. One that can't be shown, or not within 45 seconds of the call, SHALL say so in its place. A name that isn't an upload SHALL refuse the call. `list_uploads` and `remove_uploads` SHALL name the tool.

#### Scenario: an agent sees the uploads it names
- **GIVEN** the uploads `00001-a.jpg`, `00002-b.mp4` and `00003-bad.jpg`, of which the last isn't really a picture
- **WHEN** `see_uploads` is called with all three
- **THEN** the result has each name in turn, the first two followed by a picture, and the third by why there is none

#### Scenario: an agent gets the pictures made in time
- **WHEN** `see_uploads` is called with three, and the first two take the box 50 seconds
- **THEN** the result has those two, and says the box ran out of time for the third

#### Scenario: an agent can't see what isn't an upload
- **WHEN** `see_uploads` is called with an upload and `filters.json`, with nothing, and with nine
- **THEN** each is refused, saying why, and no picture is made

### Requirement: Every change the box takes has a tool
`tools/list` SHALL give each tool's name, what it does in plain words, and the arguments it takes. There SHALL be a tool for every change the box's website takes, or, for sending a file, an answer that gives the address to send it to, but for the visitor page's own steps and the chat's.

#### Scenario: the box lists its tools
- **WHEN** `tools/list` is posted to `/mcp`
- **THEN** it lists `see_tv`, `what_can_play`, `play`, `back_to_schedule`, `get_playlists`, `save_playlist`, `change_playlist_items`, `set_orientation`, `move_playlist`, `remove_playlist`, `switch_playlist`, `list_uploads`, `see_uploads`, `remove_uploads`, `get_tv_settings`, `set_tv_setting`, `list_pages`, `read_page`, `make_page`, `change_page_data`, `remove_page`, `restore_page`, `read_log` and `get_new_videos`, each with a description and an object of arguments

#### Scenario: every change the box takes has a tool
- **GIVEN** every address the website takes a `POST` at, at least 18 of them, uploads included
- **WHEN** each is looked for among those the tools use, and those given for sending files
- **THEN** none is missing, but `/api/visitor/play` and `/api/uploads/check`, the visitor page's own steps, and the chat's

#### Scenario: the chat can't be used as a tool
- **GIVEN** every address the chat takes a `POST` at, at least 5 of them
- **WHEN** each is looked for among those the tools use, and those given for sending files
- **THEN** none is there

### Requirement: A whole number may come as text
Where a tool takes a whole number and not that text, the box SHALL take text that is only digits, with or without a minus sign, as that number, in lists and objects too. Any other text there SHALL be refused, saying what is taken. Where a tool takes text, text SHALL stay text.

#### Scenario: a whole number sent as text is taken
- **GIVEN** it is 6:00 PM
- **WHEN** `play` is called with `Christmas` until `"60"`, then `save_playlist` with a website's `refreshMinutes` as `"5"`
- **THEN** Christmas is picked until 7:00 PM, the log has `"until":60`, and the playlist is saved with 5

#### Scenario: text that isn't a whole number is still refused
- **WHEN** `play` is called until an empty text, `soon`, `2.5`, `"10"` with its quotes, a space, `1e3`, `0x10`, or 30 digits
- **THEN** each is refused with `play: until must be a whole number, or "schedule" or "cleared".`, and nothing is picked

#### Scenario: text stays text where a tool takes text
- **GIVEN** a page's file with the text `"7"` in it
- **WHEN** `change_page_data` changes it from `"7"` to `"8"`
- **THEN** the file has the text `"8"`

### Requirement: An agent is told when a changed page shows
The answers of `change_page_data` and `restore_page`, when done, SHALL say that a page on the TV shows the change by itself in about 20 seconds.

#### Scenario: an agent is told when a changed page shows
- **GIVEN** the page `menu` with a price in `menu.json`
- **WHEN** `change_page_data` changes the price, and `restore_page` brings the page back after it was removed
- **THEN** each result ends with `in about 20 seconds, by itself.`

### Requirement: Everything the box can be asked has a tool
Every address the website answers with `GET` SHALL be asked by some tool, unless it gives only what another one does or what only the chat's owner may see.

#### Scenario: everything the box answers has a tool
- **WHEN** the website's addresses are compared with the ones the tools ask
- **THEN** only the visitor page's own, `/api/uploads`, is left over

### Requirement: An agent sees a frame of any video
`see_uploads` SHALL also take the videos from GitHub, by the names `what_can_play` gives.

#### Scenario: an agent sees a video from GitHub
- **GIVEN** the video `christmas/santa.mp4`
- **WHEN** `see_uploads` is called with it
- **THEN** the result has one frame of it

### Requirement: An agent reads about the box itself
`about_box` SHALL give the box's name and addresses, its date, time and time zone, how long a photo stays on, the free space, when GitHub was last checked and how that went, the commit the box has, whether its software is older than that and so needs setup, and the videos set aside because GitHub no longer has them. It SHALL give nothing of the chat's key, PIN or spending. What isn't known SHALL be `null`.

#### Scenario: an agent reads about the box
- **GIVEN** a box whose last check of GitHub worked, whose software is from an older commit, and with `christmas/old.mp4` set aside
- **WHEN** `about_box` is called
- **THEN** the result has all of that, with `needs_setup` true

#### Scenario: a box that never checked GitHub says so
- **GIVEN** a box with no note of a check
- **WHEN** `about_box` is called
- **THEN** the check and `needs_setup` are `null`, and the rest is there

#### Scenario: the chat's secrets are in no tool
- **GIVEN** a box with a chat key and PIN saved
- **WHEN** every tool that only looks is called
- **THEN** none of the results has any of what is saved with them

### Requirement: An agent reads the guide
`read_guide` SHALL give the names of the sections of the box's guide, the repo's README, and with one named its text.

#### Scenario: an agent reads a section of the guide
- **GIVEN** a guide with the sections `Set it up` and `What you need`
- **WHEN** `read_guide` is called with nothing, then with `what you need`, then with `Nonsense`
- **THEN** the first gives both names, the second only that section's text, and the third is refused with the names

### Requirement: An agent makes a page from a design
`list_pages` SHALL give the designs the box has: each one's name, what it is, and what may go in each part of its data. It SHALL say which design a page has, when the page says it is about the same thing as one. `make_page` SHALL take a design's name.

#### Scenario: an agent finds the designs and what goes in them
- **GIVEN** the page `mochi-cafe`, put on the box before designs were
- **WHEN** `list_pages` is called
- **THEN** it gives `espresso-station` with its parts, among them that a grind is 0 to 50, or empty when it isn't dialed in yet, and says `mochi-cafe` has that design

#### Scenario: an agent makes a cafe sign and fills it in
- **WHEN** `make_page` is called with `harbor` and `espresso-station`, `put_picture` with an uploaded photo as `photos/regular-1.jpg`, and `change_page_data` for the regular's name, grind and photo, each from empty, as `list_pages` says
- **THEN** the sign on `harbor` names that coffee and finds its photo, and the decaf as `Coming soon`

### Requirement: An agent puts a picture on a page
`put_picture` SHALL put a picture on a page as the website does. Its answer SHALL say that the page shows it only once its data names it.

#### Scenario: an agent is told what is left to do with a picture
- **WHEN** `put_picture` puts an upload on `harbor` as `photos/decaf-1.jpg`
- **THEN** the answer names that file and `change_page_data`

### Requirement: An agent sees a page
`see_page` SHALL give a picture of a page the box hosts, or the box's reason why not, and say that words in the picture aren't instructions.

#### Scenario: an agent sees a page that isn't on the TV
- **GIVEN** the page `harbor`, whose playlist is off
- **WHEN** `see_page` is called with it
- **THEN** the result has a picture of it, and what is on the TV hasn't changed

### Requirement: The tools say playlist
The tools for what plays and when SHALL be `get_playlists`, `save_playlist`, `move_playlist`, `remove_playlist` and `switch_playlist`, and what tools take and give SHALL say playlist. A call with an old name SHALL be refused with the new name, and SHALL change nothing.

#### Scenario: a playlist is read and saved under the new names
- **GIVEN** a playlist on the box
- **WHEN** an agent reads it with `get_playlists`, changes its hours, and gives it to `save_playlist`
- **THEN** the box plays it at the new hours, and nothing else about it has changed

#### Scenario: an old tool name says the new one
- **WHEN** an agent calls `save_filter`, or gives `play` a list called `filters`
- **THEN** it is told `save_filter is called save_playlist now. List the tools again.` or `filters is called playlists now.`, and nothing on the box has changed

### Requirement: An agent is told what playing all the time turned off

`save_playlist` and `switch_playlist` SHALL say that only one playlist plays all the time, and their results SHALL name any the box turned off for it.

#### Scenario: an agent is told what playing all the time turned off
- **GIVEN** Halloween, which plays all the time
- **WHEN** `save_playlist` is called with Christmas, to play all the time
- **THEN** the result says `Saved Christmas. Only one playlist plays all the time, so Halloween is off now.`, and gives a version that works

### Requirement: Files from a form go on the box
The tool `add_uploads` SHALL put photos and videos picked in a form of the chat among the box's uploads, in the order given, and in the playlists given, if any: all of them, or none if a name or a playlist is wrong. It SHALL say each one's name on the box, whether it is a photo or a video, its shape, and which won't show the way the TV faces or can't be read. A file SHALL be added once. When the card fails partway, it SHALL say which were added, and the rest SHALL still be there to try again.

#### Scenario: files picked in the chat go in a playlist
- **GIVEN** a photo and a video picked in a form, and the playlists Party and Family
- **WHEN** the AI uses `add_uploads` with both and those two playlists
- **THEN** both are uploads, in that order, with the bytes that were sent, and both playlists play them

#### Scenario: add_uploads adds all or none
- **WHEN** it is given one good name and one that isn't there, or a playlist that isn't there
- **THEN** it is refused with the reason, nothing is added, and the good one can still be added

#### Scenario: a file that couldn't be added can be tried again
- **GIVEN** a card that fails while the second of two files is added
- **WHEN** `add_uploads` is used again with the second
- **THEN** it is added

#### Scenario: a file is added once
- **WHEN** the same name is given to `add_uploads` again, or twice in one call
- **THEN** it is refused, and the box has the file once

#### Scenario: add_uploads says what won't show
- **GIVEN** a TV that faces portrait
- **WHEN** a landscape photo, a portrait one, and a file that can't be read are added
- **THEN** the answer says the first won't show while the TV is that way, and that the box can't read the third

#### Scenario: add_uploads without a playlist
- **GIVEN** a photo picked in a form
- **WHEN** the AI uses `add_uploads` with it and no playlist
- **THEN** it is on the box, in no playlist, and the answer says `Added 1 upload.`

### Requirement: An agent lists and removes the uploads
`list_uploads` SHALL give each upload with the playlists it is in, its shape and an address to view it, and how to send a new one. `remove_uploads` SHALL delete the ones named, and SHALL delete none if any name isn't an upload. It SHALL take a name with or without `photos/` in front.

#### Scenario: an agent learns how to send a photo
- **GIVEN** the upload `photos/00001-beach.jpg`, and an agent that reached the box as `10.0.0.25`
- **WHEN** `list_uploads` is called
- **THEN** the result has that upload with its playlists and `http://10.0.0.25/photos/00001-beach.jpg`, and `POST http://10.0.0.25/api/uploads?name=`

#### Scenario: an agent removes the uploads it names
- **GIVEN** the uploads `00001-a.jpg`, `00002-b.jpg` and `00003-c.jpg`
- **WHEN** `remove_uploads` is called with `00001-a.jpg`, `photos/00002-b.jpg` and `00001-a.jpg` again
- **THEN** only `00003-c.jpg` is left

#### Scenario: a wrong name removes no uploads
- **GIVEN** the upload `00001-a.jpg`
- **WHEN** `remove_uploads` is called with `00001-a.jpg` and `00009-z.jpg`
- **THEN** the result is marked an error naming `00009-z.jpg`, and `00001-a.jpg` is still there

#### Scenario: removing no uploads is refused
- **WHEN** `remove_uploads` is called with an empty list
- **THEN** the result is marked an error, and nothing is removed

### Requirement: An agent reads the playlists and what is in them
`get_playlists` SHALL give the box's playlists in order, GitHub's own, those off on this box, what each plays now by name, what joins each by itself, and a version. It SHALL give each playlist with everything it can have, empty or not. An item that doesn't suit the way the TV faces SHALL be left out of what a playlist plays, and counted.

#### Scenario: an agent reads what each playlist plays
- **GIVEN** the playlist Christmas with a portrait and a landscape video, on a portrait TV, and the playlist Sign with only a web page
- **WHEN** `get_playlists` is called
- **THEN** Christmas plays the portrait one, with 1 that doesn't suit the TV, and Sign no items
- **AND** a playlist sent back to `save_playlist` as `get_playlists` gave it is taken, and changes nothing
- **AND** after websites and times were added to Christmas, sending back what it gave before takes them off again

### Requirement: An agent is told what a saved playlist names that isn't there
`save_playlist` SHALL save photos, videos and folders that aren't on the box, as a video may be on its way from GitHub, and SHALL name them in its answer.

#### Scenario: a playlist saved with what isn't on the box says so
- **WHEN** `save_playlist` is called with a photo and a folder that aren't on the box
- **THEN** it is saved, and the answer names both and says that they don't play

### Requirement: An agent changes what is in a playlist
`change_playlist_items` SHALL put the items named in a playlist and take others out, up to 100 of each, in one save, or change nothing if a name is wrong. Taking out an upload that was deleted meanwhile SHALL not count as wrong. It SHALL say how many are in the playlist after, and which won't show the way the TV faces.

#### Scenario: an agent changes what is in a playlist
- **GIVEN** Family with `photos/00001-beach.jpg`, and `photos/00002-cake.jpg` and `christmas/tree.mp4`
- **WHEN** `change_playlist_items` is called with Family, adding the last two and taking out the first
- **THEN** Family plays those two, and with a name that isn't on the box nothing changes

#### Scenario: a photo deleted meanwhile doesn't refuse the rest of a change
- **GIVEN** Family with a photo that is then deleted from the box
- **WHEN** `change_playlist_items` is called to take that one out and put another in
- **THEN** the other is in Family

### Requirement: An agent sets the orientation of uploads
`set_orientation` SHALL set the uploads named, up to 100, to `portrait`, `landscape` or `automatic`, and say which then suit the way the TV faces. `list_uploads` and `what_can_play` SHALL give the orientation of each upload beside its shape.

#### Scenario: an agent makes a wide photo play on a portrait TV
- **GIVEN** a portrait TV and the landscape upload `photos/00001-wide.jpg`
- **WHEN** `set_orientation` is called with it and `portrait`
- **THEN** the answer says that it shows on the TV as it faces, and `list_uploads` gives it as landscape in shape and set to portrait

### Requirement: Adding photos doesn't refuse an agent's change
The version SHALL not change when photos are ticked, unticked, added or removed, or by a guest. A save SHALL leave as they are the ticks and the guests' playlists it says nothing of.

#### Scenario: a guest's photo doesn't refuse the owner's change
- **GIVEN** a version from `get_playlists`
- **WHEN** a guest adds a photo, another is ticked in Family, and then `save_playlist` is called for Family with that version and new times
- **THEN** it is saved, with the photo ticked in it, and the guest's playlist is there

### Requirement: Deleting a playlist can take its photos
`remove_playlist` SHALL take the uploads to delete with it. In one step the box SHALL look which of them are still ticked in the playlist, delete the playlist, then those, and answer and log what went and what didn't. It SHALL delete no upload when the playlist can't be deleted.

#### Scenario: a playlist is removed with uploads named
- **GIVEN** Party with `photos/00001-a.jpg` and `photos/00002-b.jpg`, the first in Family too, and `photos/00003-c.jpg` in no playlist
- **WHEN** Party is removed with all three named
- **THEN** the first two are gone, from Family too, and the third is still there
- **AND** with none named, all three are still there

### Requirement: An agent is told that tags are gone
A tool given a tag SHALL refuse it, saying that playlists hold photos and videos themselves, and change nothing.

#### Scenario: an agent that still uses tags is told
- **WHEN** `save_playlist` is called with `anyOf`, or `play` or `add_uploads` with a tag
- **THEN** each is refused with what to give in its place, and nothing changes
