## ADDED Requirements

### Requirement: Turns GitHub filters off and on
The website SHALL let anyone on the home network, without the PIN, turn a GitHub filter off on this box or back on (`POST /api/github-filters {name, on}`), save it in `github-filters-off.json`, log it, and answer `GET /api/filters` with the names turned off (`off`). It SHALL refuse a name that isn't a GitHub filter, or an `on` that isn't true or false. The page SHALL show a switch under each GitHub filter, "Plays on its schedule on this box", ticked unless the filter is turned off.

#### Scenario: the website turns a GitHub filter off and on
- **GIVEN** the starting filters, none turned off
- **WHEN** someone posts `{"name": "Christmas", "on": false}` to `/api/github-filters`
- **THEN** the box saves `{"off": ["Christmas"]}`, logs `GitHub filter Christmas: off on this box (from the website).`, and answers `Christmas won't play on its schedule on this box. It still plays when picked under Play.`
- **AND** `GET /api/filters` answers `off` as `["Christmas"]` (it was `[]` before)
- **AND** posting `{"name": "Christmas", "on": true}` logs `GitHub filter Christmas: on (from the website).`, answers `Christmas plays on its schedule again.`, and `off` is `[]` again

#### Scenario: the website refuses to turn off a filter that isn't from GitHub
- **GIVEN** the custom filter Party and the starting GitHub filters
- **WHEN** someone posts Party, Easter, no name, or Christmas with `on` as `"no"`
- **THEN** each answer is 400 and nothing is saved

#### Scenario: the page offers turning GitHub filters off
- **WHEN** someone opens the page
- **THEN** each GitHub filter has the switch "Plays on its schedule on this box", ticked unless it is in `off` from `/api/filters`
- **AND** changing it posts the filter's name and the switch to `/api/github-filters`
