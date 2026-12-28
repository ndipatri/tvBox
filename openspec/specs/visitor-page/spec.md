# visitor-page Specification

## Purpose
Gives someone at the TV, who scanned the QR code on the TV, one simple page to put their own photos and videos on the TV under their name: their name becomes a playlist, a new visit replaces their earlier pictures, each picked file shows its shape with a warning when none fit the way the TV faces, and their playlist then plays until someone changes it.

## Requirements

### Requirement: The easy page is the box's front page
The website SHALL serve, at `/`, an easy page for visitors, titled tvBox, with a field for their name, a picker for photos and videos, a **Put them on the TV** button, and **Back to the schedule**. The QR code on the TV SHALL open this page.

#### Scenario: the easy page is at the box's address
- **WHEN** a phone opens `/`
- **THEN** it gets the easy page, titled tvBox, with the name field, the photo and video picker, no PIN field, **Put them on the TV** and **Back to the schedule**

#### Scenario: the address code opens the easy page
- **GIVEN** the box at 10.0.0.25
- **WHEN** the address code is made
- **THEN** it is of `http://10.0.0.25/`, which serves the easy page

### Requirement: The easy page shows each picked file's shape and warns when none fit the TV
When files are picked on the easy page, it SHALL show each as a thumbnail labeled with its shape (portrait, landscape or square, measured as the box does), and, when every measured file is the other shape from the way the TV faces, SHALL warn before sending and say so again when done. A mix, or a square or matching file, SHALL show no warning.

#### Scenario: the easy page shows each picked file with its shape
- **GIVEN** the easy page
- **WHEN** the visitor picks a photo 3000×4000, a photo 4080×3072, a video 1080×1080 and a file it can't measure
- **THEN** each shows as a thumbnail, labeled Portrait, Landscape, Square and nothing

#### Scenario: the easy page warns when no picked file fits the TV
- **GIVEN** the TV portrait
- **WHEN** every picked file is landscape
- **THEN** the page says `The TV is portrait, so landscape pictures won't show until it's turned.`
- **AND** with the TV landscape and every file portrait, it says `The TV is landscape, so portrait pictures won't show until it's turned.`
- **AND** with a mix, a square file, or files that fit, it says nothing

#### Scenario: done says the pictures won't show until the TV is turned
- **GIVEN** the easy page warning that the TV is portrait
- **WHEN** the pictures are sent and played
- **THEN** the page says `Done! They're on the box, but the TV is portrait, so they won't show until it's turned.`

### Requirement: The easy page goes back to the schedule
The easy page SHALL have a **Back to the schedule** button below the card for adding pictures. A tap SHALL end what was picked, by a visitor or anyone else, and say `The TV is back to its schedule.` It SHALL delete no pictures. While pictures are being sent it SHALL be off, so the visit doesn't undo it.

#### Scenario: the easy page has a way back to the schedule
- **WHEN** a phone opens `/`
- **THEN** the page has the button **Back to the schedule**

#### Scenario: a visitor's pictures are stopped from the easy page
- **GIVEN** `photos/00001-beach.jpg` in the guest playlist `Aunt Sue`, and that playing until cleared
- **WHEN** **Back to the schedule** is tapped
- **THEN** nothing is picked, the page says `The TV is back to its schedule.`, and the photo is still on the box

#### Scenario: the way back waits while pictures are being sent
- **GIVEN** the easy page sending two photos
- **WHEN** they are still being sent
- **THEN** **Back to the schedule** can't be tapped, and it can once they are done or refused

#### Scenario: the easy page says when it couldn't go back
- **GIVEN** a phone that has lost the box
- **WHEN** **Back to the schedule** is tapped
- **THEN** the page says `Couldn't reach the box.`

### Requirement: The visitor page is the only one
The visitor page SHALL be the only page of the box's own website but for the owner's chat (`/chat`). It SHALL link to the chat only when the chat is set up. Everything else SHALL be done by an agent, the chat's included, or with plain HTTP, and there SHALL be no page of settings.

#### Scenario: the visitor page is the only one
- **WHEN** a browser opens `/advanced`, where the settings page was
- **THEN** it gets 404 `Not found.`
- **AND** the visitor page has no link to it

#### Scenario: the easy page links to a chat that is set up
- **GIVEN** a box whose chat is set up
- **WHEN** a phone opens `/`
- **THEN** below **Back to the schedule** it shows the link **Ask the box**, which opens `/chat`

#### Scenario: visitors aren't sent to the chat
- **GIVEN** a box whose chat isn't set up, or a phone that can't find out
- **WHEN** the phone opens `/`
- **THEN** the link isn't shown

### Requirement: A guest's name becomes their playlist
The box SHALL give what a guest adds a playlist called by their name, with no days and times, below the box's own: accents dropped, other characters than letters, digits and dashes a space, at most 30. The same name, whatever its capitals and spaces, SHALL be the same guest. The box SHALL refuse a name that is empty, that leaves no letters or digits, or that a playlist not made by a guest has, saying why, before anything is saved.

#### Scenario: a guest's name becomes their playlist
- **WHEN** `Beach.JPG` is sent by `Aunt Sue`, and `Lake.JPG` by `aunt  sue`
- **THEN** both are in one playlist, `Aunt Sue`, below the box's own, that plays only when picked
- **AND** one sent by `José María` is in `Jose Maria`
- **AND** the log says `Uploaded photos/00001-beach.jpg (2.0 MB) for Aunt Sue`

#### Scenario: a guest can't take the name of a playlist
- **GIVEN** the playlists Christmas, from GitHub, and Family, the owner's
- **WHEN** a guest called `christmas`, `family` or `Black` adds a photo
- **THEN** it is refused with `That name is taken by the box. Try adding your last name.`, and nothing is saved

#### Scenario: a name with no letters or numbers is refused
- **WHEN** the name is `   ` or `!!!`
- **THEN** it is refused with `Type your name first.` or `Use some letters or numbers in your name.`

#### Scenario: a guest's playlist renamed by the owner is the owner's
- **GIVEN** the guest playlist `Aunt Sue`, renamed `Beach trip`
- **WHEN** `Aunt Sue` adds a photo again
- **THEN** it is in a new playlist `Aunt Sue`, and `Beach trip` and its photos are as they were

### Requirement: Put them on the TV plays the guest's pictures
When a guest taps **Put them on the TV**, the page SHALL need a name and at least one file, and no PIN, and SHALL send the files. Only when every file was added SHALL the box delete what that guest sent before that is ticked in no other playlist, take it all out of the guest's playlist, and play that playlist until someone changes it, saying so.

#### Scenario: the visitor's pictures play until changed
- **GIVEN** the easy page with the name `Aunt Sue` and two photos picked
- **WHEN** **Put them on the TV** is tapped
- **THEN** both are sent, then only those two play, until cleared, and the page says `Done! Your pictures are on the TV now.`

#### Scenario: a returning visitor's old pictures are replaced
- **GIVEN** `photos/00001-old.jpg` and `photos/00002-kept.jpg` from `Aunt Sue`, the second ticked in Family too, and Ours, which takes all that is added
- **AND** the owner's `photos/00003-mine.jpg`, ticked in the playlist `Aunt Sue`
- **WHEN** `Aunt Sue` adds `new.jpg`
- **THEN** `photos/00001-old.jpg` is deleted, logged `Removed photos/00001-old.jpg (Aunt Sue added new pictures)`
- **AND** `photos/00002-kept.jpg` is still in Family, and `photos/00003-mine.jpg` still on the box and in `Aunt Sue`, beside the new one

#### Scenario: a photo put in a playlist while a visitor's are replaced stays
- **GIVEN** two old pictures from `Aunt Sue`, which are being deleted
- **WHEN** the owner puts the second in Family before its turn comes
- **THEN** it stays on the box, in Family

#### Scenario: the box keeps only a visitor's own new pictures
- **GIVEN** `photos/00001-a.jpg` from `Aunt Sue` and `photos/00002-b.jpg` from `Bob`
- **WHEN** the box is asked to keep, for `Aunt Sue`, `00002-b.jpg`, or nothing, or `missing.jpg`, or to keep for Christmas
- **THEN** each is refused, and nothing is deleted or played

#### Scenario: nothing plays when an upload is refused
- **GIVEN** the easy page with two photos picked, and a box that refuses the first as too big
- **WHEN** **Put them on the TV** is tapped
- **THEN** the page says why, and sends no more
- **AND** nothing is played, and no earlier pictures are deleted

#### Scenario: the easy page needs a name and a file
- **WHEN** **Put them on the TV** is tapped with no name or no files
- **THEN** the page says `Type your name first.` or `Choose some photos or videos first.`
- **AND** nothing is sent
