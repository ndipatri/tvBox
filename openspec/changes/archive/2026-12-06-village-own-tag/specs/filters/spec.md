## MODIFIED Requirements

### Requirement: The GitHub filters are today's seasons
The repo's GitHub filters (`playlists/filters.json`; "the starting filters" in other scenarios) SHALL be Halloween kid and grownup at today's days and times, Thanksgiving on its days in the evening only, and Christmas every evening in December. The snowy village SHALL have its own tag, `christmas-village`, so a box can leave it out with a filter of its own.

#### Scenario: the GitHub filters are today's seasons
- **GIVEN** the repo's `playlists/filters.json`
- **WHEN** the box reads them
- **THEN** all four are usable, in this order:
  - Halloween kid: any of `halloween`, `halloween-kid`; Oct 1–31, 05:00–07:00 and 17:00–19:30;
  - Halloween grownup: any of `halloween`, `halloween-grownup`; Oct 1–31, 19:30–23:00;
  - Thanksgiving: any of `thanksgiving`; Fridays and Saturdays from Nov 1 to `11-4thu`, plus `11-4thu-1` and `11-4thu`; 17:00–23:00
  - Christmas: any of `christmas`, `christmas-village`; Dec 1–31, 17:00–23:00

#### Scenario: Christmas: every evening in December, 5 to 11 pm
- **GIVEN** the starting Christmas filter
- **WHEN** the scheduler checks each day of December in 2026 and 2027, and Nov 30 and Jan 1
- **THEN** Christmas is scheduled at 8 PM on every December day, Dec 24 and 25 included
- **AND** not at 4 PM or 11:30 PM, and not on Nov 30 or Jan 1

#### Scenario: Christmas plays the village from its own folder
- **GIVEN** the starting filters, `christmas/mochi.mp4` and `christmas/village/snow.mp4`
- **WHEN** Christmas plays three items
- **THEN** they are `christmas/mochi.mp4`, `christmas/village/snow.mp4`, then `christmas/mochi.mp4` again

#### Scenario: a box can leave the village out of Christmas
- **GIVEN** the starting filters, `christmas/mochi.mp4`, `christmas/village/snow.mp4`, and the custom filter Christmas no village (any of `christmas`, except `christmas-village`; Dec 1–31, 17:00–23:00)
- **WHEN** the scheduler checks Dec 10 at 8 PM, and Christmas no village plays two items
- **THEN** Christmas no village is scheduled
- **AND** both items are `christmas/mochi.mp4`
