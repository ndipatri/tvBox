## ADDED Requirements

### Requirement: A save can be only to the file as it was read
A page's file SHALL be served with an `ETag` that is different after every save. A `PUT` or `DELETE` with `If-Match` SHALL be done only when the file still has that `ETag`, and a `PUT` with `If-None-Match: *` only when there is no such file. Otherwise the pages server SHALL answer 412 and change nothing. Without either, a save SHALL go on as before.

#### Scenario: a save is refused when the file changed since it was read
- **GIVEN** the page `menu`, whose `index.html` was read and has been saved by someone else since
- **WHEN** it is saved, or removed, with `If-Match` and the `ETag` that was read
- **THEN** it answers 412 with `index.html changed since you read it. Nothing was done: read it again.`, and the file is as the other person saved it

#### Scenario: a new file is not saved over one somebody just made
- **WHEN** `a.html` is saved twice with `If-None-Match: *`
- **THEN** the first is saved, and the second answers 412

#### Scenario: a change while a save is arriving is not lost
- **GIVEN** a save with `If-Match` that has only partly arrived
- **WHEN** someone else saves the file, then the rest arrives
- **THEN** the first answers 412, the file is as the other person saved it, and nothing else is left in the page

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
