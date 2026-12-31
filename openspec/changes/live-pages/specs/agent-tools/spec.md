## ADDED Requirements

### Requirement: An agent sets how long a web page stays
The tools that save a playlist SHALL take a website's `showSeconds`, saying that a page has 10 seconds a turn when it is left out, and to set it for a page with a video on it. Reading the playlists SHALL give it. The box's guides for agents SHALL say that pages on the TV are running, and without sound.

#### Scenario: an agent gives a page a minute and a half
- **GIVEN** the playlist Morning with the website S1
- **WHEN** `save_playlist` is called with S1's `showSeconds` 90, and then `get_playlists`
- **THEN** Morning is saved with it, and S1 is given with `showSeconds` 90

#### Scenario: a time an agent leaves out stays as it was
- **GIVEN** Morning with S1 for 90 seconds
- **WHEN** an agent changes only when Morning plays
- **THEN** S1 still has 90 seconds
