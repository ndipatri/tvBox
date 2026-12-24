# filters: changes

## ADDED Requirements

### Requirement: The website saves the list of filters
Asked by anyone on the home network, with no PIN, the website SHALL replace the box's filters with the list it is given, in order, but not their switches (see "Saving the filters keeps their switches"), and log the names. A GitHub filter (sent with `github`, its name there) SHALL be saved as a marker when it is the same as GitHub's, and in full when it differs. One GitHub no longer has, unchanged, is left out. `github-filters.json` SHALL never change.

#### Scenario: the website saves the filters with no PIN
- **GIVEN** the website running
- **WHEN** the website is asked to save Christmas (any of `christmas`, Dec 1–31 from 17:00 to 23:00), then Late (any of `halloween`, Fridays from Jan 1 to Dec 31, 22:00 to 01:00)
- **THEN** `filters.json` holds those two filters in that order
- **AND** the website answers `Saved 2 filters.`
- **AND** the log says `Filters changed: Christmas, Late.`

#### Scenario: the website saves a GitHub filter as GitHub's or the box's
- **GIVEN** the starting filters from GitHub
- **WHEN** the website is asked to save Late, then Christmas as GitHub has it
- **THEN** `filters.json` holds Late, then the marker `{"github": "Christmas"}`
- **WHEN** it is then asked to save Christmas on Fridays only, then Late
- **THEN** `filters.json` holds Christmas in full, Fridays only, with `"github": "Christmas"`, then Late
- **AND** the log says `Filters changed: Christmas, Late.`
- **AND** `github-filters.json` is unchanged

#### Scenario: a GitHub filter GitHub no longer has is left out
- **GIVEN** the box's filters read when GitHub had Easter, which it then takes away
- **WHEN** the website is asked to save Late and Easter as they were read
- **THEN** only Late is saved

#### Scenario: a list of filters that is too long is refused
- **GIVEN** `filters.json` holding Late
- **WHEN** the website is asked to save a list of more than 200,000 characters
- **THEN** it answers 413 `That list of filters is too long.` and nothing is saved

### Requirement: The website refuses a filter it can't use
The website SHALL refuse a list with any filter it can't use, naming the filter and the problem and saving nothing: a bad, repeated or reserved name, a GitHub filter's name on one of the box's own or another name on a GitHub one, no "any of" tags, a bad tag, or a bad day or time. This SHALL be reported before anything about the list being out of date.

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

### Requirement: The website refuses an out-of-date list of filters
With the list of filters, the website SHALL give a version, which changes whenever the box's filters or GitHub's do, other than being turned off or on. A save SHALL come with the version of the list it was made from. When that isn't the current one, or there is none, the website SHALL save nothing, say that the filters have changed and need reading again, and log it, unless the list is what is already saved. The answer to a save SHALL have the filters and version it left.

#### Scenario: the website refuses an out-of-date list of filters
- **GIVEN** a list read twice from a box whose filter Late has no days and times
- **WHEN** the first gives Late days and times and is saved, and the second, read before that, then adds the filter Party and is saved
- **THEN** the second save is refused with `The filters have changed since you read them, so nothing was saved. Read them again, and make your change to what they are now.`
- **AND** `filters.json` still holds only Late, with its days and times
- **AND** the log says `Filters not saved: they had changed since they were read.`
- **AND** the second change is taken once made to the list read again
- **AND** a save with no version is refused the same way

#### Scenario: the website refuses filters from before GitHub's changed
- **GIVEN** a list read with GitHub's Christmas every day in December
- **WHEN** GitHub's Christmas changes to Fridays only, and the list is then saved as it was given
- **THEN** the save is refused, and Christmas isn't saved as the box's own

#### Scenario: saving the same filters again is not refused
- **GIVEN** a save of Late that was taken, but whose answer was lost
- **WHEN** the same save is sent again
- **THEN** the website answers `Saved 1 filter.`

#### Scenario: turning a GitHub filter off does not make a list out of date
- **GIVEN** the starting filters from GitHub, read as a list
- **WHEN** Christmas is turned off on the box, and the list is then saved with Late added
- **THEN** the save is taken

### Requirement: A GitHub filter can be off on one box
A box SHALL keep the names of the GitHub filters turned off on it in `github-filters-off.json` (`{"off": [names]}`). A GitHub filter turned off SHALL NOT play on its schedule on that box, and SHALL NOT count when working out when the schedule next changes, but SHALL still play when picked by hand. When the file can't be read, no filter SHALL be turned off, and the box SHALL log `WARNING: Couldn't read <path>: every GitHub filter plays on its schedule.` once.

#### Scenario: a GitHub filter turned off on a box doesn't play on its schedule
- **GIVEN** the starting filters, after the custom filter Christmas no village (Fridays, Saturdays and Sundays in December, and every day Dec 20–26; 17:00–23:00)
- **AND** Christmas plays on Monday Dec 7 at 8 PM
- **WHEN** Christmas is turned off on the box
- **THEN** on Monday Dec 7 at 8 PM the screen is black, nothing scheduled
- **AND** Christmas no village plays on Friday Dec 11 and Tuesday Dec 22 at 8 PM
- **AND** at 4 PM on Friday Dec 11 the status is `black (nothing scheduled until 5:00 PM)`

#### Scenario: a GitHub filter turned off still plays when picked by hand
- **GIVEN** the starting filters, with Christmas turned off on the box
- **WHEN** Christmas is picked by hand until cleared
- **THEN** Christmas plays, and the status is `Christmas (override until cleared)`

#### Scenario: an unreadable list of turned-off GitHub filters turns none off
- **GIVEN** the starting filters and a `github-filters-off.json` that isn't JSON
- **WHEN** the box checks Monday Dec 7 at 8 PM, and again at 9 PM
- **THEN** Christmas plays
- **AND** the warning is logged once

### Requirement: A filter can do without days and times
A filter MAY have no schedule entries. Such a filter SHALL be kept by the box and saved by the website, SHALL never be scheduled, and SHALL play when picked by hand. Each entry a filter does have SHALL still need days, as now. The website SHALL no longer drop custom filters without days and times when it starts.

#### Scenario: a filter without days and times plays only when picked
- **GIVEN** `filters.json` holding Favorites (any of `favorites`, no schedule), then Weather (the website `https://example.com/weather`, no schedule)
- **WHEN** the box reads the filters
- **THEN** both are usable, and nothing is logged as an error
- **AND** neither is scheduled at any hour of Dec 7, 2026, and the screen is black then
- **AND** Favorites, picked by hand, plays its items

#### Scenario: the website saves a filter without days and times
- **GIVEN** the website running
- **WHEN** it is asked to save Party (any of `halloween`, no schedule), then started again
- **THEN** `filters.json` holds Party with no schedule, both times
- **AND** nothing is logged about dropping it

## MODIFIED Requirements

### Requirement: Bad filters in the filters file are skipped
The box SHALL skip, and log once as an error naming why, any filter or schedule entry in `filters.json` or `github-filters.json` it can't use, and play the rest. Missing or unreadable files SHALL mean no filters from them; no filters at all SHALL be logged once.

#### Scenario: a bad filter in the filters file is skipped and logged
- **GIVEN** `filters.json` holding a filter with no "any of" tags, then Christmas
- **WHEN** the box reads the filters twice
- **THEN** only Christmas is kept
- **AND** `ERROR: Ignoring filter 1` is logged once, saying it has no "any of" tags

#### Scenario: no filters file means no filters
- **GIVEN** no `filters.json` and no `github-filters.json`
- **WHEN** the box reads the filters twice
- **THEN** there are no filters
- **AND** `No filters on this box yet, so nothing is scheduled. Get the videos from GitHub, or add a filter.` is logged once

### Requirement: Saving the filters keeps their switches
`GET /api/filters` SHALL give each of the box's own filters its saved name as `was`, for a save to send back. A save SHALL leave a filter off or on as the box has it now, found by `was`, or by its name when there is no such filter and no other in the list was it, whatever `off` it is sent with. Only a filter found by neither is new, and SHALL be off when sent with `off` true. `was` SHALL NOT be saved. An `off` on an own filter that isn't true or false SHALL be refused.

#### Scenario: a save from before a filter was switched keeps the switch
- **GIVEN** a list read while the box's own filter Late was off
- **WHEN** Late is turned on, and the list is then saved with Party added
- **THEN** the save is taken, and Late is still on

#### Scenario: a filter renamed while off stays off
- **GIVEN** a list read while the box's own filter Late was on, and Late turned off since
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

## REMOVED Requirements

### Requirement: The website saves the filters
**Reason**: It said what the settings page showed too.
**Migration**: "The website saves the list of filters", "The website refuses a filter it can't use" and "The website refuses an out-of-date list of filters" say the same in parts.

### Requirement: A box can turn a GitHub filter off
**Reason**: It said what the settings page showed too.
**Migration**: "A GitHub filter can be off on one box" says the rest, unchanged.

### Requirement: A filter can have no days and times
**Reason**: It said what the settings page showed too.
**Migration**: "A filter can do without days and times" says the rest, unchanged.
