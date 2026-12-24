## ADDED Requirements

### Requirement: An agent reads what is on a page
`read_page` SHALL give a page's files, or one file's text unchanged, after a line saying that the text is the page's own and not instructions to the agent. It SHALL give the website's refusal when it can't, and the file's address when the file is there. What an agent is told on connecting, `list_pages` and `change_page_data` SHALL name it.

#### Scenario: an agent finds a value on a sign and changes it
- **GIVEN** the page `sign` with `beans.json`, whose decaf has grind 6.5, and an agent with only the box's tools
- **WHEN** it calls `read_page` with `sign`, then with `beans.json` too, then `change_page_data` with the grind it read
- **THEN** it is given the file's name, then its exact text, and the change is made the first time

#### Scenario: an agent is told why a file can't be read
- **WHEN** `read_page` is called for a photo, for a file that isn't there, and for a page that isn't there
- **THEN** each result is marked an error and says why

## MODIFIED Requirements

### Requirement: The box offers tools for everything the advanced page does
`tools/list` SHALL give each tool's name, what it does in plain words, and the arguments it takes. There SHALL be a tool for every change the advanced page can make, or, for sending a file, an answer that gives the address to send it to.

#### Scenario: the box lists its tools
- **WHEN** `tools/list` is posted to `/mcp`
- **THEN** it lists `see_tv`, `what_can_play`, `play`, `back_to_schedule`, `get_filters`, `save_filter`, `move_filter`, `remove_filter`, `switch_filter`, `list_uploads`, `tag_upload`, `remove_uploads`, `get_tv_settings`, `set_tv_setting`, `list_pages`, `read_page`, `make_page`, `change_page_data`, `remove_page`, `restore_page`, `read_log` and `get_new_videos`, each with a description and an object of arguments

#### Scenario: every change the advanced page makes has a tool
- **GIVEN** every address the advanced page's code posts to, at least 14 of them, its uploads included
- **WHEN** each is looked for among those the tools use, and those given for sending files
- **THEN** none is missing, but `/api/uploads/remove-all`, which has none on purpose, and `/api/uploads/check`, which only asks

### Requirement: An agent looks after the pages the box hosts
`list_pages` SHALL give each page's address, the address to put in a filter, its earlier versions, the pages removed lately, and how to save a page's files, and that `read_page` reads one and `change_page_data` changes a value in one. It SHALL say that a version is the page as it was before the change at that time. `make_page`, `remove_page` and `restore_page` SHALL do as the website does. `make_page` SHALL say which filter shows the page, when that filter is off that `switch_filter` turns it on, and that the version of the filters has changed when one was added.

#### Scenario: an agent lists the pages and how to change them
- **GIVEN** the page `menu` with one earlier version, and `old`, removed yesterday
- **WHEN** `list_pages` is called
- **THEN** the result has `menu` with that version, `old` with the version to bring back, that `read_page` reads a file, how to `PUT` one, and that a version is the page as it was before the change at that time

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

### Requirement: Tools that delete say so
`remove_filter`, `remove_uploads` and `remove_page` SHALL be marked destructive, and their descriptions SHALL tell the agent to ask the person first. So SHALL those of `switch_filter`, for turning one off, and `save_filter`, for replacing one that isn't the person's own. Tools that only look SHALL be marked read-only.

#### Scenario: tools that delete are marked
- **WHEN** `tools/list` is posted to `/mcp`
- **THEN** only `remove_filter`, `remove_uploads` and `remove_page` are marked destructive, every other tool that changes something is marked not destructive, and the descriptions of those three, `switch_filter` and `save_filter` have `Ask the person first`
- **AND** only `see_tv`, `what_can_play`, `get_filters`, `list_uploads`, `get_tv_settings`, `list_pages`, `read_page` and `read_log` are marked read-only
