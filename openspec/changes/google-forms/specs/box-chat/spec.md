## ADDED Requirements

### Requirement: Forms are drawn with A2UI's own library
The page SHALL draw a form with Google's A2UI library and tvBox's own parts on top of it, and SHALL get both from the box. The page's security rules SHALL stay as they are. The library SHALL be sent compressed to a phone that takes it so, and SHALL be asked for once and then kept by the phone, until the box has another.

#### Scenario: every part of a form is drawn by the library
- **GIVEN** a form with every part the box has, each with everything it may have
- **WHEN** the page draws it in a browser
- **THEN** each part is there with its words, nothing was asked of any address but the box's, and the browser reports nothing blocked and no error

#### Scenario: no name for a value stops a form
- **GIVEN** a form whose fields have the paths `/a/constructor` and `/a/prototype`
- **WHEN** the page draws it, both are filled in, and the form is sent
- **THEN** both fields are there, and the AI is given what was typed in each

#### Scenario: the library is kept by the phone
- **WHEN** the page is asked for, and then the library at the address it names
- **THEN** the library comes compressed, in under 200 KB, marked to be kept for a year
- **AND** its address has a name made from what is in it, and another name is answered with 404

### Requirement: The chat works without the library
When the library can't be loaded, the conversation, lists and questions SHALL work as usual. A form SHALL say in its place that it couldn't be loaded, with **Not now** still there, and SHALL be drawn once the library can be loaded, without loading the page again.

#### Scenario: a form waits for the library
- **GIVEN** a phone that can't load the library, and a form in the conversation
- **WHEN** the page shows the conversation
- **THEN** the conversation is there, and the form's place says `The form didn't load. Trying again…` with **Not now**
- **WHEN** the library can be loaded again
- **THEN** the form is drawn, with what was typed in it before

#### Scenario: a form that is still loading says nothing is wrong
- **GIVEN** a library that takes 2 seconds to come, and a form in the conversation
- **WHEN** the page is opened
- **THEN** the page doesn't say that the form didn't load, and the form is drawn when the library is there, with its top in view

#### Scenario: a form that waits can be closed
- **GIVEN** a form that waits for the library
- **WHEN** **Not now** is tapped
- **THEN** the form is gone, and the conversation goes on as after any other

### Requirement: A form's fields take what is typed
A number field SHALL show a 0 it starts with, and SHALL keep what was typed as it was typed, a comma too. A slider with no steps SHALL stop anywhere between its ends. A choice of one that is needed and has up to 6 answers SHALL show them all; any other choice of one SHALL be a menu that starts with `Pick one`.

#### Scenario: a number field holding 0 shows it
- **GIVEN** a form with a number field holding 0
- **WHEN** the page draws it, and `7,5` is typed in its place and the form is sent
- **THEN** the field showed 0, then `7,5`, and the AI is given the number 7.5

#### Scenario: a slider stops between whole numbers
- **GIVEN** a form with a slider from 0 to 1 holding 0.25, with no steps
- **WHEN** the form is sent as it is
- **THEN** the slider stood at 0.25, and the AI is given 0.25

#### Scenario: a short choice shows its answers
- **GIVEN** a form with a needed choice of 3 answers, one of 7, and one of 3 that isn't needed
- **WHEN** the page draws it
- **THEN** the first has 3 answers to tap, and the others are menus that start with `Pick one`

#### Scenario: a form says nothing is wrong before it is sent
- **GIVEN** a form whose empty name is needed
- **WHEN** the page draws it, then **Save** is tapped, then a name is typed
- **THEN** nothing is said beside the name at first, `Give it a name.` after the tap, and nothing again once it is typed
