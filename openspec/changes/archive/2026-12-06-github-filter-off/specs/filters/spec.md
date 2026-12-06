## ADDED Requirements

### Requirement: A box can turn a GitHub filter off
A box SHALL keep the names of the GitHub filters turned off on it in `github-filters-off.json` (`{"off": [names]}`). A GitHub filter turned off SHALL NOT play on its schedule on that box, and SHALL NOT count when working out when the schedule next changes, but SHALL still play when picked under Play. When the file can't be read, no filter SHALL be turned off, and the box SHALL log `WARNING: Couldn't read <path>: every GitHub filter plays on its schedule.` once.

#### Scenario: a GitHub filter turned off on a box doesn't play on its schedule
- **GIVEN** the starting filters, after the custom filter Christmas no village (Fridays, Saturdays and Sundays in December, and every day Dec 20–26; 17:00–23:00)
- **AND** Christmas plays on Monday Dec 7 at 8 PM
- **WHEN** Christmas is turned off on the box
- **THEN** on Monday Dec 7 at 8 PM the screen is black, nothing scheduled
- **AND** Christmas no village plays on Friday Dec 11 and Tuesday Dec 22 at 8 PM
- **AND** at 4 PM on Friday Dec 11 the status is `black (nothing scheduled until 5:00 PM)`

#### Scenario: a GitHub filter turned off still plays when picked under Play
- **GIVEN** the starting filters, with Christmas turned off on the box
- **WHEN** Christmas is picked under Play until cleared
- **THEN** Christmas plays, and the status is `Christmas (override until cleared)`

#### Scenario: an unreadable list of turned-off GitHub filters turns none off
- **GIVEN** the starting filters and a `github-filters-off.json` that isn't JSON
- **WHEN** the box checks Monday Dec 7 at 8 PM, and again at 9 PM
- **THEN** Christmas plays
- **AND** the warning is logged once
