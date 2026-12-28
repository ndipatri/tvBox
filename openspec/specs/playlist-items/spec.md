# playlist-items Specification

## Purpose
Says what there is on a box to play, and what a playlist holds of it: photos and videos ticked one by one, and folders whose new ones join by themselves. Also how a box that had tags changes over.

## Requirements

### Requirement: What there is to play
Every video in a top folder of the video folder or in a folder in one of those, and every photo or video in `photos`, SHALL be an item, known by its path. Hidden files, photos in GitHub's folders, and videos deeper down SHALL not be. A folder's name SHALL be its path in lowercase with every character but letters, digits and dashes turned into `-`; one that comes out empty or longer than 30 SHALL be left out, logged once.

#### Scenario: what is on the box to play
- **GIVEN** `halloween/fuzzy.mp4`, `halloween/poster.jpg`, `halloween/grownup/y.mp4`, `Easter Eggs/z.mp4`, `!!!/c.mp4`, `photos/00001-a.jpg` and `photos/.upload-1`
- **WHEN** the box reads the items twice
- **THEN** they are `halloween/fuzzy.mp4`, `halloween/grownup/y.mp4`, `Easter Eggs/z.mp4` and `photos/00001-a.jpg`, in the folders `halloween`, `halloween-grownup` and `easter-eggs`, and the last is an upload
- **AND** `!!!` is logged once as left out

### Requirement: A playlist plays what is in it
A playlist SHALL play its items, everything in its folders, and, when it takes new uploads, those added since, but nothing it leaves out. A folder SHALL not bring what is in a folder inside it. An item that isn't on the box SHALL be passed over. The same item SHALL be able to be in many playlists.

#### Scenario: a playlist plays its items and its folders
- **GIVEN** `christmas/tree.mp4`, `christmas/village/snow.mp4`, `photos/00001-a.jpg` and `photos/00002-b.jpg`
- **AND** Family, with the item `photos/00002-b.jpg`, an item that isn't on the box, and the folder `christmas`
- **WHEN** Family plays three items
- **THEN** they are `photos/00002-b.jpg`, `christmas/tree.mp4`, then `photos/00002-b.jpg` again

#### Scenario: one photo is in two playlists
- **GIVEN** Family and Party, both with the item `photos/00001-a.jpg`
- **WHEN** it is taken out of Party
- **THEN** Family still plays it

#### Scenario: a new video joins by its folder, and one left out stays out
- **GIVEN** Christmas on this box with the folder `christmas`, leaving out `christmas/tree.mp4`
- **WHEN** `christmas/sleigh.mp4` comes from GitHub
- **THEN** Christmas plays `christmas/sleigh.mp4` and not `christmas/tree.mp4`

### Requirement: New photos can join a playlist by themselves
A playlist SHALL be able to take in what people add from then on. Uploads there already SHALL stay out until they are ticked. When that, or a folder, is turned off, what had joined SHALL stay in the playlist.

#### Scenario: what people add joins a playlist that takes it
- **GIVEN** `photos/00001-a.jpg`, and Family, which plays nothing yet
- **WHEN** Family is set to take new photos, and then `photos/00002-b.jpg` is added
- **THEN** Family plays only `photos/00002-b.jpg`, and Party, not set so, doesn't play it

#### Scenario: turning off what joins keeps what had joined
- **GIVEN** Family playing two uploads and a Christmas video that joined by themselves, and one upload unticked
- **WHEN** new photos and the folder `christmas` are turned off
- **THEN** Family plays the same three, and nothing added later joins

### Requirement: What is in a playlist changes in one step
The website SHALL put items in a playlist and take others out in one save, or change nothing when the playlist or an item isn't on the box. Taking out what a folder brings SHALL leave it out; putting it in again SHALL end that. A playlist from GitHub SHALL become the box's own version of it.

#### Scenario: items are put in and taken out in one save
- **GIVEN** Family with the item `photos/00001-a.jpg` and the folder `christmas`, and 100 other uploads
- **WHEN** the 100 are put in, and `photos/00001-a.jpg` and `christmas/tree.mp4` taken out
- **THEN** Family plays the 100 and the rest of `christmas`, and `filters.json` was saved once
- **AND** once `christmas/tree.mp4` is put in again, a new video in `christmas` still joins

#### Scenario: items go in the playlist that plays, not one it hides
- **GIVEN** the box's own Easter, which isn't played since GitHub has an Easter
- **WHEN** a photo is put in Easter
- **THEN** GitHub's Easter plays it on this box

#### Scenario: a wrong name changes nothing in a playlist
- **WHEN** one of the items isn't on the box, or the playlist isn't
- **THEN** it is refused, naming it, and `filters.json` is as it was

#### Scenario: a change to a GitHub playlist is kept on this box
- **GIVEN** Christmas from GitHub, with the folder `christmas`
- **WHEN** `photos/00001-a.jpg` is put in it
- **THEN** this box's Christmas plays it too, is marked as edited, and still takes GitHub's new Christmas videos

### Requirement: A removed upload leaves every playlist
Removing an upload SHALL take it out of every playlist. A playlist left with nothing SHALL stay.

#### Scenario: removing an upload takes it out of the playlists
- **GIVEN** `photos/00001-a.jpg`, all that Family has, and left out of Party
- **WHEN** it is removed
- **THEN** `filters.json` no longer mentions it, and Family is still a playlist, with nothing in it

### Requirement: Lists the uploads and where they play
The website SHALL list every upload in upload order with its path, its kind, the shape the box measures (`portrait`, `landscape`, `square` or none), its orientation and the playlists it is in.

#### Scenario: the website lists the uploads and their playlists
- **GIVEN** `00001-tall.jpg`, in Family and Party, and `00002-wide.mp4` and `00003-broken.jpg` (not measurable), in none
- **WHEN** the website is asked for the items
- **THEN** they are `portrait` in Family and Party, `landscape` in none, and no shape in none, each with the orientation automatic

### Requirement: A box with tags changes over
When a box has tags, the website SHALL change its playlists to hold the same things, before anything plays. Each SHALL play just what it played, and take the same new things. A tag on uploads that no playlist names SHALL become a playlist of that name, below the box's own, with no days and times. A pick by hand that names a tag SHALL end, logged. The box SHALL log what it changed.

#### Scenario: a box's playlists play the same without tags
- **GIVEN** a TV facing either way, Mochi Cafe (any of `christmas-village`, and a page), Christmas no village (any of `christmas`, except `christmas-village`), Ours (any of `upload`, except `scary`), Mixed (any of `family` and `halloween`), Later (any of `easter`, which nothing has), one with a bad time, Christmas from GitHub edited here, and Thanksgiving from GitHub as it is
- **AND** uploads tagged `family`, `scary`, `halloween`, `thanksgiving` and nothing
- **WHEN** the website starts
- **THEN** each plays what it did, on the same days and times, in the same order, on or off as it was
- **AND** a new video in `christmas` joins Christmas no village, one in `easter` joins Later, and a new upload joins Ours

#### Scenario: a tag no playlist uses becomes a playlist
- **GIVEN** `babies` on two uploads, and no playlist that names it
- **WHEN** the website starts
- **THEN** there is a playlist `babies` with the two, below the box's own, that plays only when picked
- **AND** so for a tag `black` or one of 30 letters whose name is taken, each under a name a playlist can have, but not for `portrait`

#### Scenario: changing over minds what GitHub's playlists name
- **GIVEN** a tag that a GitHub playlist names, on an upload
- **WHEN** the website starts
- **THEN** the playlist plays the upload, and GitHub's videos in the folder of that name when they come
- **AND** where only GitHub's version names the tag, and this box has its own version, the upload is in a playlist made for the tag
- **AND** an upload that a GitHub playlist leaves out by its tag stays left out, and one with a mistake in this box's version keeps GitHub's place

#### Scenario: a pick that names a tag ends
- **GIVEN** the tag `babies` playing until cleared
- **WHEN** the website starts
- **THEN** the schedule applies, and the log says why
- **AND** with black or a playlist picked instead, in the file's old form, that goes on

### Requirement: The change from tags can be undone
Before it saves the change, the box SHALL copy its playlists, tags and pick to `.before-playlists-without-tags` in the video folder, whole or not at all, and SHALL never write over a copy there. A box with no tags SHALL get no copy.

#### Scenario: the box keeps a copy of its tags
- **WHEN** the website starts on a box with tags
- **THEN** the copy has `filters.json` and `tags.json` as they were, and `tags.json` is gone from the video folder
- **AND** when it starts again, neither the copy nor the playlists change

### Requirement: A change-over that can't be saved changes nothing on the TV
When the copy or the save fails, or a file can't be read, the box SHALL still start, leave the files as they are, log an error, refuse changes to playlists saying why, and try again at the next start. When the files can be read, each playlist SHALL play what it did.

#### Scenario: a full card doesn't turn the TV black
- **GIVEN** a box with tags, and a card that is full while the copy is made, or while the playlists are saved
- **WHEN** the website starts
- **THEN** each playlist plays what it did, a change to one is refused with why, and the files are as they were

#### Scenario: a change that is cut off starts over
- **GIVEN** a box that stopped in the middle of the copy, or before `tags.json` was removed
- **WHEN** the website starts again
- **THEN** each playlist plays what it did, no playlist is there twice, and the copy is whole

### Requirement: GitHub's playlists name folders
A box SHALL read the tags a GitHub playlist names as folders, so that GitHub's file needn't change. A playlist from GitHub SHALL be GitHub's version only while nothing of it was changed on the box.

#### Scenario: a GitHub playlist's tags are its folders
- **GIVEN** GitHub's Christmas, any of `christmas` and `christmas-village`
- **WHEN** the box reads the playlists
- **THEN** it has those two folders, and a new video in either joins

#### Scenario: a GitHub playlist emptied on the box stays empty
- **WHEN** everything in GitHub's Christmas is unticked and its folders are turned off
- **THEN** this box's Christmas plays nothing, until GitHub's version is put back

### Requirement: A playlists file that can't be read is left alone
The website SHALL not write `filters.json` when it is there and can't be read, and SHALL refuse the change, saying why.

#### Scenario: a damaged playlists file is not written over
- **GIVEN** a `filters.json` cut off in the middle
- **WHEN** a guest adds a photo, an upload is removed, a playlist is changed, or the website starts on a box with tags
- **THEN** the file is as it was, the log says it can't be read, and no upload is deleted
