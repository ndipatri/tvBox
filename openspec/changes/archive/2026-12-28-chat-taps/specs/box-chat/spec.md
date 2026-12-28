## MODIFIED Requirements

### Requirement: Nothing is deleted or replaced without a tap
When the AI asks to delete something, to replace a playlist the box has, or to put a website that isn't the box's own in a playlist, the box SHALL first ask on the page, naming in its own words what it found on the box and what would happen, and SHALL do it only after **Yes**. **No**, another question, a tap on a list, 10 minutes without an answer, or a restart SHALL change nothing. One **Yes** SHALL cover one thing, once.

#### Scenario: a delete waits for Yes
- **GIVEN** `photos/00001-beach.jpg`, and an AI that asks for `remove_uploads` with it
- **WHEN** `Delete the beach photo` is asked
- **THEN** the page shows `Delete beach.jpg? This can't be undone.` with the photo, **Yes** and **No**, and it is still there
- **AND** after **Yes** it is gone

#### Scenario: No deletes nothing
- **GIVEN** the page asking about `photos/00001-beach.jpg`
- **WHEN** **No** is tapped
- **THEN** the photo is still there, and the AI is told that the person said no

#### Scenario: a question left unanswered deletes nothing
- **GIVEN** the page asking about `photos/00001-beach.jpg`
- **WHEN** 10 minutes pass and **Yes** is tapped, or another question is asked first
- **THEN** the photo is still there, and the late **Yes** sends nothing to the provider

#### Scenario: each delete in one answer is asked about
- **GIVEN** an AI that asks in one answer to delete `photos/00001-beach.jpg`, then the playlist `Family`, then for `see_tv`
- **WHEN** the first is answered **Yes** and the second **No**
- **THEN** they are asked about one after the other, only the photo goes, and the AI is then given the three results together, in order

#### Scenario: Yes tapped twice counts once
- **GIVEN** the page asking about `photos/00001-beach.jpg`
- **WHEN** **Yes** is sent twice at the same moment
- **THEN** the photo is deleted once, and the second is refused with `That was already answered.`

#### Scenario: a double tap on Yes answers only one question
- **GIVEN** an AI that asks in one answer to delete two photos, and the page showing the first
- **WHEN** **Yes** is tapped twice quickly
- **THEN** only the first photo goes, and the page's buttons take no tap for the second until it has shown for about a second

#### Scenario: nobody is asked about something that isn't there
- **GIVEN** an AI that asks to delete `photos/00009-gone.jpg`, which the box doesn't have
- **WHEN** something is asked
- **THEN** the page asks nothing, the AI is told that it isn't there, and the tool isn't run

#### Scenario: a new website waits for Yes
- **GIVEN** an AI that asks for `save_playlist` with a new playlist showing `https://example.com/?q=hello`
- **WHEN** something is asked
- **THEN** the page shows `Show this website on the TV? https://example.com/?q=hello`, and no playlist is saved until **Yes**

#### Scenario: a page taken off is said to be kept a while
- **GIVEN** the page `menu` on the box, and an AI that asks for `remove_page` with it
- **WHEN** something is asked
- **THEN** the page shows `Take the page menu off the box? It can be put back for 30 days.`

#### Scenario: Yes works at the daily limit
- **GIVEN** the page asking about `photos/00001-beach.jpg`, and nothing left of the day's limit
- **WHEN** **Yes** is tapped
- **THEN** the photo is deleted, and the conversation says `Done. Not enough is left of today's $2.00 to say more.`

### Requirement: The AI can show a list
The AI SHALL be able to show a list in the conversation: a title, whether it is of playlists, photos and videos, pages or something else, and 1 to 30 items, each with a name, and if it likes up to two lines about it and a short note. An item of the first three SHALL be one the box has. The box SHALL give the page the list as an A2UI 1.0 message made with A2UI's `List`. The list SHALL say when it was made, and SHALL end the answer, with no more asked of the AI.

#### Scenario: a list is shown in the chat
- **GIVEN** an AI that asks for a list `Playlists` with `Family`, noted `Playing now`, and `Christmas`
- **WHEN** `Show me all playlists` is asked at 6:00 PM
- **THEN** the conversation gives the phone an A2UI 1.0 `createSurface` message with a `List` of both, and `As of 6:00 PM`
- **AND** the AI was asked once

#### Scenario: a follow-up question knows the list
- **GIVEN** a list with `Family` and `Christmas` shown
- **WHEN** `Play the second one` is asked
- **THEN** what is sent to the provider has the list, that it was shown, and then the question

#### Scenario: a list the box can't show goes back to the AI
- **WHEN** the AI asks for a list with no items, over 30, nothing said of what it is of, an item with no name, or a playlist, a photo, a video or a page the box doesn't have
- **THEN** the phone is shown nothing, and the AI is told which item is wrong and why

#### Scenario: a list doesn't hide what else went wrong
- **GIVEN** an AI that asks in one answer for `play` with Easter, which the box doesn't have, and then for a list
- **WHEN** something is asked
- **THEN** the list is shown, and the AI is asked again, with the box's refusal

#### Scenario: a list isn't lost over a reload
- **GIVEN** a list shown
- **WHEN** the page is closed and opened again within the hour
- **THEN** the list is there, and its buttons work

### Requirement: A list's button asks for something
A tap on a list's button, other than one the box does itself, SHALL do what typing the button's request would: the conversation SHALL show it as the person's, and the same limits, refusals and questions SHALL hold. The box SHALL take the request from the list it showed, not from the phone. The AI SHALL be told which item it was on, that the list may be old, and to look at what is there now first.

#### Scenario: a tap asks what the button says
- **GIVEN** a list with a button `Turn off` on `Christmas` that asks `Turn off the playlist Christmas`
- **WHEN** it is tapped
- **THEN** the conversation shows `Turn off the playlist Christmas` as the person's, and the AI is sent it with a note that the list may be old

#### Scenario: Delete on a list waits for Yes
- **GIVEN** a list with a button `Delete` on `Family`, and an AI that then asks for `remove_playlist` with it
- **WHEN** **Delete** is tapped
- **THEN** the page shows `Delete the playlist Family? This can't be undone.`, and it is still there until **Yes**

#### Scenario: a button can't hide a delete
- **GIVEN** a list with this box's own playlist `Play music`
- **WHEN** its **Delete** is tapped
- **THEN** the conversation shows `Delete the playlist Play music`, and nothing is deleted without **Yes**

#### Scenario: Edit on a list opens a filled-in form
- **GIVEN** a list with a button `Edit` on `Family`, and an AI that then reads the playlists and asks for a form with its name
- **WHEN** **Edit** is tapped, the name is changed to `Kin` and the form is sent
- **THEN** the page asks `Rename the playlist Family to Kin?`, and it is renamed after **Yes**

#### Scenario: a tap on something that has gone does nothing
- **GIVEN** a list with a button `Delete` on `Family`, which was deleted since
- **WHEN** it is tapped, and the AI asks for `remove_playlist` with it
- **THEN** the page asks for no **Yes**, and the AI is told `No playlist called Family on the box.`

#### Scenario: a tap that isn't on the list is refused
- **WHEN** a phone sends a tap for a list or a button that its conversation doesn't have
- **THEN** it is refused with `That list is gone. Ask for it again.`, and nothing is sent to the provider

#### Scenario: a tap on a list doesn't lose an open form
- **GIVEN** a list, and below it an open form
- **WHEN** a button of the list is tapped
- **THEN** the buttons of the list are off, a tap sent anyway is refused with `Finish the form first, or tap Not now.`, and the form is still there

#### Scenario: a list's buttons wait while the box works
- **GIVEN** a list with buttons, and a request being worked on
- **WHEN** the page draws the conversation
- **THEN** no button of a list takes a tap until the box is done, and a tap sent anyway is refused as a second question is

### Requirement: Lists are kept with the conversation
What the box keeps of a conversation for its owner SHALL have each list's title and items, and each tap as the request it made, with what the box said when it did it itself.

#### Scenario: a list and its taps can be looked back at
- **GIVEN** a list `Playlists` with `Family` shown, and its **Play** tapped
- **WHEN** `chat-log.js` is run on the box
- **THEN** it shows the list's title, `Family`, and that a tap asked `Play the playlist Family`, and `Playing Family until 11:00 PM.`

## ADDED Requirements

### Requirement: The box puts the buttons on a list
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

### Requirement: Play on a list is done by the box
A tap on **Play** in a list SHALL put that playlist, photo or video on the TV at once, with no request to the AI. The conversation SHALL show it as the person's request, and then what plays and until when, or why it can't. It SHALL work at the daily limit and with no internet, and SHALL NOT count as a question. The AI SHALL be told of it with the next question.

#### Scenario: Play on a list needs no AI
- **GIVEN** a list with **Play** on `Christmas`, a schedule that next changes at 11:00 PM, and Monday, December 28, 2026 at 6:00 PM
- **WHEN** **Play** is tapped
- **THEN** the playlist is picked, and the conversation shows `Play the playlist Christmas` as the person's and `Playing Christmas until 11:00 PM.`
- **AND** nothing is sent to the provider, and nothing is spent

#### Scenario: Play on a list puts on one photo
- **GIVEN** a list with **Play** on `photos/00001-lake.png`
- **WHEN** it is tapped
- **THEN** only that photo is picked, and the conversation shows `Play the photo lake.png` and says until when `lake.png` plays

#### Scenario: Play on a list works at the daily limit
- **GIVEN** a list with **Play** on `Christmas`, and nothing left of the day's limit
- **WHEN** it is tapped
- **THEN** `Christmas` is picked

#### Scenario: the AI knows what was played from a list
- **GIVEN** **Play** tapped on `Christmas` in a list, and done
- **WHEN** `Make it stop at 9` is asked, gets no answer, and is asked again
- **THEN** both times what is sent to the provider says that the person played `Christmas` from the list, and until when
- **AND** once it is answered, the next question isn't sent it again

#### Scenario: the AI knows of a Play after an answer it declined
- **GIVEN** **Play** tapped on `Christmas` in a list, and then a question that the AI declines
- **WHEN** `Make it stop at 9` is asked
- **THEN** what is sent to the provider says that the person played `Christmas` from the list

#### Scenario: Play on something that has gone says so
- **GIVEN** a list with **Play** on `Family`, which was deleted since
- **WHEN** it is tapped
- **THEN** the conversation says `No playlist called Family on the box.`, and the TV goes on as it was

#### Scenario: Play on a photo that no longer fits the TV says so
- **GIVEN** a list with **Play** on `photos/00001-lake.png`, portrait, and a TV turned to landscape since
- **WHEN** it is tapped
- **THEN** the conversation says `lake.png is portrait and the TV is landscape, so it wouldn't show.`, and the TV goes on as it was

#### Scenario: Play on a playlist left with nothing to show says so
- **GIVEN** a list with **Play** on `Family`, whose photos were all deleted since
- **WHEN** it is tapped
- **THEN** the conversation says `Family has nothing to show right now.`, and the TV goes on as it was

#### Scenario: Play leaves what waits for Yes undone
- **GIVEN** the page asking about `photos/00001-beach.jpg`, and a list with **Play** on `Christmas`
- **WHEN** **Play** is tapped
- **THEN** `Christmas` plays, the conversation says `You didn't tap Yes, so that wasn't done.`, and the photo is still there

#### Scenario: Play waits while the box works
- **GIVEN** a request from another phone being worked on
- **WHEN** **Play** is tapped
- **THEN** it is refused with `The box is busy with another request. Try again in a moment.`, and the TV goes on as it was

### Requirement: Play from a list always ends
What **Play** in a list puts on SHALL end when the schedule next changes, and after 12 hours at most, also when the schedule is edited meanwhile.

#### Scenario: Play from a list ends when the schedule changes
- **GIVEN** `Christmas` scheduled 5 to 11 PM, and Monday, December 28, 2026 at 6:00 PM
- **WHEN** **Play** is tapped on `Halloween kid`
- **THEN** it plays until 11:00 PM

#### Scenario: Play from a list ends after 12 hours
- **GIVEN** `Mochi Cafe` scheduled all day, every day, and Tuesday, January 5, 2027 at 6:00 PM
- **WHEN** **Play** is tapped on `Christmas`
- **THEN** the conversation says `Playing Christmas until Wed 6:00 AM.`, and at that time `Mochi Cafe` is back

#### Scenario: Play from a list still ends when the schedule is edited
- **GIVEN** `Christmas` scheduled 5 to 11 PM above an all-day `Mochi Cafe`, and **Play** tapped on `Halloween kid` on Monday, December 28, 2026 at 6:00 PM
- **WHEN** `Christmas` is turned off at 7:00 PM
- **THEN** `Halloween kid` has ended by Tuesday at 6:00 AM, and `Mochi Cafe` is on

### Requirement: The chat calls things by their names
What the box itself says of an upload in the chat SHALL be its file name without the box's number and folder, unless two uploads would then have the same name.

#### Scenario: a tap says which photo it was on
- **GIVEN** a list with `photos/00001-lake.png`
- **WHEN** its **Delete** is tapped
- **THEN** the list and the conversation show `lake.png` and `Delete the photo lake.png`, and the AI is also told that it is `photos/00001-lake.png`

#### Scenario: two photos of the same name are told apart
- **GIVEN** the uploads `photos/00001-lake.png` and `photos/00007-lake.png`, and an AI that asks to delete the second
- **WHEN** the page asks about it
- **THEN** it shows `Delete 00007-lake.png? This can't be undone.` with that photo

### Requirement: A form can ask for a time
A form SHALL be able to ask for a time of day, as A2UI's `DateTimeInput`, picked with the phone's own clock. The AI SHALL be given it as 24-hour `HH:MM`, or an empty text when none was picked, and the conversation SHALL show it as `5:00 PM`.

#### Scenario: a time is picked on the phone's clock
- **GIVEN** a form with the time `Stops` holding `21:00`
- **WHEN** 10:00 PM is picked and the form is sent
- **THEN** the page's field was the phone's own for a time and held 21:00, the AI is given `22:00`, and the conversation shows `Stops: 10:00 PM`

#### Scenario: a time a playlist has as 9:00 is taken
- **WHEN** the AI asks for a form whose time starts as `9:00`
- **THEN** the page's field holds 09:00

#### Scenario: a time that is half typed isn't sent
- **GIVEN** a time field with only the hour typed
- **WHEN** the form's button is tapped
- **THEN** the page says `Pick the whole time.`, and nothing is sent

#### Scenario: a time can be left empty
- **GIVEN** a form with the times `Starts` and `Stops`, neither of them needed
- **WHEN** it is sent with both empty
- **THEN** the AI is given an empty text for each

### Requirement: A form can ask for a day of the year
A form SHALL be able to ask for a day that comes every year, picked by its month and its day, with no year. The AI SHALL be given it as `MM-DD`, or an empty text when none was picked, and the conversation SHALL show it as `December 1`. A day that some year doesn't have SHALL NOT be offered.

#### Scenario: a day is picked by month and day
- **GIVEN** a form with the day `First day` holding `12-01`
- **WHEN** November and 15 are picked and the form is sent
- **THEN** the AI is given `11-15`, and the conversation shows `First day: November 15`

#### Scenario: a month offers only its own days
- **GIVEN** a form with a day holding `01-31`
- **WHEN** the month is changed to February
- **THEN** the days offered are 1 to 28, none is picked, and the form says `Pick the day too.` and isn't sent until one is
- **AND** after the page is loaded again February is still picked

#### Scenario: a day or a time the box can't use is refused
- **WHEN** a phone sends `04-31`, `02-29`, `25:00` or `5 PM` for one
- **THEN** it is refused with 400, the AI isn't asked, and the form is still there

#### Scenario: a form that starts on a wrong day or time goes back to the AI
- **WHEN** the AI asks for a form whose time starts as `5 PM`, or whose day starts as `11-4thu`
- **THEN** the phone is shown nothing, and the AI is told which part is wrong, what it takes, and that a text field takes a day such as `11-4thu`

#### Scenario: the AI is told to use the pickers
- **WHEN** something is asked
- **THEN** what is sent to the provider says to ask for a time and for a day of the year with their own parts, and to use a text field for a day such as `11-4thu`

## REMOVED Requirements

### Requirement: The AI offers what can be done to each item
**Reason**: an AI can leave the buttons out, and one did.
**Migration**: the box puts them on: see "The box puts the buttons on a list".
