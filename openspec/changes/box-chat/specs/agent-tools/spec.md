# agent-tools Specification

## MODIFIED Requirements

### Requirement: Every change the box takes has a tool
`tools/list` SHALL give each tool's name, what it does in plain words, and the arguments it takes. There SHALL be a tool for every change the box's website takes, or, for sending a file, an answer that gives the address to send it to, but for the visitor page's own steps and the chat's.

#### Scenario: the box lists its tools
- **WHEN** `tools/list` is posted to `/mcp`
- **THEN** it lists `see_tv`, `what_can_play`, `play`, `back_to_schedule`, `get_filters`, `save_filter`, `move_filter`, `remove_filter`, `switch_filter`, `list_uploads`, `see_uploads`, `tag_upload`, `remove_uploads`, `get_tv_settings`, `set_tv_setting`, `list_pages`, `read_page`, `make_page`, `change_page_data`, `remove_page`, `restore_page`, `read_log` and `get_new_videos`, each with a description and an object of arguments

#### Scenario: every change the box takes has a tool
- **GIVEN** every address the website takes a `POST` at, at least 18 of them, uploads included
- **WHEN** each is looked for among those the tools use, and those given for sending files
- **THEN** none is missing, but `/api/visitor/play` and `/api/uploads/check`, the visitor page's own steps, and the chat's

#### Scenario: the chat can't be used as a tool
- **GIVEN** every address the chat takes a `POST` at, at least 5 of them
- **WHEN** each is looked for among those the tools use, and those given for sending files
- **THEN** none is there

### Requirement: An agent plays something for a while
`play` SHALL take tags, filters or black, as `what_can_play` names them, and how long: a number of minutes, `schedule` or `cleared`. `what_can_play` SHALL give the filters, the tags, and apart from those the tags of the videos shared from GitHub, so that part of a filter can be played. How long SHALL be required. `back_to_schedule` SHALL end any pick.

#### Scenario: an agent plays a filter for an hour
- **GIVEN** it is Monday, December 21, 2026 at 6:00 PM
- **WHEN** `play` is called with the filter `Christmas` for 60 minutes
- **THEN** Christmas is picked until 7:00 PM, and the result says so

#### Scenario: an agent can play part of a GitHub filter
- **GIVEN** the GitHub filter Christmas with the tags `christmas` and `christmas-village`, each with a video, and an upload tagged `family`
- **WHEN** `what_can_play` is called, then `play` with the tag `christmas-village` for 10 minutes
- **THEN** the first gives `family` and `upload` as tags, and `christmas` and `christmas-village` as those from GitHub
- **AND** only `christmas-village` is picked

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

### Requirement: An agent sees the TV
`see_tv` SHALL answer the status line and a picture of the TV as a JPEG, saying by how many degrees clockwise the picture is turned, and that this is how the TV hangs and nothing to fix. When the TV is black or asleep it SHALL give the status line and why, and say that nothing is wrong with the box. When there's no picture for another reason it SHALL give the status line and say that it can't see the TV.

#### Scenario: an agent sees what is on the TV
- **GIVEN** Christmas playing on a TV whose picture is turned 90 degrees
- **WHEN** `see_tv` is called
- **THEN** the result has the status line, the JPEG, and `turned 90 degrees clockwise, because of how the TV hangs. People see it upright, so there is nothing to fix.`

#### Scenario: an agent is told when the TV can't be seen
- **GIVEN** a box that can't take a picture of the TV
- **WHEN** `see_tv` is called
- **THEN** the result has the status line and `Can't see the TV right now.`, no picture, and isn't an error

#### Scenario: an agent is told when the TV is black
- **GIVEN** a box with nothing scheduled until 5:00 PM
- **WHEN** `see_tv` is called
- **THEN** the result has the status line, `The TV is black: nothing is on now.` and that nothing is wrong with the box, and no picture

## ADDED Requirements

### Requirement: A whole number may come as text
Where a tool takes a whole number and not that text, the box SHALL take text that is only digits, with or without a minus sign, as that number, in lists and objects too. Any other text there SHALL be refused, saying what is taken. Where a tool takes text, text SHALL stay text.

#### Scenario: a whole number sent as text is taken
- **GIVEN** it is 6:00 PM
- **WHEN** `play` is called with `Christmas` until `"60"`, then `save_filter` with a website's `refreshMinutes` as `"5"`
- **THEN** Christmas is picked until 7:00 PM, the log has `"until":60`, and the filter is saved with 5

#### Scenario: text that isn't a whole number is still refused
- **WHEN** `play` is called until an empty text, `soon`, `2.5`, `"10"` with its quotes, a space, `1e3`, `0x10`, or 30 digits
- **THEN** each is refused with `play: until must be a whole number, or "schedule" or "cleared".`, and nothing is picked

#### Scenario: text stays text where a tool takes text
- **GIVEN** a page's file with the text `"7"` in it
- **WHEN** `change_page_data` changes it from `"7"` to `"8"`
- **THEN** the file has the text `"8"`

### Requirement: An agent is told when a changed page shows
The answers of `change_page_data` and `restore_page`, when done, SHALL say that a page on the TV shows the change by itself in about 20 seconds.

#### Scenario: an agent is told when a changed page shows
- **GIVEN** the page `menu` with a price in `menu.json`
- **WHEN** `change_page_data` changes the price, and `restore_page` brings the page back after it was removed
- **THEN** each result ends with `in about 20 seconds, by itself.`
