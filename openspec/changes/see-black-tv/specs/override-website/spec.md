## MODIFIED Requirements

### Requirement: Gives a picture of the TV
The website SHALL let anyone on the home network, without the PIN, see a picture of what the TV shows: `GET /api/tv` SHALL answer the player's JPEG with how far it is turned (`X-Turned`). With none it SHALL answer 503: the player's reason and `black: true` when the TV is black or asleep, and `Can't see the TV right now.` otherwise.

#### Scenario: the website answers with a picture of the TV
- **GIVEN** the player has a picture of the TV, turned 270
- **WHEN** someone asks for `GET /api/tv`
- **THEN** the answer is 200, `image/jpeg`, the picture's bytes, with `X-Turned: 270`

#### Scenario: the website says when it can't see the TV
- **GIVEN** the player has no picture of the TV, or no player to ask
- **WHEN** someone asks for `GET /api/tv`
- **THEN** the answer is 503 `Can't see the TV right now.`

#### Scenario: the website says when the TV is black
- **GIVEN** the player says `The TV is black: nothing is on now.`
- **WHEN** someone asks for `GET /api/tv`
- **THEN** the answer is 503 with those words and `black: true`
