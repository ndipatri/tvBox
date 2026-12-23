# Spec Delta

## MODIFIED Requirements

### Requirement: The website saves the filters
Asked by anyone on the home network, with no PIN, the website SHALL replace the box's filters with the list it is given, in order, but not their switches (see "Saving the filters keeps their switches"): its own filters and GitHub filters (each given with `github`, its GitHub name). A GitHub filter the same as GitHub's SHALL be saved as a marker, following GitHub; one that differs SHALL be saved in full, as the box's; one GitHub no longer has and that isn't changed is left out. It SHALL say so, log the names, and never change `github-filters.json`. It SHALL refuse a list with any filter it can't use (a name that isn't 1 to 30 letters, digits, spaces, `-` or `'`, or is repeated, or `black`; a box's own filter with a GitHub filter's name; a GitHub filter with a name other than its GitHub one; no "any of" tags; a bad tag; a bad day or time), naming the filter and the problem and saving nothing.

With the list of filters, the website SHALL give a version, which changes whenever the box's filters or GitHub's do, other than being turned off or on. A save SHALL come with the version of the list it was made from. When that isn't the current one, or there is none, the website SHALL save nothing, say that the filters have changed and the page needs reloading, and log it, unless the list is what is already saved. A filter it can't use is reported first. The answer to a save SHALL have the filters and version it left. Turning a filter off or on SHALL NOT change the version.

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

#### Scenario: the website refuses filters from an out-of-date page
- **GIVEN** two pages opened on a box whose filter Late has no days and times
- **WHEN** the first page gives Late days and times and saves, and the second, opened before that, then adds the filter Party and saves
- **THEN** the second save is refused with `The filters have changed since this page was opened, so nothing was saved. Note down your change, reload the page, and make it again.`
- **AND** `filters.json` still holds only Late, with its days and times
- **AND** the log says `Filters not saved (from the website): the page was out of date.`
- **AND** the second page's save is taken once it has been reloaded
- **AND** a save with no version is refused the same way

#### Scenario: the website refuses filters from before GitHub's changed
- **GIVEN** a page opened with GitHub's Christmas every day in December
- **WHEN** GitHub's Christmas changes to Fridays only, and the page then saves the list it was given
- **THEN** the save is refused, and Christmas isn't saved as the box's own

#### Scenario: saving the same filters again is not refused
- **GIVEN** a page whose save of Late was taken, but whose answer was lost
- **WHEN** the page sends the same save again
- **THEN** the website answers `Saved 1 filter.`

#### Scenario: turning a GitHub filter off does not make the page out of date
- **GIVEN** a page opened with the starting filters from GitHub
- **WHEN** Christmas is turned off on the box, and the page then adds Late and saves
- **THEN** the save is taken

## ADDED Requirements

### Requirement: A box can turn its own filter off
A filter of the box's own SHALL be off when it is saved with `off` true. It SHALL then be treated as a GitHub filter turned off is: not on its schedule, not counted when working out when the schedule next changes, and still played when picked. On a GitHub filter, `off` in `filters.json` or in GitHub's file SHALL count for nothing.

#### Scenario: a box's own filter turned off doesn't play on its schedule
- **GIVEN** the box's own filter Late, off, every day from 17:00 to 23:00, and nothing else scheduled
- **WHEN** it is 8 PM
- **THEN** the screen is black and the status is `black (nothing scheduled)`
- **AND** when Late is picked until cleared, it plays

#### Scenario: off written in a GitHub filter counts for nothing
- **GIVEN** Christmas in GitHub's file with `"off": "yes"`, and not turned off on this box
- **WHEN** it is 8 PM on December 7, 2026
- **THEN** Christmas plays

### Requirement: Saving the filters keeps their switches
`GET /api/filters` SHALL give each of the box's own filters its saved name as `was`, for a save to send back. A save SHALL leave a filter off or on as the box has it now, found by `was`, or by its name when there is no such filter and no other in the list was it, whatever `off` it is sent with. Only a filter found by neither is new, and SHALL be off when sent with `off` true. `was` SHALL NOT be saved. An `off` on an own filter that isn't true or false SHALL be refused.

#### Scenario: a save from before a filter was switched keeps the switch
- **GIVEN** a page opened while the box's own filter Late was off
- **WHEN** Late is turned on, and the page then adds Party and saves
- **THEN** the save is taken, and Late is still on

#### Scenario: a filter renamed while off stays off
- **GIVEN** a page opened while the box's own filter Late was on, and Late turned off since
- **WHEN** that page renames Late to `Later` and saves
- **THEN** `Later` is off

#### Scenario: a filter renamed to one just deleted keeps its own switch
- **GIVEN** the box's own filters Cafe, on, and `Cafe page`, off
- **WHEN** a page deletes Cafe, renames `Cafe page` to `Cafe`, and saves
- **THEN** Cafe is off

#### Scenario: a new filter with the name another just left is not off with it
- **GIVEN** the box's own filter Late, off
- **WHEN** a page renames it `Later`, adds a new filter `Late`, and saves both at once
- **THEN** `Later` is off and `Late` is on

#### Scenario: an off that isn't true or false is refused
- **WHEN** a list is saved with a filter whose `off` is `"yes"`
- **THEN** it is refused, naming the filter, and nothing is saved
