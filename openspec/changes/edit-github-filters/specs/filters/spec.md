## MODIFIED Requirements

### Requirement: The box keeps its filters, in order
The box's filters SHALL be one list, in the order saved in `filters.json` in the video folder: its own filters, and GitHub filters, each either following GitHub (saved as a marker, `{"github": <name>}`, and taking GitHub's filter of that name from `github-filters.json`) or edited on the box (saved in full with `"github": <name>`, and kept as saved whatever GitHub does). GitHub filters not in the list SHALL come after it, in `github-filters.json`'s order. A marker whose GitHub filter is gone SHALL be skipped; an edited GitHub filter SHALL stay when GitHub drops it. Each filter has a name, its "any of" tags, its "except" tags and its schedule entries. A box's own filter with a GitHub filter's name, ignoring case, SHALL be left out and logged once. The website SHALL list the box's filters in that one order, each GitHub one marked with its GitHub name, and as edited when it is the box's version, and GitHub's filters as GitHub has them.

#### Scenario: the website lists the filters
- **GIVEN** `filters.json` holding Late, then a marker for Thanksgiving, then Party, and `github-filters.json` holding Halloween kid, then Thanksgiving
- **WHEN** the website is asked for the filters
- **THEN** it answers with the box's filters Late, Thanksgiving (GitHub's, marked `github`, not edited), Party, then Halloween kid (GitHub's, marked), each with its tags and schedule entries
- **AND** with GitHub's filters Halloween kid, then Thanksgiving, as GitHub has them

#### Scenario: custom filters come before the GitHub filters
- **GIVEN** the starting filters from GitHub, and a custom filter Party, any of `halloween`, on Oct 1–31 from 17:00 to 23:00
- **WHEN** the scheduler decides what to show at 6:00 PM on Oct 20, 2026
- **THEN** Party plays, with the status `Party (scheduled until 11:00 PM)`
- **AND** the box's filters are, in order, Party, Halloween kid, Halloween grownup and Thanksgiving

#### Scenario: a custom filter named like a GitHub filter is left out and logged
- **GIVEN** the starting filters from GitHub, and `filters.json` holding a custom filter called `halloween KID` (any of `x`, Jan 1–Dec 31), then Party
- **WHEN** the box reads the filters twice
- **THEN** the custom filters are just Party
- **AND** `ERROR: Ignoring filter 1 (halloween KID): GitHub has a filter called Halloween kid.` is logged once

#### Scenario: a GitHub filter edited on a box keeps the box's version
- **GIVEN** the starting filters from GitHub, and `filters.json` holding Christmas edited on the box: any of `christmas`, except `christmas-village`, Fridays in December, 17:00–23:00
- **WHEN** the box reads the filters
- **THEN** Christmas is the box's version, marked as a GitHub filter and edited, in the place of GitHub's
- **AND** it plays on Friday Dec 11, 2026 at 8 PM, but not on Monday Dec 7
- **AND** after GitHub's Christmas changes to Dec 15–31, the box's Christmas is still Fridays in December

#### Scenario: a GitHub filter can sit anywhere in the box's order
- **GIVEN** the starting filters from GitHub, and `filters.json` holding a marker for Thanksgiving, then Party (any of `halloween`, Nov 1–30, 17:00–23:00)
- **WHEN** the scheduler decides what to show at 8 PM on Friday Nov 20, 2026
- **THEN** Thanksgiving plays
- **AND** the box's filters are, in order, Thanksgiving, Party, Halloween kid, Halloween grownup and Christmas

#### Scenario: a new GitHub filter arrives at the bottom
- **GIVEN** `filters.json` holding Party, then a marker for Christmas
- **AND** `github-filters.json` holding Halloween kid, Christmas, then Easter
- **WHEN** the box reads the filters
- **THEN** they are, in order, Party, Christmas, Halloween kid, Easter

#### Scenario: a GitHub filter GitHub drops leaves the box unless edited there
- **GIVEN** `filters.json` holding a marker for Easter, then Christmas edited on the box, then Party
- **AND** `github-filters.json` holding only Halloween kid
- **WHEN** the box reads the filters
- **THEN** they are, in order, Christmas (the box's), Party, Halloween kid

### Requirement: Custom copies of GitHub filters are dropped
The first time the website starts with GitHub filters on the box, it SHALL drop every custom filter with a GitHub filter's name, ignoring case, from `filters.json`, and log each. GitHub filters in `filters.json` (markers and edits) SHALL be kept. It SHALL not do so again, so a custom filter that clashes later is only skipped.

#### Scenario: custom copies of the GitHub filters are dropped when the website starts
- **GIVEN** the starting filters from GitHub, and `filters.json` holding Halloween kid, Party, Thanksgiving, and Christmas edited on the box
- **WHEN** the website starts
- **THEN** `filters.json` holds just Party and the edited Christmas
- **AND** the log says `Dropping the custom filter Halloween kid: GitHub has a filter of that name.` and the same for Thanksgiving

### Requirement: The website saves the filters
Asked by anyone on the home network, with no PIN, the website SHALL replace the box's filters with the list it is given, in order: its own filters and GitHub filters (each given with `github`, its GitHub name). A GitHub filter the same as GitHub's SHALL be saved as a marker, following GitHub; one that differs SHALL be saved in full, as the box's; one GitHub no longer has and that isn't changed is left out. It SHALL say so, log the names, and never change `github-filters.json`. It SHALL refuse a list with any filter it can't use (a name that isn't 1 to 30 letters, digits, spaces, `-` or `'`, or is repeated, or `black`; a box's own filter with a GitHub filter's name; a GitHub filter with a name other than its GitHub one; no "any of" tags; a bad tag; no days and times; a bad day or time), naming the filter and the problem and saving nothing.

#### Scenario: the website saves the filters with no PIN
- **GIVEN** the website running
- **WHEN** the website is asked to save Christmas (any of `christmas`, Dec 1–31 from 17:00 to 23:00), then Late (any of `halloween`, Fridays from Jan 1 to Dec 31, 22:00 to 01:00)
- **THEN** `filters.json` holds those two filters in that order
- **AND** the website answers `Saved 2 filters.`
- **AND** the log says `Filters changed (from the website): Christmas, Late.`

#### Scenario: the website refuses a filter it can't use
- **GIVEN** `filters.json` holding Late
- **WHEN** the website is asked, each time to save a list with one bad filter:
  - one with no name;
  - one called `Black`;
  - two called `Kid` and `kid`;
  - one called `halloween KID` while GitHub has Halloween kid;
  - GitHub's Halloween kid called `Kid`;
  - one called `Kid (old)`;
  - one with no "any of" tags;
  - one with no days and times;
  - one with the tag `Fav Orites`;
  - one whose entry runs from `13-01`;
  - one whose times run from `25:00`
- **THEN** each request is refused with a message naming the filter and what is wrong
- **AND** `filters.json` still holds only Late

#### Scenario: the website saves a GitHub filter as GitHub's or the box's
- **GIVEN** the starting filters from GitHub
- **WHEN** the website is asked to save Late, then Christmas as GitHub has it
- **THEN** `filters.json` holds Late, then the marker `{"github": "Christmas"}`
- **WHEN** it is then asked to save Christmas on Fridays only, then Late
- **THEN** `filters.json` holds Christmas in full, Fridays only, with `"github": "Christmas"`, then Late
- **AND** the log says `Filters changed (from the website): Christmas, Late.`
- **AND** `github-filters.json` is unchanged
