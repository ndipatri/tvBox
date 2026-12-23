# Spec Delta

## MODIFIED Requirements

### Requirement: The box offers tools for everything the advanced page does
`tools/list` SHALL give each tool's name, what it does in plain words, and the arguments it takes. There SHALL be a tool for every change the advanced page can make, or, for sending a file, an answer that gives the address to send it to.

#### Scenario: the box lists its tools
- **WHEN** `tools/list` is posted to `/mcp`
- **THEN** it lists `see_tv`, `what_can_play`, `play`, `back_to_schedule`, `get_filters`, `save_filter`, `move_filter`, `remove_filter`, `switch_filter`, `list_uploads`, `tag_upload`, `remove_uploads`, `get_tv_settings`, `set_tv_setting`, `list_pages`, `make_page`, `remove_page`, `restore_page`, `read_log` and `get_new_videos`, each with a description and an object of arguments

#### Scenario: every change the advanced page makes has a tool
- **GIVEN** every address the advanced page's code posts to, at least 14 of them, its uploads included
- **WHEN** each is looked for among those the tools use, and those given for sending files
- **THEN** none is missing, but `/api/uploads/remove-all`, which has none on purpose, and `/api/uploads/check`, which only asks

### Requirement: Tools that delete say so
`remove_filter`, `remove_uploads` and `remove_page` SHALL be marked destructive, and their descriptions SHALL tell the agent to ask the person first. So SHALL those of `switch_filter`, for turning one off, and `save_filter`, for replacing one that isn't the person's own. Tools that only look SHALL be marked read-only.

#### Scenario: tools that delete are marked
- **WHEN** `tools/list` is posted to `/mcp`
- **THEN** only `remove_filter`, `remove_uploads` and `remove_page` are marked destructive, every other tool that changes something is marked not destructive, and the descriptions of those three, `switch_filter` and `save_filter` have `Ask the person first`
- **AND** only `see_tv`, `what_can_play`, `get_filters`, `list_uploads`, `get_tv_settings`, `list_pages` and `read_log` are marked read-only

### Requirement: An agent plays something for a while
`play` SHALL take tags, filters or black, as `what_can_play` names them, and how long: a number of minutes, `schedule` or `cleared`. How long SHALL be required. `back_to_schedule` SHALL end any pick.

#### Scenario: an agent plays a filter for an hour
- **GIVEN** it is Monday, December 21, 2026 at 6:00 PM
- **WHEN** `play` is called with the filter `Christmas` for 60 minutes
- **THEN** Christmas is picked until 7:00 PM, and the result says so

#### Scenario: an agent must say how long to play
- **WHEN** `play` is called with the filter `Christmas` and nothing else
- **THEN** the result is marked an error and says `play needs until.`, and nothing is picked

#### Scenario: an agent can't pick black and a filter together
- **WHEN** `play` is called with black and the filter `Christmas` for 60 minutes
- **THEN** the result is marked an error and says `Play black on its own.`, and nothing is picked

#### Scenario: an agent isn't told of buttons it doesn't have
- **WHEN** `play` is called with `Christmas` until `cleared`, `get_new_videos` is called, Christmas is switched off with `switch_filter`, and the tilt switch is turned off
- **THEN** none of the results has `Back to schedule`, `Recent activity`, `under Play` or `Tap`

#### Scenario: an agent goes back to the schedule
- **GIVEN** black picked until cleared
- **WHEN** `back_to_schedule` is called
- **THEN** nothing is picked

### Requirement: An agent changes one filter at a time
`save_filter` SHALL add or replace the one filter it is given and leave the others and their order alone. A new one SHALL go to the top, or just above the filter named in `above`. With `replaces`, it SHALL take the place of the filter named there, which is how one is renamed. It, `move_filter` and `remove_filter` SHALL need the `version` that `get_filters` gave, and answer with the new one.

#### Scenario: an agent's new filter goes to the top
- **GIVEN** the filters Halloween and Christmas
- **WHEN** `save_filter` is called with a filter `Family` for the tag `family`
- **THEN** the filters are Family, Halloween, Christmas, and the result gives the new version

#### Scenario: an agent puts a filter above another
- **GIVEN** the filters Halloween and Christmas
- **WHEN** `save_filter` is called with `Family`, above `Christmas`
- **THEN** the filters are Halloween, Family, Christmas

#### Scenario: an agent changes a filter in place
- **GIVEN** the filters Halloween, Family and Christmas
- **WHEN** `save_filter` is called with `Family` and new times
- **THEN** Family has the new times and is still second, and the others are as they were

#### Scenario: an agent renames a filter
- **GIVEN** the filters Halloween, Family and Christmas
- **WHEN** `save_filter` is called with `Our family`, replacing `Family`
- **THEN** the filters are Halloween, Our family, Christmas

#### Scenario: a filter that isn't there can't be a place to put one
- **WHEN** `save_filter` is called with `Family`, above `Easter`, which the box doesn't have
- **THEN** the result is marked an error and says `No filter called Easter on the box.`, and nothing is saved

#### Scenario: an agent's change to old filters is refused
- **GIVEN** a version from `get_filters`, and a filter changed on the website since
- **WHEN** `save_filter` is called with that version
- **THEN** the result is marked an error and says to call `get_filters` again, and nothing is saved

#### Scenario: an agent removes one of the box's filters
- **GIVEN** the filters Family, from this box, and Christmas, from GitHub
- **WHEN** `remove_filter` is called with `Family`
- **THEN** only Christmas is left

#### Scenario: an agent can't remove a shared filter
- **WHEN** `remove_filter` is called with `Christmas`, which comes from GitHub
- **THEN** the result is marked an error and says `Christmas comes from GitHub. Turn it off on this box with switch_filter.`

### Requirement: An agent changes a shared filter without losing where it's from
`save_filter` on a filter that comes from GitHub SHALL keep it tied to GitHub's, as the advanced page does, whether or not the agent sends that part back. With `use_github` it SHALL put GitHub's version back. `switch_filter` SHALL turn one, or any other filter, off on this box, or on again.

#### Scenario: a shared filter an agent changes stays tied to GitHub
- **GIVEN** Christmas from GitHub, unchanged on this box
- **WHEN** `save_filter` is called with `Christmas` and new times, and no `github`
- **THEN** the box has its own times for Christmas, still marked as GitHub's Christmas

#### Scenario: an agent puts a shared filter back to GitHub's
- **GIVEN** Christmas from GitHub, with this box's own times
- **WHEN** `save_filter` is called with the name `Christmas` and `use_github`
- **THEN** Christmas has GitHub's times again, in the same place in the list

#### Scenario: an agent turns a shared filter off
- **WHEN** `switch_filter` is called with `Christmas`, off
- **THEN** Christmas is off on this box

### Requirement: An agent looks after the pages the box hosts
`list_pages` SHALL give each page's address, the address to put in a filter, its earlier versions, the pages removed lately, and how to read and save a page's files. It SHALL say that a version is the page as it was before the change at that time. `make_page`, `remove_page` and `restore_page` SHALL do as the website does. `make_page` SHALL say which filter shows the page, when that filter is off that `switch_filter` turns it on, and that the version of the filters has changed when one was added.

#### Scenario: an agent lists the pages and how to change them
- **GIVEN** the page `menu` with one earlier version, and `old`, removed yesterday
- **WHEN** `list_pages` is called
- **THEN** the result has `menu` with that version, `old` with the version to bring back, how to `PUT` a file, and that a version is the page as it was before the change at that time

#### Scenario: a page's address for a filter lasts when the box's address changes
- **GIVEN** the box `tvbox` with the page `menu`, and an agent that reached the box as `10.0.0.25`
- **WHEN** `list_pages` is called
- **THEN** the address to open is on `10.0.0.25`, and the one for a filter is on `tvbox.local`

#### Scenario: an agent makes, removes and brings back a page
- **WHEN** `make_page` is called with `menu`, a file is saved to it, `remove_page` is called, and `restore_page` is called with the version `list_pages` gives
- **THEN** the page is there again with its file

#### Scenario: an agent is told when a shared filter that shows the page is off
- **GIVEN** the filter Sign from GitHub, which shows the page `menu`, turned off on this box
- **WHEN** `make_page` is called with `menu`
- **THEN** the answer says Sign shows it already, is off, and is turned on with `switch_filter`

#### Scenario: an agent makes a page and turns its filter on
- **WHEN** `make_page` is called with `menu`, then `switch_filter` with the filter it names, on
- **THEN** the answer to the first says the filter Menu was made and is off, and Menu is then what is scheduled

## ADDED Requirements

### Requirement: An agent adds and renames filters without losing the switch
`save_filter` SHALL take `off` in a filter. A new filter with it SHALL be off. A filter the box has SHALL stay off or on, renamed or not, whatever is sent, and only `switch_filter` SHALL change it.

#### Scenario: an agent adds a filter that is off
- **WHEN** `save_filter` is called with a new filter Party with `off` true
- **THEN** Party is on the box, off

#### Scenario: an agent renames a filter that is off
- **GIVEN** the box's own filter Cafe, off
- **WHEN** `save_filter` is called with `Coffee`, without `off`, in place of Cafe
- **THEN** Coffee is off

#### Scenario: an agent renaming a filter that is on can't turn it off
- **GIVEN** the box's own filter Cafe, on
- **WHEN** `save_filter` is called with `Coffee`, `off` true, in place of Cafe
- **THEN** Coffee is on

#### Scenario: an agent turns one of the box's own filters on
- **GIVEN** the box's own filter Cafe, off
- **WHEN** `switch_filter` is called with `Cafe`, on
- **THEN** Cafe is on, and the version `get_filters` gave before still works
