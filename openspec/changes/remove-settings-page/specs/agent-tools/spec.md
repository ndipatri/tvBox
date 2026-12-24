# agent-tools: changes

## ADDED Requirements

### Requirement: Every change the box takes has a tool
`tools/list` SHALL give each tool's name, what it does in plain words, and the arguments it takes. There SHALL be a tool for every change the box's website takes, or, for sending a file, an answer that gives the address to send it to, but for the visitor page's own steps.

#### Scenario: the box lists its tools
- **WHEN** `tools/list` is posted to `/mcp`
- **THEN** it lists `see_tv`, `what_can_play`, `play`, `back_to_schedule`, `get_filters`, `save_filter`, `move_filter`, `remove_filter`, `switch_filter`, `list_uploads`, `see_uploads`, `tag_upload`, `remove_uploads`, `get_tv_settings`, `set_tv_setting`, `list_pages`, `read_page`, `make_page`, `change_page_data`, `remove_page`, `restore_page`, `read_log` and `get_new_videos`, each with a description and an object of arguments

#### Scenario: every change the box takes has a tool
- **GIVEN** every address the website takes a `POST` at, at least 18 of them, uploads included
- **WHEN** each is looked for among those the tools use, and those given for sending files
- **THEN** none is missing, but `/api/visitor/play` and `/api/uploads/check`, the visitor page's own steps

## MODIFIED Requirements

### Requirement: An agent changes a shared filter without losing where it's from
`save_filter` on a filter that comes from GitHub SHALL keep it tied to GitHub's, whether or not the agent sends that part back. With `use_github` it SHALL put GitHub's version back. `switch_filter` SHALL turn one, or any other filter, off on this box, or on again.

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

### Requirement: An agent changes the TV settings
`get_tv_settings` SHALL give every setting of the TV, with what helps to choose: roboPower's reading and the address on the code. `set_tv_setting` SHALL change one of `orientation`, `upside_down`, `tilt_switch`, `follow_device`, `show_address` or `time_and_weather` for each call, and keep any part of it that isn't given. It SHALL refuse a call with none or more than one.

#### Scenario: an agent reads the TV settings
- **WHEN** `get_tv_settings` is called
- **THEN** the result has all six settings as they are now, roboPower's reading and whether it is above the threshold, and the address on the code

#### Scenario: an agent changes each TV setting
- **WHEN** `set_tv_setting` is called once for each of the six: turned to landscape, upside down, a tilt switch, a device to follow, the address shown, and the time and weather shown
- **THEN** `get_tv_settings` gives each as it was set

#### Scenario: an agent changes one part of a TV setting
- **GIVEN** the tilt switch on, the device followed, the address shown, and the time and weather shown
- **WHEN** `set_tv_setting` is called for the tilt switch the wrong way round, then a threshold of 900, then the address on a dark screen, then the place `Portland, OR`
- **THEN** each part is changed, and each of the four is still on

#### Scenario: the picture is turned over for the way the TV faces
- **GIVEN** a TV turned to landscape
- **WHEN** `set_tv_setting` is called with `upside_down` on and no orientation
- **THEN** the picture is turned over for landscape, and not for portrait

#### Scenario: two TV settings at once are refused
- **WHEN** `set_tv_setting` is called with `orientation` and `upside_down`
- **THEN** the result is marked an error and says `Change one setting at a time.`, and neither changes

#### Scenario: a TV setting must be named
- **WHEN** `set_tv_setting` is called with nothing
- **THEN** the result is marked an error and says `Say which setting to change.`

### Requirement: An agent reads the log and gets new videos
`read_log` SHALL give the last lines of the box's log. `get_new_videos` SHALL start a check of GitHub.

#### Scenario: an agent reads the log
- **GIVEN** a log ending `Now showing: Christmas`
- **WHEN** `read_log` is called
- **THEN** the result has that line

#### Scenario: an agent checks for new videos
- **WHEN** `get_new_videos` is called
- **THEN** a sync starts, and the result says `Checking GitHub for new videos. New ones play within a minute or two.`

## REMOVED Requirements

### Requirement: The box offers tools for everything the advanced page does
**Reason**: The settings page is gone.
**Migration**: "Every change the box takes has a tool" takes its place: it goes by what the box takes, not by a page.
