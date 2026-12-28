## MODIFIED Requirements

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

## ADDED Requirements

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

## REMOVED Requirements

### Requirement: An agent reads the playlists and every tag
**Reason**: Tags are gone.
**Migration**: An agent reads the playlists and what is in them.

### Requirement: An agent looks after the tags
**Reason**: Tags are gone.
**Migration**: Playlists are renamed with `save_playlist` and deleted with `remove_playlist`.

### Requirement: An agent looks after the uploads
**Reason**: Some of its scenarios are about tags, which are gone.
**Migration**: An agent lists and removes the uploads.

### Requirement: Files from a form become uploads
**Reason**: Some of its scenarios are about tags, which are gone.
**Migration**: Files from a form go on the box.
