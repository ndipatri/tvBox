## ADDED Requirements

### Requirement: A value in a page's data file is changed in one step
`POST /api/pages/change` on the website SHALL take a page's `name`, a JSON `file` on it and `changes`, each with `at` (the names on the way to a value), `was` (what is there, or left out when nothing is) and `now` (its new value, or left out to only check `was`). When every value is what `was` says, the box SHALL save them all with nothing else in the file changed, keeping the page's earlier version as for any save. Otherwise it SHALL answer 409, say what is there now, and change nothing.

#### Scenario: a value in a page's data is changed
- **GIVEN** the page `sign` with `beans.json` holding the decaf "Colombian" with grind 6.5 and a regular
- **WHEN** `decaf.grind` is changed from 6.5 to 7
- **THEN** it answers `Changed decaf.grind to 7 in beans.json.`, only that value is different, and the version kept has 6.5

#### Scenario: a value someone else changed is left alone
- **GIVEN** `decaf.grind` is 8 by now
- **WHEN** it is changed from 6.5 to 7, along with `decaf.notes`
- **THEN** it answers 409 saying `decaf.grind` is 8 now, not 6.5, and `beans.json` is as it was

#### Scenario: a change can't land on another thing that took its place
- **GIVEN** the decaf is now "Sumatra", with grind 6.5
- **WHEN** `decaf.grind` is changed from 6.5 to 7 with `decaf.name` checked to be "Colombian"
- **THEN** it answers 409, and nothing is changed

#### Scenario: a value that wasn't there is added
- **GIVEN** a decaf with no `notes`
- **WHEN** `decaf.notes` is changed to "berry" with no `was`
- **THEN** it is added; and the same again answers 409

#### Scenario: nothing else in the file is changed
- **GIVEN** JSON files with a number too long or too large to be read and written the same, and one that would be over 1 MB once saved
- **WHEN** another value in each is changed
- **THEN** each is refused, and the file is as it was

### Requirement: A page's data takes only plain values in a file it can read
`POST /api/pages/change` SHALL take only text, numbers, true and false as values (and null for `was`), each value once, and SHALL refuse a file that isn't JSON or is over 1 MB.

#### Scenario: a change that makes no sense is refused
- **WHEN** a change names a missing page or file, a file that isn't JSON or is over 1 MB, a path out of the page, a way with `__proto__` or through a value that isn't there, a value that is a list, or nothing to change
- **THEN** each is refused with a reason, and nothing is changed
