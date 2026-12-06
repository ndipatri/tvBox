## ADDED Requirements

### Requirement: A filter can have no days and times
A filter MAY have no schedule entries. Such a filter SHALL be kept by the box and saved by the website, SHALL never be scheduled, and SHALL play when picked under Play. Each entry a filter does have SHALL still need days, as now. The website SHALL no longer drop custom filters without days and times when it starts. The page SHALL describe such a filter as `Only when picked under Play.` after what it shows.

#### Scenario: a filter without days and times plays only when picked
- **GIVEN** `filters.json` holding Favorites (any of `favorites`, no schedule), then Weather (the website `https://example.com/weather`, no schedule)
- **WHEN** the box reads the filters
- **THEN** both are usable, and nothing is logged as an error
- **AND** neither is scheduled at any hour of Dec 7, 2026, and the screen is black then
- **AND** Favorites, picked under Play, plays its items

#### Scenario: the website saves a filter without days and times
- **GIVEN** the website running
- **WHEN** it is asked to save Party (any of `halloween`, no schedule), then started again
- **THEN** `filters.json` holds Party with no schedule, both times
- **AND** nothing is logged about dropping it

#### Scenario: the page describes a filter without days and times
- **WHEN** someone opens the page
- **THEN** a filter with no days and times reads `Any of favorites. Only when picked under Play.`

## MODIFIED Requirements

### Requirement: The website saves the filters
Asked by anyone on the home network, with no PIN, the website SHALL replace the box's filters with the list it is given, in order: its own filters and GitHub filters (each given with `github`, its GitHub name). A GitHub filter the same as GitHub's SHALL be saved as a marker, following GitHub; one that differs SHALL be saved in full, as the box's; one GitHub no longer has and that isn't changed is left out. It SHALL say so, log the names, and never change `github-filters.json`. It SHALL refuse a list with any filter it can't use (a name that isn't 1 to 30 letters, digits, spaces, `-` or `'`, or is repeated, or `black`; a box's own filter with a GitHub filter's name; a GitHub filter with a name other than its GitHub one; no "any of" tags; a bad tag; a bad day or time), naming the filter and the problem and saving nothing.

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
  - one with an entry that has no days;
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

## REMOVED Requirements

### Requirement: A filter needs days and times
**Reason**: Filters meant only for picking under Play, website filters above all, couldn't be saved.
**Migration**: None: filters already saved have days and times; ones without are now kept instead of refused.
