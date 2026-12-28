## ADDED Requirements

### Requirement: An agent is told what playing all the time turned off

`save_playlist` and `switch_playlist` SHALL say that only one playlist plays all the time, and their results SHALL name any the box turned off for it.

#### Scenario: an agent is told what playing all the time turned off
- **GIVEN** Halloween, which plays all the time
- **WHEN** `save_playlist` is called with Christmas, to play all the time
- **THEN** the result says `Saved Christmas. Only one playlist plays all the time, so Halloween is off now.`, and gives a version that works
