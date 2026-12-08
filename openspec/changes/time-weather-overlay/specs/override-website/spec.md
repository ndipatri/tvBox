# Spec Delta

## ADDED Requirements

### Requirement: Switches the time and weather overlay and sets its place

The website SHALL let anyone on the box's network, with no PIN, switch the time and weather overlay on or off and set its place, each saved on the box without changing the other (off, with no place, when never set). A place (a town, a town and its state or country after a comma, or a US ZIP code, searched in the US) SHALL be looked up, giving up after 10 seconds, when it is set: the website SHALL save the first match in the state or country named after the comma (a US state by its name or two-letter code), or the first match when none is named, with its name, region, country, latitude and longitude, and answer with that name, or refuse with "Couldn't find that place." and save nothing when there is no match or the lookup can't be reached. An empty place SHALL clear it, so nothing is drawn. The place SHALL be kept only on the box. The log SHALL say when the overlay is switched and which place was found.

#### Scenario: the overlay is off with no place until set
- **GIVEN** a box where the overlay was never set
- **WHEN** the page asks for `GET /api/overlay`
- **THEN** it answers `{ show: false, place: null }`

#### Scenario: the overlay is switched on and off with no PIN
- **WHEN** `POST /api/overlay { show: true }` is sent with no PIN
- **THEN** the box saves it, keeping its place, and `GET /api/overlay` answers `show: true`
- **AND** the log says `Time and weather: on (from the website).`, `{ show: false }` turns it off again, and anything but true or false is refused

#### Scenario: a place is looked up and saved
- **GIVEN** the lookup for `Bryn Mawr` answering Bryn Mawr, Pennsylvania, United States, at 40.02, -75.32
- **WHEN** `POST /api/overlay { place: "Bryn Mawr, PA" }` is sent with no PIN
- **THEN** the box saves that place, keeping the overlay's switch, and answers `{ message: "Weather for Bryn Mawr, Pennsylvania." }`
- **AND** `GET /api/overlay` answers `place: "Bryn Mawr, Pennsylvania"`, and the log says `Time and weather place: Bryn Mawr, Pennsylvania (from the website).`

#### Scenario: the state after the comma picks the match
- **GIVEN** the lookup for `Bryn Mawr` answering Bryn Mawr, California first and Bryn Mawr, Pennsylvania second
- **WHEN** `POST /api/overlay { place: "Bryn Mawr, PA" }` is sent
- **THEN** the box saves Bryn Mawr, Pennsylvania

#### Scenario: an empty place clears it
- **GIVEN** the box with Bryn Mawr, Pennsylvania as its place
- **WHEN** `POST /api/overlay { place: "" }` is sent
- **THEN** the box saves no place, keeping the switch, and `GET /api/overlay` answers `place: null`

#### Scenario: a place that can't be found is refused
- **GIVEN** the lookup finding nothing for `Nowheresville`
- **WHEN** `POST /api/overlay { place: "Nowheresville" }` is sent
- **THEN** the box answers 400 with `Couldn't find that place.` and keeps the place it had

#### Scenario: the page has the time and weather switch under TV
- **WHEN** the advanced page loads
- **THEN** under TV there is a checkbox "Show the time and weather on the TV", ticked as the box has it, and a Place box with a Set button, showing the saved place or "No place set"
