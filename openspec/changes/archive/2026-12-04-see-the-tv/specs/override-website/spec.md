## ADDED Requirements

### Requirement: Shows a picture of the TV
The website SHALL let anyone on the home network, without the PIN, see a picture of what the TV shows: `GET /api/tv` SHALL answer the player's JPEG with how far it is turned (`X-Turned`), or 503 `Can't see the TV right now.` when there is none. The advanced page's TV section SHALL have a See the TV button that shows the picture turned back upright, as the TV looks to someone in front of it.

#### Scenario: the website answers with a picture of the TV
- **GIVEN** the player has a picture of the TV, turned 270
- **WHEN** someone asks for `GET /api/tv`
- **THEN** the answer is 200, `image/jpeg`, the picture's bytes, with `X-Turned: 270`

#### Scenario: the website says when it can't see the TV
- **GIVEN** the player has no picture of the TV, or no player to ask
- **WHEN** someone asks for `GET /api/tv`
- **THEN** the answer is 503 `Can't see the TV right now.`

#### Scenario: the page offers See the TV
- **WHEN** someone opens the advanced page
- **THEN** its TV section has a See the TV button that fetches `/api/tv` and draws it on the page turned back upright
- **AND** a picture turned 270 is turned 90 more, one turned 0 not at all, 90 by 270, and 180 by 180
