## ADDED Requirements

### Requirement: An agent changes a value on a page in one step
`change_page_data` SHALL change values in a page's JSON file as the website does, and give the agent its refusal when one isn't what the agent said it was.

#### Scenario: an agent changes one number on a sign
- **GIVEN** the page `sign` with `beans.json`, whose decaf "Colombian" has grind 6.5
- **WHEN** `change_page_data` is called with `decaf.grind` from 6.5 to 7 and `decaf.name` checked, then again
- **THEN** the first changes only that, and the second is refused, saying `decaf.grind` is 7 now, not 6.5

## MODIFIED Requirements

### Requirement: The box offers tools for everything the advanced page does
`tools/list` SHALL give each tool's name, what it does in plain words, and the arguments it takes. There SHALL be a tool for every change the advanced page can make, or, for sending a file, an answer that gives the address to send it to.

#### Scenario: the box lists its tools
- **WHEN** `tools/list` is posted to `/mcp`
- **THEN** it lists `see_tv`, `what_can_play`, `play`, `back_to_schedule`, `get_filters`, `save_filter`, `move_filter`, `remove_filter`, `switch_filter`, `list_uploads`, `tag_upload`, `remove_uploads`, `get_tv_settings`, `set_tv_setting`, `list_pages`, `make_page`, `change_page_data`, `remove_page`, `restore_page`, `read_log` and `get_new_videos`, each with a description and an object of arguments

#### Scenario: every change the advanced page makes has a tool
- **GIVEN** every address the advanced page's code posts to, at least 14 of them, its uploads included
- **WHEN** each is looked for among those the tools use, and those given for sending files
- **THEN** none is missing, but `/api/uploads/remove-all`, which has none on purpose, and `/api/uploads/check`, which only asks

### Requirement: An agent looks after the pages the box hosts
`list_pages` SHALL give each page's address, the address to put in a filter, its earlier versions, the pages removed lately, and how to read and save a page's files, and that `change_page_data` changes a value in one. It SHALL say that a version is the page as it was before the change at that time. `make_page`, `remove_page` and `restore_page` SHALL do as the website does. `make_page` SHALL say which filter shows the page, when that filter is off that `switch_filter` turns it on, and that the version of the filters has changed when one was added.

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
