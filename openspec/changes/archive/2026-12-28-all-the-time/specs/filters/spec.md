## ADDED Requirements

### Requirement: Only one playlist plays all the time

When a playlist that is on starts to, by a save or by being turned on, the box SHALL turn off every other that does, leave their schedules as they are, and name them in its answer. Playlists with days or hours of their own SHALL stay as they are. If one save makes several start to, the highest SHALL stay on.

#### Scenario: saving a playlist to play all the time turns off the one that did
- **GIVEN** Cafe, which plays all the time, and Party and Snow, which play in the evening
- **WHEN** Snow is saved to play all the time
- **THEN** Snow and Party are on, Cafe is off with its schedule as it was, and the answer ends `Only one playlist plays all the time, so Cafe is off now.`

#### Scenario: a new playlist that plays all the time turns off the others that do
- **GIVEN** Cafe, and Village from GitHub, which both play all the time
- **WHEN** a new playlist Snow that plays all the time is added
- **THEN** only Snow is on
- **AND** another added with `off` true turns nothing off

#### Scenario: of several made to play all the time at once, the highest stays on
- **WHEN** one save makes both Snow and Party, below it, play all the time
- **THEN** Snow is on and Party is off

#### Scenario: turning on a playlist that plays all the time turns off the one that did
- **GIVEN** Cafe, on, and Snow, off, which both play all the time
- **WHEN** Snow is turned on
- **THEN** Cafe is off, and turning Cafe on again turns Snow off

### Requirement: What plays all the time, and what starts to

A playlist SHALL count as playing all the time when one entry of its schedule covers every day of the year, all day, with 00:00 to 23:59 counting as all day. A change after which no playlist starts to SHALL turn none off.

#### Scenario: a change to another playlist doesn't turn off any that play all the time
- **GIVEN** a box from before this rule, with Cafe and Snow both on all the time
- **WHEN** the list is saved with Party changed, the order changed and Cafe renamed
- **THEN** all are still on

#### Scenario: what counts as all the time
- **WHEN** a playlist is saved with July 1 to June 30, with all seven weekdays, or with 00:00 to 23:59 every day
- **THEN** it counts, and one that misses a day, a weekday or some hours doesn't
