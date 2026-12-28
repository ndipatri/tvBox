## ADDED Requirements

### Requirement: A playlist's form asks when it plays

The AI SHALL be told that the form for a new playlist or a change to one asks when it plays, with one choice of: all the time, on the days and times below, or only when picked by hand. It SHALL be told to start on what is so now, to save all the time as every day of the year with no times and no weekdays, to save only when picked as an empty schedule, that the box turns off any other that plays all the time, to say so when one hides those below it, and to ask about turning on one that is off, as a save leaves it off.

#### Scenario: the AI is told to offer All the time
- **WHEN** something is asked
- **THEN** what is sent to the provider names the three choices, what each is saved as, that only one plays all the time, and that those lower in the list are then hidden

### Requirement: The page asks before another playlist is turned off

Before a playlist is saved or turned on in the chat so that it starts to play all the time, and another that is on does, the page SHALL ask, naming the one that would be turned off, and nothing SHALL change without **Yes**. When none would be turned off, it SHALL NOT ask this.

#### Scenario: the page asks before playing all the time turns another off
- **GIVEN** Cafe, which plays all the time, Family, which plays in the evening, and Snow, which plays all the time and is off
- **WHEN** the AI asks to save Family so that it plays all the time
- **THEN** the page asks `Change when the playlist Family plays? Turn off Cafe too? Only one playlist can play all the time.`, and Cafe is turned off after **Yes**
- **AND** when it asks to turn on Snow instead, the page asks `Turn off Cafe? Only one playlist can play all the time, and Snow will.`
