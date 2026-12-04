## MODIFIED Requirements

### Requirement: The GitHub filters are today's seasons
The repo's GitHub filters (`playlists/filters.json`; "the starting filters" in other scenarios) SHALL be Halloween kid and grownup at today's days and times, Thanksgiving on its days in the evening only, and Christmas every evening in December.

#### Scenario: the GitHub filters are today's seasons
- **GIVEN** the repo's `playlists/filters.json`
- **WHEN** the box reads them
- **THEN** all four are usable, in this order:
  - Halloween kid: any of `halloween`, `halloween-kid`; Oct 1–31, 05:00–07:00 and 17:00–19:30;
  - Halloween grownup: any of `halloween`, `halloween-grownup`; Oct 1–31, 19:30–23:00;
  - Thanksgiving: any of `thanksgiving`; Fridays and Saturdays from Nov 1 to `11-4thu`, plus `11-4thu-1` and `11-4thu`; 17:00–23:00
  - Christmas: any of `christmas`; Dec 1–31, 17:00–23:00

#### Scenario: Christmas: every evening in December, 5 to 11 pm
- **GIVEN** the starting Christmas filter
- **WHEN** the scheduler checks each day of December in 2026 and 2027, and Nov 30 and Jan 1
- **THEN** Christmas is scheduled at 8 PM on every December day, Dec 24 and 25 included
- **AND** not at 4 PM or 11:30 PM, and not on Nov 30 or Jan 1
