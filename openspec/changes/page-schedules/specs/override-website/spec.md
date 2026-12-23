# Spec Delta

## ADDED Requirements

### Requirement: Turns filters off and on
The website SHALL let anyone on the home network, without the PIN, turn any filter off on this box or back on (`POST /api/github-filters {name, on}`), save it (a GitHub filter's name in `github-filters-off.json`, `off` in one of the box's own), log it, and answer `GET /api/filters` with the names of the GitHub filters turned off (`off`). It SHALL refuse a name that isn't a filter on the box, or an `on` that isn't true or false.

#### Scenario: the website turns a GitHub filter off and on
- **GIVEN** the starting filters, none turned off
- **WHEN** someone posts `{"name": "Christmas", "on": false}` to `/api/github-filters`
- **THEN** the box saves `{"off": ["Christmas"]}`, logs `GitHub filter Christmas: off on this box (from the website).`, and answers `Christmas won't play on its schedule on this box. It still plays when picked under Play.`
- **AND** `GET /api/filters` answers `off` as `["Christmas"]` (it was `[]` before)
- **AND** posting `{"name": "Christmas", "on": true}` logs `GitHub filter Christmas: on (from the website).`, answers `Christmas plays on its schedule again.`, and `off` is `[]` again

#### Scenario: the website turns one of the box's own filters off and on
- **GIVEN** the box's own filter Party, on, with days and times
- **WHEN** someone posts `{"name": "Party", "on": false}` to `/api/github-filters`
- **THEN** Party has `off` true in `filters.json`, the log says `Filter Party: off on this box (from the website).`, and the answer is `Party won't play on its schedule on this box. It still plays when picked under Play.`
- **AND** posting it with `on` true takes `off` out, logs `Filter Party: on (from the website).`, and answers `Party plays on its schedule again.`

#### Scenario: turning on a filter with no days and times says so
- **GIVEN** the box's own filter Party, with no days and times
- **WHEN** it is turned on
- **THEN** the answer is `Party is on, but it has no days and times, so it only plays when picked under Play.`

#### Scenario: the website refuses to turn off a filter it doesn't have
- **GIVEN** the custom filter Party and the starting GitHub filters
- **WHEN** someone posts Easter, no name, or Christmas or Party with `on` as `"no"`
- **THEN** each answer is 400 and nothing is saved

### Requirement: The page has a switch on every filter with a schedule
The page SHALL show a switch under each GitHub filter, and each of the box's own that has days and times or is off, "Plays on its schedule on this box", ticked unless the filter is turned off.

#### Scenario: the page offers turning GitHub filters off
- **WHEN** someone opens the page
- **THEN** each GitHub filter has the switch "Plays on its schedule on this box", ticked unless it is in `off` from `/api/filters`
- **AND** changing it posts the filter's name and the switch to `/api/github-filters`

#### Scenario: the page offers turning the box's own filters off
- **GIVEN** the box's own filters Cafe, off, and Late, on, both with days and times, and Party with none
- **WHEN** someone opens the page
- **THEN** Cafe has the switch, not ticked, Late has it ticked, and Party has none
- **AND** changing Cafe's keeps changes on the page that aren't saved yet

#### Scenario: the page keeps a filter off when it is edited
- **GIVEN** the page's editor open on Cafe, which is off
- **WHEN** its name and hours are changed, and it is done editing
- **THEN** the filter in the page's list is still off

#### Scenario: a switch changed during a save stays as it was left
- **GIVEN** a page saving its filters, with Late on
- **WHEN** Late is turned off before the save's answer arrives
- **THEN** the page still shows Late off once it has

#### Scenario: a filter renamed in a save the page has moved on from keeps its switch
- **GIVEN** a page saving Cafe, on, renamed `Old`, and `Cafe page`, off, renamed `Cafe`
- **WHEN** the list is reordered before the save's answer arrives, and saved again
- **THEN** `Old` is still on and `Cafe` still off

## REMOVED Requirements

### Requirement: Turns GitHub filters off and on
**Reason**: The switch works on every filter now, so refusing one that isn't from GitHub no longer holds.
**Migration**: "Turns filters off and on" has the rest of it, with the same address and the same answers for GitHub filters.
