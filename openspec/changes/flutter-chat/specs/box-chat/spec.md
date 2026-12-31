## ADDED Requirements

### Requirement: The box gives out the whole chat app
The chat page SHALL open an app that comes from the box alone, with its letters and emoji. The page's security rules SHALL let it load and send nothing anywhere else. Only the page's own scripts SHALL run.

#### Scenario: the app asks nobody but the box
- **GIVEN** a conversation with an emoji, a list with pictures and a form with every part the box has, each with everything it may have
- **WHEN** a phone opens the chat in a browser
- **THEN** every part is there with its words, nothing was asked of any address but the box's, and the browser reports nothing blocked and no error

#### Scenario: letters the app can't show don't trouble the box
- **GIVEN** an answer with emoji, `naïve` and a Chinese word
- **WHEN** the page shows it for 5 seconds
- **THEN** the emoji and `naïve` are drawn, and the box is asked at most once for each file of letters

### Requirement: The phone keeps the app
The app SHALL be sent compressed, and each of its files SHALL be asked for once and then kept by the phone, until the box has another version. An app that is open when the box gets another version SHALL take it by itself, and SHALL keep words that were typed and not asked yet.

#### Scenario: the app is kept by the phone
- **WHEN** the chat is opened for the first time, and then again
- **THEN** the first time takes under 6 MB, and the second asks for no file of the app

#### Scenario: an address of another version isn't there
- **WHEN** a file of the app is asked for under a version the box doesn't have
- **THEN** it is answered with 404, and nothing says to keep that answer

#### Scenario: an open app takes the new version
- **GIVEN** an open chat with `Play Christmas` typed and not asked, and a box that was set up again with another version of the app
- **WHEN** the phone comes back to the chat
- **THEN** the page is loaded again once, the phone isn't asked for the PIN, and `Play Christmas` is still in the field

### Requirement: The page says how opening goes
Until the app is there the page SHALL say `Opening…`. When part of it doesn't come, it SHALL say so and try again by itself. A browser that can't run it SHALL be told so.

#### Scenario: the app is waited for
- **GIVEN** a box whose app takes 2 seconds to come
- **WHEN** the chat is opened
- **THEN** the page says `Opening…` until the app is there, and never that something is wrong

#### Scenario: an app that didn't come is tried again
- **GIVEN** a phone that gets the page but not the app
- **WHEN** the chat is opened
- **THEN** it says `The chat didn't load. Trying again…`, and opens once the app can be had, with nothing tapped

#### Scenario: a slow phone isn't cut off
- **GIVEN** an app that comes slowly but keeps coming, for longer than the page waits for one that has stopped
- **WHEN** the chat is opened
- **THEN** the page says `Opening…` until it opens, and each file was asked for once

#### Scenario: a browser that is too old is told so
- **GIVEN** a browser without what the app needs
- **WHEN** the chat is opened
- **THEN** the page says `This browser is too old for the chat. Update the phone, or try another browser.`

### Requirement: The app can be used without seeing it
Every button, field, tick and picture in the app SHALL have its name and state for a phone's screen reader from the start, with nothing to turn on. A new message SHALL be read out.

#### Scenario: a screen reader finds everything by name
- **WHEN** the set-up page, the PIN, a conversation with a list, and a form with every part are each opened
- **THEN** every button, field, tick and picture has a role and a name there, and what is ticked, off or wrong says so

### Requirement: Words in the chat can be copied
What is said in the conversation SHALL be able to be selected and copied.

#### Scenario: an answer is copied
- **GIVEN** the answer `Christmas is on until 7:00 PM.`
- **WHEN** it is selected and copied
- **THEN** those very words are copied, though the page came over plain HTTP

#### Scenario: a key is pasted
- **GIVEN** a key that was copied from the company's page
- **WHEN** it is pasted in the field for the key
- **THEN** the field holds the key

### Requirement: Words are shown as they are
Everything from the box, the AI or a person SHALL be shown letter by letter, with no sign in it changing how it looks.

#### Scenario: signs in words change nothing
- **GIVEN** an answer, a list's item and a form's label and small print, each with `**bold**`, `# title` and `<b>b</b>`
- **WHEN** the page draws them
- **THEN** each shows those very letters

### Requirement: A form's fields take what is typed
A number field SHALL show a 0 it starts with, and SHALL keep what was typed as it was typed, a comma too. A slider with no steps SHALL stop anywhere between its ends. A choice of one that is needed and has up to 6 answers SHALL show them all; any other choice of one SHALL be a menu that starts with `Pick one`.

#### Scenario: a number field holding 0 shows it
- **GIVEN** a form with a number field holding 0
- **WHEN** the page draws it, and `7,5` is typed in its place and the form is sent
- **THEN** the field showed 0, then `7,5`, and the AI is given the number 7.5

#### Scenario: a slider stops between whole numbers
- **GIVEN** a form with a slider from 0 to 10 holding 2.5, with no steps
- **WHEN** the form is sent as it is
- **THEN** the slider stood at 2.5, and the AI is given 2.5

#### Scenario: a short choice shows its answers
- **GIVEN** a form with a needed choice of 3 answers, one of 7, and one of 3 that isn't needed
- **WHEN** the page draws it
- **THEN** the first has 3 answers to tap, and the others are menus that start with `Pick one`

#### Scenario: a form says nothing is wrong before it is sent
- **GIVEN** a form whose empty name is needed
- **WHEN** the page draws it, then **Save** is tapped, then a name is typed
- **THEN** nothing is said beside the name at first, `Give it a name.` after the tap, and nothing again once it is typed

#### Scenario: a field tapped while the page glides takes what is typed
- **GIVEN** a long form that glides after a flick
- **WHEN** the person taps a field in it and types
- **THEN** what was typed is in the form

#### Scenario: nothing lies over a field
- **GIVEN** a form with every part the box has
- **WHEN** a finger is on a field
- **THEN** the browser finds that field there

### Requirement: The app fills the screen when the keyboard closes
The app SHALL use the whole screen again once the phone's keyboard is gone, however its field was left. A tap on a button that sends something SHALL let the field go, so that the keyboard closes and the answer has its room.

#### Scenario: an answer can be seen once the keyboard closes
- **GIVEN** a person who typed a request with the phone's keyboard
- **WHEN** they tap Ask and the box answers with a form
- **THEN** the field is at the foot of the screen
- **AND** the form is in view above it

#### Scenario: a tapped button doesn't open the keyboard again
- **WHEN** a person taps Ask, which is off while the box works
- **THEN** no field has the keyboard afterwards

#### Scenario: the app fills the screen however the field was left
- **GIVEN** a field that lost the keyboard and got it back
- **WHEN** the keyboard closes
- **THEN** the app fills the screen
- **AND** what was typed is kept

### Requirement: A form can ask for a time on a clock
A form SHALL be able to ask for a time of day, as A2UI's `DateTimeInput`, picked whole on a clock, and one that isn't needed SHALL be able to be emptied again. The AI SHALL be given it as 24-hour `HH:MM`, or an empty text when none was picked, and the conversation SHALL show it as `5:00 PM`.

#### Scenario: a time is picked on a clock
- **GIVEN** a form with the time `Stops` holding `21:00`
- **WHEN** 10:00 PM is picked and the form is sent
- **THEN** the page's field held 9:00 PM, the AI is given `22:00`, and the conversation shows `Stops: 10:00 PM`

#### Scenario: a clock closed without picking changes nothing
- **GIVEN** a form with the time `Stops` holding `21:00`
- **WHEN** its clock is opened and closed with **Cancel**, and the form is sent
- **THEN** the AI is given `21:00`

#### Scenario: a time a playlist has as 9:00 is taken
- **WHEN** the AI asks for a form whose time starts as `9:00`
- **THEN** the page's field holds 9:00 AM

#### Scenario: a time can be left empty
- **GIVEN** a form with the times `Starts` and `Stops`, neither of them needed, `Starts` holding `17:00`
- **WHEN** `Starts` is emptied and the form is sent
- **THEN** the AI is given an empty text for each

## REMOVED Requirements

### Requirement: A form can ask for a time

**Reason**: The app has a clock of its own, on which a time is picked whole. The phone's own field, and a time of which only the hour was typed, are no more.

**Migration**: `A form can ask for a time on a clock` has the rest. What the AI asks for and is given is the same.
