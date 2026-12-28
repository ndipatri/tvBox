## MODIFIED Requirements

### Requirement: Items play in name order, round and round
A playlist's items SHALL play sorted by file name with numbers sorted as numbers (then by folder), round and round, and a playlist that comes back SHALL start again at the item it was on.

#### Scenario: a playlist plays its items in name order, round and round
- **GIVEN** `halloween/2-b.mp4`, `halloween/kid/10-c.mp4`, `halloween/a.mp4`, and `photos/00001-x.jpg` ticked in Halloween kid
- **AND** the playlist Halloween kid, with the folders `halloween` and `halloween-kid`
- **WHEN** Halloween kid plays eight items
- **THEN** they are `photos/00001-x.jpg`, `halloween/2-b.mp4`, `halloween/kid/10-c.mp4`, `halloween/a.mp4`, then the same four again

### Requirement: A playlist with nothing to show is black
When nothing a playlist holds is on the box, the screen SHALL be black and the box SHALL log once, not as an error, that there is nothing in it yet.

#### Scenario: a playlist with nothing in it shows black and says so once
- **GIVEN** the playlist Halloween kid, with the folders `halloween` and `halloween-kid`, and no such items
- **WHEN** Halloween kid tries to play twice
- **THEN** nothing plays
- **AND** `Nothing in Halloween kid yet. Showing black until something is.` is logged once, and no error is logged

### Requirement: A removed upload leaves the screen cleanly
When an upload is removed through the website while it is showing, the box SHALL take it out of mpv's playlist before the file is deleted, moving on to the next item if it was showing, and SHALL log no error for it.

#### Scenario: removing the upload on screen moves on to the next
- **GIVEN** the playlist Ours, with all uploads, playing `00001-a.jpg`, with `00002-b.mp4` and `00003-c.png` queued
- **WHEN** `00001-a.jpg` is removed through the website
- **THEN** mpv's playlist starts with `photos/00002-b.mp4`, playing, and no longer holds `00001-a.jpg`
- **AND** no `ERROR:` line is logged

#### Scenario: removing a queued upload takes it out of the queue
- **GIVEN** the playlist Ours, with all uploads, playing `00001-a.jpg`, with `00002-b.mp4` and `00003-c.png` queued
- **WHEN** `00002-b.mp4` is removed through the website
- **THEN** `photos/00001-a.jpg` is still playing, and mpv's playlist no longer holds `00002-b.mp4`
- **AND** no `ERROR:` line is logged

### Requirement: The box keeps its playlists, in order
The box's playlists SHALL be one list, in the order saved in `filters.json` in the video folder: its own playlists, and GitHub playlists, each either following GitHub (saved as a marker, `{"github": <name>}`, and taking GitHub's playlist of that name from `github-filters.json`) or edited on the box (saved in full with `"github": <name>`, and kept as saved whatever GitHub does). GitHub playlists not in the list SHALL come after it, in `github-filters.json`'s order. A marker whose GitHub playlist is gone SHALL be skipped; an edited GitHub playlist SHALL stay when GitHub drops it. Each playlist has a name, its items, its folders, what it leaves out, its websites and its schedule entries. A box's own playlist with a GitHub playlist's name, ignoring case, SHALL be left out and logged once. The website SHALL list the box's playlists in that one order, each GitHub one marked with its GitHub name, and as edited when it is the box's version, and GitHub's playlists as GitHub has them.

#### Scenario: the website lists the playlists
- **GIVEN** `filters.json` holding Late, then a marker for Thanksgiving, then Party, and `github-filters.json` holding Halloween kid, then Thanksgiving
- **WHEN** the website is asked for the playlists
- **THEN** it answers with the box's playlists Late, Thanksgiving (GitHub's, marked `github`, not edited), Party, then Halloween kid (GitHub's, marked), each with its folders and schedule entries
- **AND** with GitHub's playlists Halloween kid, then Thanksgiving, as GitHub has them

#### Scenario: custom playlists come before the GitHub playlists
- **GIVEN** the starting playlists from GitHub, and a custom playlist Party, with the folder `halloween`, on Oct 1–31 from 17:00 to 23:00
- **WHEN** the scheduler decides what to show at 6:00 PM on Oct 20, 2026
- **THEN** Party plays, with the status `Party (scheduled until 11:00 PM)`
- **AND** the box's playlists are, in order, Party, Halloween kid, Halloween grownup and Thanksgiving

#### Scenario: a custom playlist named like a GitHub playlist is left out and logged
- **GIVEN** the starting playlists from GitHub, and `filters.json` holding a custom playlist called `halloween KID` (the folder `x`, Jan 1–Dec 31), then Party
- **WHEN** the box reads the playlists twice
- **THEN** the custom playlists are just Party
- **AND** `ERROR: Ignoring playlist 1 (halloween KID): GitHub has a playlist called Halloween kid.` is logged once

#### Scenario: a GitHub playlist edited on a box keeps the box's version
- **GIVEN** the starting playlists from GitHub, and `filters.json` holding Christmas edited on the box: the folder `christmas`, Fridays in December, 17:00–23:00
- **WHEN** the box reads the playlists
- **THEN** Christmas is the box's version, marked as a GitHub playlist and edited, in the place of GitHub's
- **AND** it plays on Friday Dec 11, 2026 at 8 PM, but not on Monday Dec 7
- **AND** after GitHub's Christmas changes to Dec 15–31, the box's Christmas is still Fridays in December

#### Scenario: a GitHub playlist can sit anywhere in the box's order
- **GIVEN** the starting playlists from GitHub, and `filters.json` holding a marker for Thanksgiving, then Party (the folder `halloween`, Nov 1–30, 17:00–23:00)
- **WHEN** the scheduler decides what to show at 8 PM on Friday Nov 20, 2026
- **THEN** Thanksgiving plays
- **AND** the box's playlists are, in order, Thanksgiving, Party, Halloween kid, Halloween grownup and Christmas

#### Scenario: a new GitHub playlist arrives at the bottom
- **GIVEN** `filters.json` holding Party, then a marker for Christmas
- **AND** `github-filters.json` holding Halloween kid, Christmas, then Easter
- **WHEN** the box reads the playlists
- **THEN** they are, in order, Party, Christmas, Halloween kid, Easter

#### Scenario: a GitHub playlist GitHub drops leaves the box unless edited there
- **GIVEN** `filters.json` holding a marker for Easter, then Christmas edited on the box, then Party
- **AND** `github-filters.json` holding only Halloween kid
- **WHEN** the box reads the playlists
- **THEN** they are, in order, Christmas (the box's), Party, Halloween kid

### Requirement: Bad playlists in the playlists file are skipped
The box SHALL skip, and log once as an error naming why, any playlist or schedule entry in `filters.json` or `github-filters.json` it can't use, and play the rest. Missing or unreadable files SHALL mean no playlists from them; no playlists at all SHALL be logged once.

#### Scenario: a bad playlist in the playlists file is skipped and logged
- **GIVEN** `filters.json` holding a playlist with the folder `Fav Orites`, then Christmas
- **WHEN** the box reads the playlists twice
- **THEN** only Christmas is kept
- **AND** `ERROR: Ignoring playlist 1` is logged once, saying that is no folder

#### Scenario: no playlists file means no playlists
- **GIVEN** no `filters.json` and no `github-filters.json`
- **WHEN** the box reads the playlists twice
- **THEN** there are no playlists
- **AND** `No playlists on this box yet, so nothing is scheduled. Get the videos from GitHub, or add a playlist.` is logged once

### Requirement: The GitHub playlists are today's seasons
The repo's GitHub playlists (`playlists/filters.json`; "the starting playlists" in other scenarios) SHALL be Halloween kid and grownup at today's days and times, Thanksgiving on its days in the evening only, and Christmas every evening in December. The snowy village SHALL have its own folder, `christmas-village`, so a box can leave it out with a playlist of its own.

#### Scenario: the GitHub playlists are today's seasons
- **GIVEN** the repo's `playlists/filters.json`
- **WHEN** the box reads them
- **THEN** all four are usable, in this order:
  - Halloween kid: the folders `halloween`, `halloween-kid`; Oct 1–31, 05:00–07:00 and 17:00–19:30;
  - Halloween grownup: the folders `halloween`, `halloween-grownup`; Oct 1–31, 19:30–23:00;
  - Thanksgiving: the folder `thanksgiving`; Fridays and Saturdays from Nov 1 to `11-4thu`, plus `11-4thu-1` and `11-4thu`; 17:00–23:00
  - Christmas: the folders `christmas`, `christmas-village`; Dec 1–31, 17:00–23:00

#### Scenario: Christmas: every evening in December, 5 to 11 pm
- **GIVEN** the starting Christmas playlist
- **WHEN** the scheduler checks each day of December in 2026 and 2027, and Nov 30 and Jan 1
- **THEN** Christmas is scheduled at 8 PM on every December day, Dec 24 and 25 included
- **AND** not at 4 PM or 11:30 PM, and not on Nov 30 or Jan 1

#### Scenario: Christmas plays the village from its own folder
- **GIVEN** the starting playlists, `christmas/mochi.mp4` and `christmas/village/snow.mp4`
- **WHEN** Christmas plays three items
- **THEN** they are `christmas/mochi.mp4`, `christmas/village/snow.mp4`, then `christmas/mochi.mp4` again

#### Scenario: a box can leave the village out of Christmas
- **GIVEN** the starting playlists, `christmas/mochi.mp4`, `christmas/village/snow.mp4`, and the custom playlist Christmas no village (the folder `christmas`; Dec 1–31, 17:00–23:00)
- **WHEN** the scheduler checks Dec 10 at 8 PM, and Christmas no village plays two items
- **THEN** Christmas no village is scheduled
- **AND** both items are `christmas/mochi.mp4`

### Requirement: The website refuses a playlist it can't use
The website SHALL refuse a list with any playlist it can't use, naming the playlist and the problem and saving nothing: a bad, repeated or reserved name, a GitHub playlist's name on one of the box's own or another name on a GitHub one, a bad item or folder, or a bad day or time. This SHALL be reported before anything about the list being out of date. One the box has already that it can't use, sent by name alone, SHALL stay as it is.

#### Scenario: the website refuses a playlist it can't use
- **GIVEN** `filters.json` holding Late
- **WHEN** the website is asked, each time to save a list with one bad playlist:
  - one with no name;
  - one called `Black`;
  - two called `Kid` and `kid`;
  - one called `halloween KID` while GitHub has Halloween kid;
  - GitHub's Halloween kid called `Kid`;
  - one called `Kid (old)`;
  - one with the item `../status`;
  - one with an entry that has no days;
  - one with the folder `Fav Orites`;
  - one whose entry runs from `13-01`;
  - one whose times run from `25:00`
- **THEN** each request is refused with a message naming the playlist and what is wrong
- **AND** `filters.json` still holds only Late

#### Scenario: a playlist with a mistake in it doesn't stop the others being saved
- **GIVEN** `filters.json` holding Old, from when playlists named tags, with a mistake in them, and Family
- **WHEN** the two are saved by name in another order
- **THEN** they are in that order, and Old is as it was
- **AND** once Old is saved with a photo, it plays that

#### Scenario: a save can't take the place of a visitor's playlist
- **GIVEN** Family and the guest's playlist `Aunt Sue`
- **WHEN** a list with Family named `Aunt Sue`, and without the guest's, is saved
- **THEN** it is refused, saying that a visitor's playlist is called that, and nothing is saved

## ADDED Requirements

### Requirement: What is in a playlist changing while it plays
When a playlist is changed while it plays, by schedule or by hand, the box SHALL replace what is queued behind the item on screen with what the playlist now plays, continuing after that item. If the item on screen no longer belongs, the box SHALL move on at once, without going black, to the next item after it in name order, or else the first, logging no error.

#### Scenario: putting an item in the playlist that plays queues it in its place
- **GIVEN** Family playing `photos/00001-a.jpg`, with `photos/00003-c.jpg` queued
- **WHEN** `photos/00002-b.jpg` is put in Family
- **THEN** mpv's playlist is `photos/00001-a.jpg`, playing, then `photos/00002-b.jpg`, `photos/00003-c.jpg`

#### Scenario: taking out the item on screen moves on to the next item
- **GIVEN** Family playing `photos/00001-a.jpg`, with `photos/00002-b.jpg` and `photos/00003-c.jpg` queued
- **WHEN** `photos/00001-a.jpg` is taken out of Family
- **THEN** mpv's playlist is `photos/00002-b.jpg`, playing, then `photos/00003-c.jpg`, `photos/00002-b.jpg`
- **AND** no `ERROR:` line is logged

### Requirement: A playlist can be empty
A playlist with nothing in it SHALL be kept and saved like any other. When it has days and times, or is on all the time, the answer to the save SHALL say that the TV will be black then.

#### Scenario: an empty playlist is kept
- **WHEN** Family is saved with nothing in it, and the box reads the playlists
- **THEN** Family is there, and nothing is logged as an error
- **AND** saved with times, the answer says the TV will be black then

## REMOVED Requirements

### Requirement: Tags or playlists changing while a playlist plays
**Reason**: Tags are gone.
**Migration**: What is in a playlist changing while it plays.

### Requirement: A playlist shows what has any of its tags, except its except tags
**Reason**: Tags are gone.
**Migration**: `playlist-items`: A playlist plays what is in it.
