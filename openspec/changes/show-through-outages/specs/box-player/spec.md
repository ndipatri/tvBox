## MODIFIED Requirements

### Requirement: Black until the clock is set
Until the box knows the time, it SHALL play only an override until cleared, and otherwise show black with the status `black (waiting for the clock to be set)`. It knows the time once the system says the network has set its clock, or 2 minutes after the box starts without that; it SHALL then go by its own clock, log `WARNING: No time from the network: going by the box's own clock, which may be behind.` once, and stay with a clock it knows.

#### Scenario: the box stays black until the clock is set
- **GIVEN** the starting filters and a `halloween` folder with videos, at 6:00 PM on Oct 20, 2026, with the clock not yet set
- **WHEN** the box runs
- **THEN** mpv plays nothing
- **AND** the status is `black (waiting for the clock to be set)`

#### Scenario: the box starts playing once the clock is set
- **GIVEN** the box waiting for the clock at 6:00 PM on Oct 20, 2026, with the starting filters and a `halloween` folder with videos
- **WHEN** the clock is set and the box runs again
- **THEN** mpv plays Halloween kid
- **AND** the status is `Halloween kid (scheduled until 7:30 PM)`

#### Scenario: a box with no network goes by its own clock after 2 minutes
- **GIVEN** a box started with no network, its own clock at 6:00 PM on Oct 20, 2026
- **WHEN** 2 minutes pass
- **THEN** Halloween kid plays, and the warning is logged once
- **AND** when the network sets the clock to 11:30 PM, the box goes black as scheduled and logs `The clock is set from the network.`

#### Scenario: a pick until cleared plays without waiting for the clock
- **GIVEN** a box started with no network, and `christmas` picked until cleared
- **WHEN** the box runs
- **THEN** its videos play straight away
- **AND** a pick with an end waits for the clock
