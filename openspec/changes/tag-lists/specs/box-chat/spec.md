## MODIFIED Requirements

### Requirement: The box puts the buttons on a list
The box SHALL itself put on each item of a list the buttons for what can be done to it as it is then, whatever the AI says: **Play** for a playlist, a photo, a video or a tag, but not for one with nothing to show on the TV as it faces; **Edit** for a playlist, an upload, a page, or a tag that can be changed; **Delete** for what can be deleted; and **Turn off** or **Turn on** for a playlist from GitHub, and **Turn on** for any playlist that is off. The small picture of a photo or video SHALL be the box's too.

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
- **GIVEN** `babies` on an upload that shows, `wide` on one that doesn't, `upload`, `christmas` from GitHub, and `easter`, which only a GitHub playlist names
- **WHEN** the AI asks for a list of the five by name alone
- **THEN** `babies` has **Play**, **Edit** and **Delete**; `wide` **Edit** and **Delete**; `upload` and `christmas` **Play**; and `easter` none

## ADDED Requirements

### Requirement: Play on a tag

**Play** on a tag in a list SHALL be done by the box as for the others: at once, with nothing sent to the provider, until the schedule next changes and 12 hours at most.

#### Scenario: Play on a tag plays what has it
- **GIVEN** a list with **Play** on `babies`
- **WHEN** it is tapped
- **THEN** the pick is of the tag `babies`, nothing is sent to the provider, and the page says until when
- **AND** after the tag is gone, a tap says there is nothing tagged `babies` to show

### Requirement: Deleting a tag waits for Yes

Before `remove_tag` runs in the chat, the page SHALL ask, saying how many photos and videos the tag comes off, that they stay, which playlists it leaves, and which left it out and may show more after. A tag that can't be deleted SHALL be refused in words, with no question.

#### Scenario: deleting a tag waits for Yes
- **GIVEN** `babies` on two uploads, and in Party beside another tag
- **WHEN** the AI asks to delete it
- **THEN** the page asks `Delete the tag babies? It comes off 2 photos and videos, which stay on the box, and out of the playlist Party.`, and nothing changes before **Yes**
- **AND** for `christmas` from GitHub it asks nothing, and the AI is told why not

#### Scenario: the question says what a deleted tag would let a playlist show
- **GIVEN** Party, which plays every upload but those tagged `babies`
- **WHEN** the AI asks to delete `babies`
- **THEN** the question ends `Party leaves out what has it now, and may show it after.`
- **AND** when Family plays only `babies`, nothing is asked, and the AI is told to have Family deleted or changed first

#### Scenario: the AI is told how a tag is edited
- **WHEN** something is asked
- **THEN** what is sent to the provider says that a tag's form asks its name and which uploads have it, and which tools save it
