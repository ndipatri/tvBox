# box-chat Delta

## ADDED Requirements

### Requirement: The AI can show a list
The AI SHALL be able to show a list in the conversation: a title, and 1 to 30 items, each with a name, and if it likes up to two lines about it, a short note, a small picture of a photo or video on the box, and up to four buttons. The box SHALL give the page the list as an A2UI 1.0 message made with A2UI's `List`. The list SHALL say when it was made. It SHALL end the answer, with no more asked of the AI.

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
- **WHEN** the AI asks for a list with no items, over 30, an item with no name, five buttons on one, a button that asks for nothing, or a picture that isn't of something on the box
- **THEN** the phone is shown nothing, and the AI is told which item is wrong and why

#### Scenario: a list doesn't hide what else went wrong
- **GIVEN** an AI that asks in one answer for `play` with Easter, which the box doesn't have, and then for a list
- **WHEN** something is asked
- **THEN** the list is shown, and the AI is asked again, with the box's refusal

#### Scenario: a list isn't lost over a reload
- **GIVEN** a list shown
- **WHEN** the page is closed and opened again within the hour
- **THEN** the list is there, and its buttons work

### Requirement: A list is safe to look at
The page SHALL put everything in a list on the page as text, never as HTML, and SHALL load nothing for it from another website. Its pictures SHALL be small ones, fetched one at a time, and one that can't be had SHALL leave the rest of the list as it is.

#### Scenario: a list's words are never HTML
- **GIVEN** an item with the name `<img src=x onerror=alert(1)>`
- **WHEN** the page draws it
- **THEN** the name is those very letters, and no picture or script is made

#### Scenario: a list of photos shows small pictures
- **GIVEN** a list with three photos, the second of which can't be read
- **WHEN** the page draws it
- **THEN** it asks for a small picture of each, never two at once, and shows the first and third

### Requirement: A list's button asks for something
A tap on a list's button SHALL do what typing the button's request would: the conversation SHALL show it as the person's, and the same limits, refusals and questions SHALL hold. The box SHALL take the request from the list it showed, not from the phone. The AI SHALL be told that it came from a list that may be old, and to look at what is there now first.

#### Scenario: a tap asks what the button says
- **GIVEN** a list with a button `Play` on `Christmas` that asks `Play the playlist Christmas`
- **WHEN** it is tapped
- **THEN** the conversation shows `Play the playlist Christmas` as the person's, and the AI is sent it with a note that the list may be old

#### Scenario: Delete on a list waits for Yes
- **GIVEN** a list with a button `Delete` on `Family`, and an AI that then asks for `remove_playlist` with it
- **WHEN** **Delete** is tapped
- **THEN** the page shows `Delete the playlist Family? This can't be undone.`, and it is still there until **Yes**

#### Scenario: a button can't hide a delete
- **GIVEN** a list with a button `Play` that asks `Delete the playlist Family`
- **WHEN** it is tapped
- **THEN** the conversation shows `Delete the playlist Family`, and nothing is deleted without **Yes**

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

### Requirement: The AI offers what can be done to each item
The AI SHALL be told to show a list for three things or more, and to give each item the buttons that fit it: **Delete** for what can be deleted, **Turn off** or **Turn on** in its place for a playlist from GitHub, **Edit** for what can be changed, and **Play** for what can be played.

#### Scenario: the AI is told which buttons fit what
- **WHEN** something is asked
- **THEN** what is sent to the provider says when to show a list, and which buttons go on the box's own playlists, playlists from GitHub, uploads, videos from GitHub and pages

### Requirement: Lists are kept with the conversation
What the box keeps of a conversation for its owner SHALL have each list's title and items, and each tap as the request it made.

#### Scenario: a list and its taps can be looked back at
- **GIVEN** a list `Playlists` with `Family` shown, and its **Play** tapped
- **WHEN** `chat-log.js` is run on the box
- **THEN** it shows the list's title, `Family`, and that a tap asked `Play the playlist Family`

## MODIFIED Requirements

### Requirement: The box does what is asked with its own tools
The box SHALL give the AI the same tools as any agent, and two more, to show a form and to show a list, run those it asks for under the same rules and refusals, give back what they answer, pictures included, and show the AI's last words. While it works the page SHALL say what it is doing.

#### Scenario: a question is answered by using a tool
- **GIVEN** Christmas on the box, and an AI that asks for `play` with Christmas for 60 minutes, then says `Christmas is on until 7:00 PM.`
- **WHEN** `Play Christmas for an hour` is asked
- **THEN** Christmas is picked until 7:00 PM, and the conversation has the question and `Christmas is on until 7:00 PM.`
- **AND** the log has `Agent: play {"playlists":["Christmas"],"until":60}`

#### Scenario: the AI is given the box's own tools
- **WHEN** something is asked
- **THEN** what is sent to the provider has every tool `/mcp` lists, with the same names, words and arguments

#### Scenario: a refusal by the box goes back to the AI
- **GIVEN** an AI that asks for `play` with Easter, which the box doesn't have
- **WHEN** something is asked
- **THEN** the AI is given `No playlist called Easter on the box.`, marked as an error, and nothing is picked

#### Scenario: the picture of the TV shows in the chat
- **GIVEN** an AI that asks for `see_tv`
- **WHEN** `What's on the TV?` is asked
- **THEN** the AI is given the picture, and the conversation names a picture that the phone's pass opens, with how far to turn it, and that nobody without the pass can open

#### Scenario: a follow-up question remembers the one before
- **GIVEN** `Play Christmas for an hour` asked and answered
- **WHEN** `Make it two` is asked
- **THEN** what is sent to the provider has everything sent and answered before, unchanged, and then the new question
