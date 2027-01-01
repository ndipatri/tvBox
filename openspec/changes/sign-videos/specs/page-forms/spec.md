# Spec Delta

## Purpose
How the design of a page the box hosts says what can be changed on it, and how the box's chat shows that as a form, filled in, and saves it.

## ADDED Requirements

### Requirement: A page's design says what can be changed on it
A design SHALL be able to have a form: its sections, and in each the fields, with a label, the value in the page's data it is for, and its kind: words, a number with its least and most, a slider, a photo, or a photo or video. A page SHALL name the design whose form it has in its own `index.html`. The box's code SHALL name no design's fields.

#### Scenario: a design's form fits its data
- **WHEN** every form in the repo's designs is read
- **THEN** every value of the design's data is in it once, and each field is one the chat can show

#### Scenario: another design has its own form
- **GIVEN** a box with a design `menu-board`, whose form has one section with a soup's name and price, and a page made from it
- **WHEN** the page's form is opened in the chat
- **THEN** it has those two fields, filled in from the page, and **Save** changes them

### Requirement: The chat shows a page's form
The chat's AI SHALL have a tool, `edit_page`, which shows the form of a page the box hosts, filled in with what the page has now. The box SHALL make the form, and the AI SHALL give only the page's name. The form SHALL end the AI's answer. A page that isn't there, or has no form, SHALL be refused with the reason, and nothing shown.

#### Scenario: a page's form is shown filled in
- **GIVEN** the sign `mochi-cafe` with the decaf "Snowfall", grind 7
- **WHEN** the AI is asked `Change the cafe sign` and uses `edit_page`
- **THEN** the conversation has the form, with "Snowfall" and 7 in the decaf's fields and the pictures the sign has now
- **AND** the AI isn't asked again

#### Scenario: a page without a form says so
- **WHEN** `edit_page` is used for a page with no design, for a sign from before there were forms, for one whose data can't be read, and for a page that isn't there
- **THEN** nothing is shown, and the AI is told which of these it is and what it can use instead

### Requirement: The box saves a page's form itself
**Save** SHALL have the box put any new photo and video on the page, and then change, in one step, only the values the person changed. It SHALL ask nothing of the AI, and work at the daily limit and without the internet. The conversation SHALL say what was changed, without the AI, and show how the page looks. The AI SHALL be told of it with the next question.

#### Scenario: a page's form is saved without the AI
- **GIVEN** the form of `mochi-cafe`, and nothing left of the day's limit
- **WHEN** the decaf's grind is set to 6.5 and **Save** is tapped
- **THEN** the page's decaf has the grind 6.5 and everything else is as it was
- **AND** the conversation says so and shows a picture of the page, and nothing is sent to the provider

#### Scenario: a page's form fills a page with no data
- **GIVEN** the page `harbor` with the sign's files and no `beans.json` or `cafe.json`
- **WHEN** its form is saved with the regular as "Fast Forward" and grind 11.5
- **THEN** the page has a `beans.json` naming the regular "Fast Forward" with grind 11.5, and no decaf and no `cafe.json`

#### Scenario: a video is chosen in a page's form
- **GIVEN** the form of `mochi-cafe`, whose top is `cafe-1.jpg`
- **WHEN** the video Snowy window is chosen for the top and **Save** is tapped
- **THEN** the conversation says how far the video is, and the sign changes only once it is there
- **AND** then the sign names the new video, and `cafe-1.jpg` is gone from the page

#### Scenario: a form saved with nothing changed changes nothing
- **WHEN** **Save** is tapped with every field as it was
- **THEN** the conversation says `Nothing was changed.`, and the page has no new version

#### Scenario: the AI knows what a page's form changed
- **GIVEN** a page's form saved with a new grind
- **WHEN** the next question is asked
- **THEN** what is sent to the provider says which page's form was saved and which values were changed

### Requirement: A page's form never undoes another change
When a value in a section the person changed is no longer what the form showed, the box SHALL save nothing and say which section. Changes elsewhere on the page SHALL be kept.

#### Scenario: a page changed since its form was opened
- **GIVEN** the form of `mochi-cafe` open, and the regular coffee changed meanwhile by another phone
- **WHEN** a new grind for the regular is saved
- **THEN** nothing is changed, and it says `Regular was changed since this form opened. Ask for it again.`

#### Scenario: a page's form keeps a change beside it
- **GIVEN** the form of `mochi-cafe` open, and the regular coffee changed meanwhile by another phone
- **WHEN** a new grind for the decaf is saved
- **THEN** the page has both changes

### Requirement: A page's form loses nothing when it can't be saved
A photo or video the box can't use, and too little room, SHALL be said before anything is saved, with the form still open and filled in. When saving fails later, the page SHALL be as it was, and the conversation SHALL say so.

#### Scenario: a video that is too long leaves the form open
- **GIVEN** a page's form with a new grind, and a video of 3 minutes chosen
- **WHEN** **Save** is tapped
- **THEN** it says `That video is 3:00 long. Use one of 2 minutes at most.`, the form is still there with the new grind, and the page is as it was

#### Scenario: a page's form that fails partway changes nothing
- **GIVEN** a video the box starts to make and then can't
- **WHEN** the form with it was saved
- **THEN** the page's data and files are as they were, and the conversation says that nothing was changed

### Requirement: A save that has begun is finished
Once the box has taken a page's form, **Start again**, the phone going away and the conversation ending SHALL NOT stop the save or lose a photo or video in it, and the chat SHALL be busy until it is done. When its conversation is gone by then, how it ended SHALL be in the log, without what was filled in. A restart SHALL leave the page with all of the save's changes in a file or none.

#### Scenario: Start again doesn't stop a save
- **GIVEN** a page's form saved with a photo and a video from the phone, and the video being made
- **WHEN** **Start again** is tapped, and another phone asks something
- **THEN** the other phone is told the box is busy, and then the page has the photo, the video and the changes, and the log says the form was saved

#### Scenario: a form closed as it is saved is saved or closed, not both
- **WHEN** **Save** and **Not now** are tapped at the same moment
- **THEN** either the page is changed and the form can't be closed, or the form is closed and the page is as it was

### Requirement: The picture a page's form replaces is removed
After a save that changes a photo or video, the box SHALL delete the one it replaced, unless any of the page's data files still names it, and SHALL delete nothing else. The page as it was SHALL first be kept as an earlier version, however lately another was.

#### Scenario: a picture still named elsewhere is kept
- **GIVEN** `mochi-cafe` with `bag.jpg` as the photo of both coffees
- **WHEN** the regular gets a new photo by the form
- **THEN** `bag.jpg` is still on the page

#### Scenario: a replaced picture can be brought back
- **GIVEN** a sign whose video was replaced by the form
- **WHEN** the page's version from before is restored
- **THEN** the sign names the earlier video, and it is there

### Requirement: A page's form opens from an address
`/chat#edit=<page>` SHALL open the chat with that page's form, once the phone has given the PIN, with no request to the AI. It SHALL open nothing over a form that is already open, and SHALL change nothing by itself.

#### Scenario: an address opens a page's form
- **GIVEN** a phone that gave the PIN, and a box with no internet
- **WHEN** it opens `/chat#edit=mochi-cafe`
- **THEN** the chat shows the form of `mochi-cafe`, filled in, and nothing is sent to the provider

#### Scenario: an address asks for the PIN first
- **GIVEN** a phone that never gave the PIN
- **WHEN** it opens `/chat#edit=mochi-cafe`
- **THEN** it is asked for the PIN, and has the form once it gave it

#### Scenario: an address leaves an open form alone
- **GIVEN** a form with something typed in it
- **WHEN** the phone opens `/chat#edit=mochi-cafe`
- **THEN** the form that was open is still there, and the chat says `Finish the form first, or tap Not now.`
