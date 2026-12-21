## ADDED Requirements

### Requirement: Switches roboPower on and off
The website SHALL let anyone on the home network, without the PIN, switch roboPower on or off and set its threshold (a whole number from 1 to 4095). It SHALL save that on the box, log it, answer `GET /api/power` with it (off, threshold 1000, when nothing is saved) and roboPower's latest reading (none when it is 10 seconds old or more), and offer in the page's TV section a switch "Turn the TV on and off with a device plugged into roboPower", the threshold with a Set button, and the reading.

#### Scenario: the website switches roboPower on and sets its threshold
- **GIVEN** nothing saved about roboPower
- **WHEN** someone posts `{"on": true}` to `/api/power`
- **THEN** the box saves it on with threshold 1000, logs `roboPower: on, threshold 1000 (from the website).`, and answers `The TV turns on while the device reads more than 1000, and off 5 seconds after it stops.`
- **AND** `GET /api/power` answered off with threshold 1000 before
- **AND** posting `{"threshold": 900}` keeps it on with threshold 900
- **AND** posting `{"on": false}` saves it off, keeps threshold 900, logs `roboPower: off (from the website).`, and answers `The TV turns on and off with the shows again.`

#### Scenario: the website refuses a roboPower setting it doesn't understand
- **WHEN** someone posts `{}`, `{"on": "yes"}`, `{"threshold": 0}`, `{"threshold": 4096}` or `{"threshold": 12.5}` to `/api/power`
- **THEN** each answer is 400 and nothing is saved

#### Scenario: the website shows roboPower's reading
- **GIVEN** roboPower's latest reading is 1712, 3 seconds old, with threshold 1000
- **WHEN** someone gets `/api/power`
- **THEN** the answer includes the reading 1712, 3 seconds old, and that it is above the threshold
- **AND** with no reading yet, or one 10 seconds old, the reading is null and not above the threshold

#### Scenario: the page offers roboPower
- **WHEN** someone opens the advanced page
- **THEN** its TV section has the roboPower switch, the threshold and Set, and the reading, filled from `/api/power` as the page refreshes
- **AND** the switch posts `{"on": ...}` and Set posts `{"threshold": ...}` to `/api/power`
