## MODIFIED Requirements

### Requirement: The box puts the buttons on a list
The box SHALL itself put on each item of a list the buttons for what can be done to it as it is then, whatever the AI says: **Play** for a playlist, a photo, a video or a tag, but not for one with nothing to show on the TV as it faces; **Edit** for a playlist, an upload, a page, a tag that can be changed, or the tag `upload`; **Delete** for what can be deleted; and **Turn off** or **Turn on** for a playlist from GitHub, and **Turn on** for any playlist that is off. The small picture of a photo or video SHALL be the box's too.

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

#### Scenario: a list of tags has its buttons
- **GIVEN** `babies` on an upload that shows, `wide` on one that doesn't, `christmas` from GitHub, and `easter`, which only a GitHub playlist names
- **WHEN** the AI asks for a list of the four by name alone
- **THEN** `babies` has **Play**, **Edit** and **Delete**; `wide` **Edit** and **Delete**; `christmas` **Play**; and `easter` none

#### Scenario: the tag upload can be edited in a list
- **WHEN** the AI asks for a list with the tag `upload`
- **THEN** it has **Play** and **Edit**, and no **Delete**

## ADDED Requirements

### Requirement: A form can show the uploads to pick from

A form SHALL be able to have a field that shows every upload, newest first, as a small picture to tick. The box SHALL fill it in when the form is shown, and tick those that have the tag the AI names, if it names one. The AI SHALL be given the names of those ticked or, with a tag, how many, which were newly ticked and which no longer are. The conversation SHALL say how many, by kind.

#### Scenario: a tag's uploads are ticked in the form
- **GIVEN** `photos/00001-beach.jpg` tagged `babies`, and `photos/00002-cake.jpg` and `photos/00003-party.mp4` without it
- **WHEN** the AI asks for a form with that field for the tag `babies`
- **THEN** the form has all three, `00003-party.mp4` first, with only `00001-beach.jpg` ticked

#### Scenario: the AI is told what changed in the ticks
- **GIVEN** that form
- **WHEN** `00001-beach.jpg` is unticked, `00002-cake.jpg` is ticked and the form is sent
- **THEN** the AI is told that `photos/00002-cake.jpg` was newly ticked and `photos/00001-beach.jpg` no longer is, and the conversation says `1 photo`

#### Scenario: uploads to pick from show as pictures
- **WHEN** the page draws the field
- **THEN** each upload is its small picture with a tick and no name, a video says `Video`, and one whose picture can't be made shows its name

#### Scenario: only the pictures in view are made
- **GIVEN** a list whose small pictures are still being made, and a form opened with that field
- **WHEN** some of its uploads are in view
- **THEN** their pictures come before the rest of the list's, those out of view aren't asked for, and none are once the form is closed

#### Scenario: a picture that was missed is asked for again
- **GIVEN** a picture that didn't come, or was scrolled past before it was made
- **WHEN** it is scrolled back into view
- **THEN** it is asked for again

#### Scenario: a button that saves sends the ticks
- **GIVEN** a form with that field, whose main button leaves the field out, or where no button sends it
- **WHEN** the AI asks for it
- **THEN** it is refused, saying the button must send it

#### Scenario: more uploads than a choice can have
- **GIVEN** 1,000 uploads with long names
- **WHEN** a form with that field is shown, all are ticked and it is sent
- **THEN** it has all of them, and it is taken

#### Scenario: the AI can't fill in the uploads itself
- **WHEN** the AI asks for that field with a value in `data`, a tag that isn't a tag name or is `upload`, twice in one form, or on a box with no uploads, or for a choice with an upload among its options
- **THEN** the phone is shown nothing, and the AI is told why

#### Scenario: an upload the form didn't show is refused
- **WHEN** a phone sends that field with an upload that wasn't in it, or one twice
- **THEN** it is refused with 400, and the form is still there

### Requirement: Edit on the tag upload adds and deletes

The form for the tag `upload` SHALL be for new photos and videos and for picking which to delete, and deleting SHALL wait for **Yes** as always.

#### Scenario: the AI is told how tags are edited with pictures
- **WHEN** something is asked
- **THEN** what is sent to the provider says to use the field of uploads for a tag's form, to change only what was newly ticked or no longer is, and that the form for `upload` adds and deletes

#### Scenario: uploads ticked to delete wait for Yes
- **GIVEN** a form with the field and no tag, and an AI that then asks for `remove_uploads` with those ticked
- **WHEN** one is ticked and the form is sent
- **THEN** the page asks before it is deleted, and it is on the box until **Yes**
