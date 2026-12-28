## MODIFIED Requirements

### Requirement: The question about a playlist says what would change
Before a playlist the box has is replaced, the question SHALL say what would change: its name, what it plays, or when. A playlist saved as it is SHALL ask nothing. **Yes** SHALL change only what the question said.

#### Scenario: replacing a playlist waits for Yes
- **GIVEN** the playlist `Family`, and an AI that asks for `save_playlist` with other times for it
- **WHEN** something is asked
- **THEN** the page shows `Change when the playlist Family plays?`, and it is as it was until **Yes**
- **AND** a playlist the box doesn't have yet is saved without asking

#### Scenario: renaming a playlist waits for Yes
- **GIVEN** the playlist `Family`, and an AI that asks for `save_playlist` with it named `Kin`
- **WHEN** something is asked
- **THEN** the page shows `Rename the playlist Family to Kin?`, and it is `Family` until **Yes**

#### Scenario: the question says what would change
- **GIVEN** the playlist `Family`, and an AI that asks for `save_playlist` with other photos and other times for it
- **WHEN** something is asked
- **THEN** the page shows `Change what the playlist Family plays, and when?`
- **AND** with a new name `Kin` and other times, it shows `Rename the playlist Family to Kin, and change when it plays?`

#### Scenario: saving a playlist as it is asks nothing
- **GIVEN** the playlist `Family`, and an AI that asks for `save_playlist` with the same name, photos and times, or with less said of it
- **WHEN** something is asked
- **THEN** the page asks nothing, and the playlist is as it was

#### Scenario: changing which new photos join is asked about
- **GIVEN** the playlist `Ours`, which every new photo joins, and an AI that asks for `save_playlist` so that they don't, or only those after another number
- **WHEN** something is asked
- **THEN** the page shows `Change what the playlist Ours plays?`

#### Scenario: a Yes changes only what the question said
- **GIVEN** the question `Change when the playlist Family plays?`, for a save that also names the photos in it
- **WHEN** a photo is put in Family on another phone, and then **Yes** is tapped
- **THEN** the times are changed, and the photo is still in Family

#### Scenario: putting GitHub's version back waits for Yes
- **GIVEN** the GitHub playlist `Christmas`, changed on this box, and an AI that asks for `save_playlist` with `use_github`
- **WHEN** something is asked
- **THEN** the page shows `Put the playlist Christmas back as GitHub has it? This box's own changes to it would go.`, and it is as it was until **Yes**

## ADDED Requirements

### Requirement: The box puts each list's buttons
The box SHALL itself put on each item of a list the buttons for what can be done to it as it is then, whatever the AI says: **Play** for a playlist, a photo or a video, but not for one with nothing to show on the TV as it faces; **Edit** for a playlist, an upload or a page; **Delete** for what can be deleted; and **Turn off** or **Turn on** for a playlist from GitHub, and **Turn on** for any playlist that is off. The small picture of a photo or video SHALL be the box's too.

#### Scenario: a list of playlists has its buttons
- **GIVEN** the box's own `Family` and `Snow`, which is off, and from GitHub `Christmas` and `Thanksgiving`, which is off
- **WHEN** the AI asks for a list of the four by name alone
- **THEN** `Family` has **Play**, **Edit** and **Delete**; `Snow` **Play**, **Edit**, **Turn on** and **Delete**; `Christmas` **Play**, **Edit** and **Turn off**; `Thanksgiving` **Play**, **Edit** and **Turn on**

#### Scenario: a playlist with nothing to show has no Play
- **GIVEN** a TV that faces portrait, and the box's own `Wide`, with no website and only landscape photos
- **WHEN** the AI asks for a list with it
- **THEN** `Wide` has **Edit** and **Delete**, and no **Play**

#### Scenario: a list of photos and videos has its buttons
- **GIVEN** a TV that faces portrait, the uploads `photos/00001-lake.png`, portrait, and `photos/00002-wide.png`, landscape, and a video from GitHub
- **WHEN** the AI asks for a list of the three
- **THEN** the first has **Play**, **Edit** and **Delete**, the second **Edit** and **Delete**, and the video **Play**, each with its small picture

#### Scenario: a list of pages has its buttons
- **WHEN** the AI asks for a list of the pages the box hosts
- **THEN** each has **Edit** and **Delete**

#### Scenario: a list of something else has no buttons
- **WHEN** the AI asks for a list of two coffees, as something else
- **THEN** both are shown, with no buttons and no pictures

#### Scenario: the AI can't choose the buttons
- **WHEN** the AI asks for a list of playlists with a button of its own on one
- **THEN** the phone is shown nothing, and the AI is told that the box adds the buttons

#### Scenario: the AI is told how a list is made
- **WHEN** something is asked
- **THEN** what is sent to the provider says when to show a list, to say what it is of, to name each thing as the tools do, and that the box adds the buttons and pictures

### Requirement: A form shows photos and videos to pick from
A form SHALL be able to have a field that shows every photo and video on the box, uploads first, newest first, then GitHub's, or only the uploads, as small pictures to tick. The box SHALL fill it in when the form is shown, and tick what the playlist the AI names plays, if it names one. The AI SHALL be given the names of those ticked or, with a playlist, how many, which were newly ticked and which no longer are. The conversation SHALL say how many, by kind.

#### Scenario: a playlist's photos and videos are ticked in the form
- **GIVEN** Family with `photos/00001-beach.jpg` and the folder `christmas`, and beside those `photos/00002-cake.jpg` and `halloween/fuzzy.mp4`
- **WHEN** the AI asks for a form with that field for Family
- **THEN** the form has the cake, the beach, then GitHub's videos, with the beach and the Christmas videos ticked

#### Scenario: the AI is told what changed in the ticks
- **GIVEN** a form with that field for a playlist that plays only `photos/00001-beach.jpg`
- **WHEN** `00001-beach.jpg` is unticked, `00002-cake.jpg` is ticked and the form is sent
- **THEN** the AI is told that `photos/00002-cake.jpg` was newly ticked and `photos/00001-beach.jpg` no longer is, and the conversation says `1 photo`

#### Scenario: photos to pick from show as pictures
- **WHEN** the page draws the field
- **THEN** each photo or video is its small picture with a tick and no name, a video says `Video`, and one whose picture can't be made shows its name

#### Scenario: only the pictures in view are made
- **GIVEN** a list whose small pictures are still being made, and a form opened with that field
- **WHEN** some of its pictures are in view
- **THEN** their pictures come before the rest of the list's, those out of view aren't asked for, and none are once the form is closed

#### Scenario: a picture that was missed is asked for again
- **GIVEN** a picture that didn't come, or was scrolled past before it was made
- **WHEN** it is scrolled back into view
- **THEN** it is asked for again

#### Scenario: a button that saves sends the ticks
- **GIVEN** a form with that field, whose main button leaves the field out, or where no button sends it
- **WHEN** the AI asks for it
- **THEN** it is refused, saying the button must send it

#### Scenario: more photos than a choice can have
- **GIVEN** 1,000 uploads with long names
- **WHEN** a form with that field is shown, all are ticked and it is sent
- **THEN** it has all of them, and it is taken

#### Scenario: the AI can't fill in the photos itself
- **WHEN** the AI asks for that field with a value in `data`, a playlist that isn't there, twice in one form, or with nothing on the box to pick, or for a choice with a photo or video among its options
- **THEN** the phone is shown nothing, and the AI is told why

#### Scenario: a photo the form didn't show is refused
- **WHEN** a phone sends that field with one that wasn't in it, or one twice
- **THEN** it is refused with 400, and the form is still there

### Requirement: Forms for playlists and photos have no tags
What is sent to the provider SHALL say how each form is made: a playlist's has its name, the photos and videos in it, its websites, whether new photos join by themselves, and when it plays; new photos ask which playlists they go in, or a new one, and are added before a new playlist is saved with them; an upload's **Edit** asks which playlists it is in. It SHALL say which tools save each, and that a form for the box's photos adds new ones and deletes those ticked.

#### Scenario: the AI is told how a playlist and its photos are edited
- **WHEN** something is asked
- **THEN** what is sent to the provider says all that, and has no word on tags

#### Scenario: a playlist's photos are changed from a form
- **GIVEN** a form for Family, and an AI that then uses `change_playlist_items` with what changed
- **WHEN** one photo is unticked, another ticked, and the form is sent
- **THEN** Family plays the second and not the first, and both are still on the box

#### Scenario: uploads ticked to delete wait for Yes
- **GIVEN** a form with the field for only the uploads and no playlist, and an AI that then asks for `remove_uploads` with those ticked
- **WHEN** one is ticked and the form is sent
- **THEN** the page asks before it is deleted, and it is on the box until **Yes**

### Requirement: An upload's form has its orientation
What is sent to the provider SHALL say that an upload's **Edit** also has its orientation: automatic, with the shape the box measured, portrait or landscape.

#### Scenario: a photo's orientation is set from its form
- **GIVEN** a form for a wide photo, and an AI that then uses `set_orientation` with what was picked
- **WHEN** portrait is picked and the form is sent
- **THEN** the photo is set to portrait, and is in the playlists it was in

### Requirement: Deleting a playlist asks about its photos
When uploads are ticked in a playlist to be deleted, the page SHALL offer to delete only the playlist, the playlist and those uploads, or nothing, with small pictures of up to 8 of them. It SHALL say how many there are, that deleted ones can't be brought back, and which other playlists have some. Uploads that are in it only because they joined by themselves SHALL not be offered. With none ticked it SHALL ask with **Yes** and **No**.

#### Scenario: the page asks whether a playlist's photos go too
- **GIVEN** Party with two photos, one of them in Family too, and GitHub's `christmas/tree.mp4`
- **WHEN** the AI asks to delete Party
- **THEN** the page asks `Delete the playlist Party? This can't be undone. 2 photos are in it. Delete them too, or keep them on the box? 1 of them is also in Family.`
- **AND** it shows both, and the buttons **Only the playlist**, **The playlist and 2 photos** and **No**
- **AND** with a photo and a video, it says `1 photo and 1 video`

#### Scenario: a playlist with many photos shows some of them
- **GIVEN** Party with 12 photos
- **WHEN** the AI asks to delete it
- **THEN** the page shows 8 of them, and says `Here are 8 of them.`

#### Scenario: a playlist with no photos of its own is asked about with Yes and No
- **GIVEN** Snow with only GitHub's videos, and Ours, with nothing ticked, that takes all that people add
- **WHEN** the AI asks to delete each
- **THEN** the page asks with **Yes** and **No** only, and an answer to delete photos too is refused

### Requirement: The box deletes what was agreed
The box SHALL itself fill in what was tapped, whatever the AI says, and do it in one step that **Start again** doesn't stop. Only uploads that the question was about SHALL go. The AI, and the person when the day's limit is reached, SHALL be told what went and what didn't, or that it isn't known.

#### Scenario: a playlist is deleted with its photos
- **WHEN** **The playlist and 2 photos** is tapped
- **THEN** both are gone, every other upload is there, and the conversation shows what was tapped
- **AND** with **Only the playlist** both photos stay, though the AI named them, and with **No** all is as it was

#### Scenario: only the photos that were asked about go
- **GIVEN** the question open, and since then one photo was taken out of Party, one was deleted, and a new one was put in
- **WHEN** the playlist and its photos are deleted
- **THEN** Party is gone, and the one taken out and the new one are still on the box

#### Scenario: a deletion that fails partway is told of
- **GIVEN** a card that fails at the playlist, or at the second of two photos
- **WHEN** the playlist and its photos are deleted
- **THEN** the AI is told that nothing went, or that the playlist and the first are gone and the second isn't
- **AND** at the day's limit the person is told the same

#### Scenario: starting again doesn't stop an agreed deletion
- **WHEN** **Start again** is tapped while the playlist and its photos are being deleted
- **THEN** they all go, and the log says which

## REMOVED Requirements

### Requirement: Play on a tag
**Reason**: Tags are gone.
**Migration**: **Play** on a playlist.

### Requirement: Deleting a tag waits for Yes
**Reason**: Tags are gone.
**Migration**: Deleting a playlist asks about its photos.

### Requirement: A form can show the uploads to pick from
**Reason**: It shows all photos and videos now, by playlist.
**Migration**: A form shows photos and videos to pick from.

### Requirement: Edit on the tag upload adds and deletes
**Reason**: Tags are gone.
**Migration**: Forms for playlists and photos have no tags.

### Requirement: The box puts the buttons on a list
**Reason**: Some of its scenarios are about tags, which are gone.
**Migration**: The box puts each list's buttons.
