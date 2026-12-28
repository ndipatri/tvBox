# playlists Specification

## Purpose
Decides what a playlist shows (every item with any of its tags and none of its except tags) and in what order, and which playlists a box has: the GitHub playlists every box shares, and its own custom ones, changed through the box's website address or tools; and what happens on screen when tags or playlists change.

## Requirements

### Requirement: Items play in name order, round and round
A playlist's items SHALL play sorted by file name with numbers sorted as numbers (then by folder), round and round, and a playlist that comes back SHALL start again at the item it was on.

#### Scenario: a playlist plays its items in name order, round and round
- **GIVEN** `halloween/2-b.mp4`, `halloween/kid/10-c.mp4`, `halloween/a.mp4`, and `photos/00001-x.jpg` with the box tag `halloween`
- **AND** the playlist Halloween kid, any of `halloween` and `halloween-kid`
- **WHEN** Halloween kid plays eight items
- **THEN** they are `photos/00001-x.jpg`, `halloween/2-b.mp4`, `halloween/kid/10-c.mp4`, `halloween/a.mp4`, then the same four again

### Requirement: A playlist with nothing to show is black
When a playlist's tags match no item, the screen SHALL be black and the box SHALL log once, not as an error, that nothing has those tags yet.

#### Scenario: a playlist with nothing in it shows black and says so once
- **GIVEN** the playlist Halloween kid, any of `halloween` and `halloween-kid`, and no such items
- **WHEN** Halloween kid tries to play twice
- **THEN** nothing plays
- **AND** `Nothing in Halloween kid yet (any of halloween, halloween-kid). Showing black until something is tagged.` is logged once, and no error is logged

### Requirement: Tags or playlists changing while a playlist plays
When tags or the playlists are saved while a playlist or chosen tags play, the box SHALL replace what is queued behind the item on screen with that playlist's items as they now are, continuing after that item. If the item on screen no longer belongs, the box SHALL move on at once, without going black, to the next item after it in name order, or else the first, logging no error.

#### Scenario: tagging an item while its playlist plays queues it in its place
- **GIVEN** the tag `favorites` playing `photos/00001-a.jpg`, with `photos/00003-c.jpg` queued, all tagged `favorites`
- **WHEN** `photos/00002-b.jpg` is tagged `favorites`
- **THEN** mpv's playlist is `photos/00001-a.jpg`, playing, then `photos/00002-b.jpg`, `photos/00003-c.jpg`

#### Scenario: untagging the item on screen moves on to the next item
- **GIVEN** the tag `favorites` playing `photos/00001-a.jpg`, with `photos/00002-b.jpg` and `photos/00003-c.jpg` queued, all tagged `favorites`
- **WHEN** `favorites` is taken off `photos/00001-a.jpg`
- **THEN** mpv's playlist is `photos/00002-b.jpg`, playing, then `photos/00003-c.jpg`, `photos/00002-b.jpg`
- **AND** no `ERROR:` line is logged

### Requirement: A removed upload leaves the screen cleanly
When an upload is removed through the website while it is showing, the box SHALL take it out of mpv's playlist before the file is deleted, moving on to the next item if it was showing, and SHALL log no error for it.

#### Scenario: removing the upload on screen moves on to the next
- **GIVEN** the tag `upload` playing `00001-a.jpg`, with `00002-b.mp4` and `00003-c.png` queued
- **WHEN** `00001-a.jpg` is removed through the website
- **THEN** mpv's playlist starts with `photos/00002-b.mp4`, playing, and no longer holds `00001-a.jpg`
- **AND** no `ERROR:` line is logged

#### Scenario: removing a queued upload takes it out of the queue
- **GIVEN** the tag `upload` playing `00001-a.jpg`, with `00002-b.mp4` and `00003-c.png` queued
- **WHEN** `00002-b.mp4` is removed through the website
- **THEN** `photos/00001-a.jpg` is still playing, and mpv's playlist no longer holds `00002-b.mp4`
- **AND** no `ERROR:` line is logged

### Requirement: The box keeps its playlists, in order
The box's playlists SHALL be one list, in the order saved in `filters.json` in the video folder: its own playlists, and GitHub playlists, each either following GitHub (saved as a marker, `{"github": <name>}`, and taking GitHub's playlist of that name from `github-filters.json`) or edited on the box (saved in full with `"github": <name>`, and kept as saved whatever GitHub does). GitHub playlists not in the list SHALL come after it, in `github-filters.json`'s order. A marker whose GitHub playlist is gone SHALL be skipped; an edited GitHub playlist SHALL stay when GitHub drops it. Each playlist has a name, its "any of" tags, its "except" tags and its schedule entries. A box's own playlist with a GitHub playlist's name, ignoring case, SHALL be left out and logged once. The website SHALL list the box's playlists in that one order, each GitHub one marked with its GitHub name, and as edited when it is the box's version, and GitHub's playlists as GitHub has them.

#### Scenario: the website lists the playlists
- **GIVEN** `filters.json` holding Late, then a marker for Thanksgiving, then Party, and `github-filters.json` holding Halloween kid, then Thanksgiving
- **WHEN** the website is asked for the playlists
- **THEN** it answers with the box's playlists Late, Thanksgiving (GitHub's, marked `github`, not edited), Party, then Halloween kid (GitHub's, marked), each with its tags and schedule entries
- **AND** with GitHub's playlists Halloween kid, then Thanksgiving, as GitHub has them

#### Scenario: custom playlists come before the GitHub playlists
- **GIVEN** the starting playlists from GitHub, and a custom playlist Party, any of `halloween`, on Oct 1–31 from 17:00 to 23:00
- **WHEN** the scheduler decides what to show at 6:00 PM on Oct 20, 2026
- **THEN** Party plays, with the status `Party (scheduled until 11:00 PM)`
- **AND** the box's playlists are, in order, Party, Halloween kid, Halloween grownup and Thanksgiving

#### Scenario: a custom playlist named like a GitHub playlist is left out and logged
- **GIVEN** the starting playlists from GitHub, and `filters.json` holding a custom playlist called `halloween KID` (any of `x`, Jan 1–Dec 31), then Party
- **WHEN** the box reads the playlists twice
- **THEN** the custom playlists are just Party
- **AND** `ERROR: Ignoring playlist 1 (halloween KID): GitHub has a playlist called Halloween kid.` is logged once

#### Scenario: a GitHub playlist edited on a box keeps the box's version
- **GIVEN** the starting playlists from GitHub, and `filters.json` holding Christmas edited on the box: any of `christmas`, except `christmas-village`, Fridays in December, 17:00–23:00
- **WHEN** the box reads the playlists
- **THEN** Christmas is the box's version, marked as a GitHub playlist and edited, in the place of GitHub's
- **AND** it plays on Friday Dec 11, 2026 at 8 PM, but not on Monday Dec 7
- **AND** after GitHub's Christmas changes to Dec 15–31, the box's Christmas is still Fridays in December

#### Scenario: a GitHub playlist can sit anywhere in the box's order
- **GIVEN** the starting playlists from GitHub, and `filters.json` holding a marker for Thanksgiving, then Party (any of `halloween`, Nov 1–30, 17:00–23:00)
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
- **GIVEN** `filters.json` holding a playlist with no "any of" tags, then Christmas
- **WHEN** the box reads the playlists twice
- **THEN** only Christmas is kept
- **AND** `ERROR: Ignoring playlist 1` is logged once, saying it has no "any of" tags

#### Scenario: no playlists file means no playlists
- **GIVEN** no `filters.json` and no `github-filters.json`
- **WHEN** the box reads the playlists twice
- **THEN** there are no playlists
- **AND** `No playlists on this box yet, so nothing is scheduled. Get the videos from GitHub, or add a playlist.` is logged once

### Requirement: A playlist shows what has any of its tags, except its except tags
A playlist SHALL show every item that has at least one of its "any of" tags and none of its "except" tags, counting folder tags, `upload` and uploads' box tags alike.

#### Scenario: a playlist plays the items with any of its tags
- **GIVEN** `halloween/fuzzy.mp4`, `halloween/kid/x.mp4`, `halloween/grownup/y.mp4` and `thanksgiving/dusk.mp4`
- **AND** the playlist Halloween kid, any of `halloween` and `halloween-kid`
- **WHEN** Halloween kid plays four items
- **THEN** they are `halloween/fuzzy.mp4`, `halloween/kid/x.mp4`, then the same two again

#### Scenario: a playlist leaves out items with an except tag
- **GIVEN** `christmas/tree.mp4`, `photos/00001-a.jpg` tagged `family`, and `photos/00002-b.jpg` tagged `family` and `scary`
- **AND** the playlist Christmas, any of `christmas` and `family`, except `scary`
- **WHEN** Christmas plays three items
- **THEN** they are `photos/00001-a.jpg`, `christmas/tree.mp4`, then `photos/00001-a.jpg` again

#### Scenario: a box tag puts an upload in a playlist
- **GIVEN** `photos/00001-a.jpg` and `photos/00003-c.jpg` with the box tag `favorites`, `photos/00002-b.jpg`, and `halloween/fuzzy.mp4`
- **AND** the playlist Family, any of `favorites`
- **WHEN** Family plays three items
- **THEN** they are `photos/00001-a.jpg`, `photos/00003-c.jpg`, then `photos/00001-a.jpg` again

### Requirement: Custom copies of GitHub playlists are dropped
The first time the website starts with GitHub playlists on the box, it SHALL drop every custom playlist with a GitHub playlist's name, ignoring case, from `filters.json`, and log each. GitHub playlists in `filters.json` (markers and edits) SHALL be kept. It SHALL not do so again, so a custom playlist that clashes later is only skipped.

#### Scenario: custom copies of the GitHub playlists are dropped when the website starts
- **GIVEN** the starting playlists from GitHub, and `filters.json` holding Halloween kid, Party, Thanksgiving, and Christmas edited on the box
- **WHEN** the website starts
- **THEN** `filters.json` holds just Party and the edited Christmas
- **AND** the log says `Dropping the custom playlist Halloween kid: GitHub has a playlist of that name.` and the same for Thanksgiving

### Requirement: The GitHub playlists are today's seasons
The repo's GitHub playlists (`playlists/filters.json`; "the starting playlists" in other scenarios) SHALL be Halloween kid and grownup at today's days and times, Thanksgiving on its days in the evening only, and Christmas every evening in December. The snowy village SHALL have its own tag, `christmas-village`, so a box can leave it out with a playlist of its own.

#### Scenario: the GitHub playlists are today's seasons
- **GIVEN** the repo's `playlists/filters.json`
- **WHEN** the box reads them
- **THEN** all four are usable, in this order:
  - Halloween kid: any of `halloween`, `halloween-kid`; Oct 1–31, 05:00–07:00 and 17:00–19:30;
  - Halloween grownup: any of `halloween`, `halloween-grownup`; Oct 1–31, 19:30–23:00;
  - Thanksgiving: any of `thanksgiving`; Fridays and Saturdays from Nov 1 to `11-4thu`, plus `11-4thu-1` and `11-4thu`; 17:00–23:00
  - Christmas: any of `christmas`, `christmas-village`; Dec 1–31, 17:00–23:00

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
- **GIVEN** the starting playlists, `christmas/mochi.mp4`, `christmas/village/snow.mp4`, and the custom playlist Christmas no village (any of `christmas`, except `christmas-village`; Dec 1–31, 17:00–23:00)
- **WHEN** the scheduler checks Dec 10 at 8 PM, and Christmas no village plays two items
- **THEN** Christmas no village is scheduled
- **AND** both items are `christmas/mochi.mp4`

### Requirement: A box can turn its own playlist off
A playlist of the box's own SHALL be off when it is saved with `off` true. It SHALL then be treated as a GitHub playlist turned off is: not on its schedule, not counted when working out when the schedule next changes, and still played when picked. On a GitHub playlist, `off` in `filters.json` or in GitHub's file SHALL count for nothing.

#### Scenario: a box's own playlist turned off doesn't play on its schedule
- **GIVEN** the box's own playlist Late, off, every day from 17:00 to 23:00, and nothing else scheduled
- **WHEN** it is 8 PM
- **THEN** the screen is black and the status is `black (nothing scheduled)`
- **AND** when Late is picked until cleared, it plays

#### Scenario: off written in a GitHub playlist counts for nothing
- **GIVEN** Christmas in GitHub's file with `"off": "yes"`, and not turned off on this box
- **WHEN** it is 8 PM on December 7, 2026
- **THEN** Christmas plays

### Requirement: Saving the playlists keeps their switches
`GET /api/filters` SHALL give each of the box's own playlists its saved name as `was`, for a save to send back. A save SHALL leave a playlist off or on as the box has it now, found by `was`, or by its name when there is no such playlist and no other in the list was it, whatever `off` it is sent with. Only a playlist found by neither is new, and SHALL be off when sent with `off` true. `was` SHALL NOT be saved. An `off` on an own playlist that isn't true or false SHALL be refused.

#### Scenario: a save from before a playlist was switched keeps the switch
- **GIVEN** a list read while the box's own playlist Late was off
- **WHEN** Late is turned on, and the list is then saved with Party added
- **THEN** the save is taken, and Late is still on

#### Scenario: a playlist renamed while off stays off
- **GIVEN** a list read while the box's own playlist Late was on, and Late turned off since
- **WHEN** that page renames Late to `Later` and saves
- **THEN** `Later` is off

#### Scenario: a playlist renamed to one just deleted keeps its own switch
- **GIVEN** the box's own playlists Cafe, on, and `Cafe page`, off
- **WHEN** a page deletes Cafe, renames `Cafe page` to `Cafe`, and saves
- **THEN** Cafe is off

#### Scenario: a new playlist with the name another just left is not off with it
- **GIVEN** the box's own playlist Late, off
- **WHEN** a page renames it `Later`, adds a new playlist `Late`, and saves both at once
- **THEN** `Later` is off and `Late` is on

#### Scenario: an off that isn't true or false is refused
- **WHEN** a list is saved with a playlist whose `off` is `"yes"`
- **THEN** it is refused, naming the playlist, and nothing is saved

### Requirement: The website saves the list of playlists
Asked by anyone on the home network, with no PIN, the website SHALL replace the box's playlists with the list it is given, in order, but not their switches (see "Saving the playlists keeps their switches"), and log the names. A GitHub playlist (sent with `github`, its name there) SHALL be saved as a marker when it is the same as GitHub's, and in full when it differs. One GitHub no longer has, unchanged, is left out. `github-filters.json` SHALL never change.

#### Scenario: the website saves the playlists with no PIN
- **GIVEN** the website running
- **WHEN** the website is asked to save Christmas (any of `christmas`, Dec 1–31 from 17:00 to 23:00), then Late (any of `halloween`, Fridays from Jan 1 to Dec 31, 22:00 to 01:00)
- **THEN** `filters.json` holds those two playlists in that order
- **AND** the website answers `Saved 2 playlists.`
- **AND** the log says `Playlists changed: Christmas, Late.`

#### Scenario: the website saves a GitHub playlist as GitHub's or the box's
- **GIVEN** the starting playlists from GitHub
- **WHEN** the website is asked to save Late, then Christmas as GitHub has it
- **THEN** `filters.json` holds Late, then the marker `{"github": "Christmas"}`
- **WHEN** it is then asked to save Christmas on Fridays only, then Late
- **THEN** `filters.json` holds Christmas in full, Fridays only, with `"github": "Christmas"`, then Late
- **AND** the log says `Playlists changed: Christmas, Late.`
- **AND** `github-filters.json` is unchanged

#### Scenario: a GitHub playlist GitHub no longer has is left out
- **GIVEN** the box's playlists read when GitHub had Easter, which it then takes away
- **WHEN** the website is asked to save Late and Easter as they were read
- **THEN** only Late is saved

#### Scenario: a list of playlists that is too long is refused
- **GIVEN** `filters.json` holding Late
- **WHEN** the website is asked to save a list of more than 200,000 characters
- **THEN** it answers 413 `That list of playlists is too long.` and nothing is saved

### Requirement: The website refuses a playlist it can't use
The website SHALL refuse a list with any playlist it can't use, naming the playlist and the problem and saving nothing: a bad, repeated or reserved name, a GitHub playlist's name on one of the box's own or another name on a GitHub one, no "any of" tags, a bad tag, or a bad day or time. This SHALL be reported before anything about the list being out of date.

#### Scenario: the website refuses a playlist it can't use
- **GIVEN** `filters.json` holding Late
- **WHEN** the website is asked, each time to save a list with one bad playlist:
  - one with no name;
  - one called `Black`;
  - two called `Kid` and `kid`;
  - one called `halloween KID` while GitHub has Halloween kid;
  - GitHub's Halloween kid called `Kid`;
  - one called `Kid (old)`;
  - one with no "any of" tags;
  - one with an entry that has no days;
  - one with the tag `Fav Orites`;
  - one whose entry runs from `13-01`;
  - one whose times run from `25:00`
- **THEN** each request is refused with a message naming the playlist and what is wrong
- **AND** `filters.json` still holds only Late

### Requirement: The website refuses an out-of-date list of playlists
With the list of playlists, the website SHALL give a version, which changes whenever the box's playlists or GitHub's do, other than being turned off or on. A save SHALL come with the version of the list it was made from. When that isn't the current one, or there is none, the website SHALL save nothing, say that the playlists have changed and need reading again, and log it, unless the list is what is already saved. The answer to a save SHALL have the playlists and version it left.

#### Scenario: the website refuses an out-of-date list of playlists
- **GIVEN** a list read twice from a box whose playlist Late has no days and times
- **WHEN** the first gives Late days and times and is saved, and the second, read before that, then adds the playlist Party and is saved
- **THEN** the second save is refused with `The playlists have changed since you read them, so nothing was saved. Read them again, and make your change to what they are now.`
- **AND** `filters.json` still holds only Late, with its days and times
- **AND** the log says `Playlists not saved: they had changed since they were read.`
- **AND** the second change is taken once made to the list read again
- **AND** a save with no version is refused the same way

#### Scenario: the website refuses playlists from before GitHub's changed
- **GIVEN** a list read with GitHub's Christmas every day in December
- **WHEN** GitHub's Christmas changes to Fridays only, and the list is then saved as it was given
- **THEN** the save is refused, and Christmas isn't saved as the box's own

#### Scenario: saving the same playlists again is not refused
- **GIVEN** a save of Late that was taken, but whose answer was lost
- **WHEN** the same save is sent again
- **THEN** the website answers `Saved 1 playlist.`

#### Scenario: turning a GitHub playlist off does not make a list out of date
- **GIVEN** the starting playlists from GitHub, read as a list
- **WHEN** Christmas is turned off on the box, and the list is then saved with Late added
- **THEN** the save is taken

### Requirement: A GitHub playlist can be off on one box
A box SHALL keep the names of the GitHub playlists turned off on it in `github-filters-off.json` (`{"off": [names]}`). A GitHub playlist turned off SHALL NOT play on its schedule on that box, and SHALL NOT count when working out when the schedule next changes, but SHALL still play when picked by hand. When the file can't be read, no playlist SHALL be turned off, and the box SHALL log `WARNING: Couldn't read <path>: every GitHub playlist plays on its schedule.` once.

#### Scenario: a GitHub playlist turned off on a box doesn't play on its schedule
- **GIVEN** the starting playlists, after the custom playlist Christmas no village (Fridays, Saturdays and Sundays in December, and every day Dec 20–26; 17:00–23:00)
- **AND** Christmas plays on Monday Dec 7 at 8 PM
- **WHEN** Christmas is turned off on the box
- **THEN** on Monday Dec 7 at 8 PM the screen is black, nothing scheduled
- **AND** Christmas no village plays on Friday Dec 11 and Tuesday Dec 22 at 8 PM
- **AND** at 4 PM on Friday Dec 11 the status is `black (nothing scheduled until 5:00 PM)`

#### Scenario: a GitHub playlist turned off still plays when picked by hand
- **GIVEN** the starting playlists, with Christmas turned off on the box
- **WHEN** Christmas is picked by hand until cleared
- **THEN** Christmas plays, and the status is `Christmas (override until cleared)`

#### Scenario: an unreadable list of turned-off GitHub playlists turns none off
- **GIVEN** the starting playlists and a `github-filters-off.json` that isn't JSON
- **WHEN** the box checks Monday Dec 7 at 8 PM, and again at 9 PM
- **THEN** Christmas plays
- **AND** the warning is logged once

### Requirement: A playlist can do without days and times
A playlist MAY have no schedule entries. Such a playlist SHALL be kept by the box and saved by the website, SHALL never be scheduled, and SHALL play when picked by hand. Each entry a playlist does have SHALL still need days, as now. The website SHALL no longer drop custom playlists without days and times when it starts.

#### Scenario: a playlist without days and times plays only when picked
- **GIVEN** `filters.json` holding Favorites (any of `favorites`, no schedule), then Weather (the website `https://example.com/weather`, no schedule)
- **WHEN** the box reads the playlists
- **THEN** both are usable, and nothing is logged as an error
- **AND** neither is scheduled at any hour of Dec 7, 2026, and the screen is black then
- **AND** Favorites, picked by hand, plays its items

#### Scenario: the website saves a playlist without days and times
- **GIVEN** the website running
- **WHEN** it is asked to save Party (any of `halloween`, no schedule), then started again
- **THEN** `filters.json` holds Party with no schedule, both times
- **AND** nothing is logged about dropping it

### Requirement: People see the word playlist
What decides what plays and when SHALL be called a playlist wherever a person or an agent reads about it: on the box's pages, in the chat, in the tools, in the box's messages and log, in the README and in the guides. What is stored SHALL keep its names and its form, so no box's playlists change.

#### Scenario: nothing people read says filter
- **WHEN** every tool, the chat's rules and pages, the box's pages, its messages and the README are searched for the word filter
- **THEN** it is only in the names of files, and in the chat's rule about the old word

#### Scenario: a box keeps its playlists when the word changes
- **GIVEN** a box with playlists of its own, changes to ones from GitHub, one switched off, and one picked by hand
- **WHEN** the new version starts
- **THEN** the same things play at the same times, and no stored file has changed

### Requirement: Only one playlist plays all the time

When a playlist that is on starts to, by a save or by being turned on, the box SHALL turn off every other that does, leave their schedules as they are, and name them in its answer. Playlists with days or hours of their own SHALL stay as they are. If one save makes several start to, the highest SHALL stay on.

#### Scenario: saving a playlist to play all the time turns off the one that did
- **GIVEN** Cafe, which plays all the time, and Party and Snow, which play in the evening
- **WHEN** Snow is saved to play all the time
- **THEN** Snow and Party are on, Cafe is off with its schedule as it was, and the answer ends `Only one playlist plays all the time, so Cafe is off now.`

#### Scenario: a new playlist that plays all the time turns off the others that do
- **GIVEN** Cafe, and Village from GitHub, which both play all the time
- **WHEN** a new playlist Snow that plays all the time is added
- **THEN** only Snow is on
- **AND** another added with `off` true turns nothing off

#### Scenario: of several made to play all the time at once, the highest stays on
- **WHEN** one save makes both Snow and Party, below it, play all the time
- **THEN** Snow is on and Party is off

#### Scenario: turning on a playlist that plays all the time turns off the one that did
- **GIVEN** Cafe, on, and Snow, off, which both play all the time
- **WHEN** Snow is turned on
- **THEN** Cafe is off, and turning Cafe on again turns Snow off

### Requirement: What plays all the time, and what starts to

A playlist SHALL count as playing all the time when one entry of its schedule covers every day of the year, all day, with 00:00 to 23:59 counting as all day. A change after which no playlist starts to SHALL turn none off.

#### Scenario: a change to another playlist doesn't turn off any that play all the time
- **GIVEN** a box from before this rule, with Cafe and Snow both on all the time
- **WHEN** the list is saved with Party changed, the order changed and Cafe renamed
- **THEN** all are still on

#### Scenario: what counts as all the time
- **WHEN** a playlist is saved with July 1 to June 30, with all seven weekdays, or with 00:00 to 23:59 every day
- **THEN** it counts, and one that misses a day, a weekday or some hours doesn't
