## ADDED Requirements

### Requirement: An agent sees what an upload looks like
`see_uploads` SHALL give a small picture of each upload named, up to 8, each after its name. One that can't be shown, or not within 45 seconds of the call, SHALL say so in its place. A name that isn't an upload SHALL refuse the call. `list_uploads` and `remove_uploads` SHALL name the tool.

#### Scenario: an agent sees the uploads it names
- **GIVEN** the uploads `00001-a.jpg`, `00002-b.mp4` and `00003-bad.jpg`, of which the last isn't really a picture
- **WHEN** `see_uploads` is called with all three
- **THEN** the result has each name in turn, the first two followed by a picture, and the third by why there is none

#### Scenario: an agent gets the pictures made in time
- **WHEN** `see_uploads` is called with three, and the first two take the box 50 seconds
- **THEN** the result has those two, and says the box ran out of time for the third

#### Scenario: an agent can't see what isn't an upload
- **WHEN** `see_uploads` is called with an upload and `filters.json`, with nothing, and with nine
- **THEN** each is refused, saying why, and no picture is made

## MODIFIED Requirements

### Requirement: The box offers tools for everything the advanced page does
`tools/list` SHALL give each tool's name, what it does in plain words, and the arguments it takes. There SHALL be a tool for every change the advanced page can make, or, for sending a file, an answer that gives the address to send it to.

#### Scenario: the box lists its tools
- **WHEN** `tools/list` is posted to `/mcp`
- **THEN** it lists `see_tv`, `what_can_play`, `play`, `back_to_schedule`, `get_filters`, `save_filter`, `move_filter`, `remove_filter`, `switch_filter`, `list_uploads`, `see_uploads`, `tag_upload`, `remove_uploads`, `get_tv_settings`, `set_tv_setting`, `list_pages`, `read_page`, `make_page`, `change_page_data`, `remove_page`, `restore_page`, `read_log` and `get_new_videos`, each with a description and an object of arguments

#### Scenario: every change the advanced page makes has a tool
- **GIVEN** every address the advanced page's code posts to, at least 14 of them, its uploads included
- **WHEN** each is looked for among those the tools use, and those given for sending files
- **THEN** none is missing, but `/api/uploads/remove-all`, which has none on purpose, and `/api/uploads/check`, which only asks

### Requirement: Tools that delete say so
`remove_filter`, `remove_uploads` and `remove_page` SHALL be marked destructive, and their descriptions SHALL tell the agent to ask the person first. So SHALL those of `switch_filter`, for turning one off, and `save_filter`, for replacing one that isn't the person's own. Tools that only look SHALL be marked read-only.

#### Scenario: tools that delete are marked
- **WHEN** `tools/list` is posted to `/mcp`
- **THEN** only `remove_filter`, `remove_uploads` and `remove_page` are marked destructive, every other tool that changes something is marked not destructive, and the descriptions of those three, `switch_filter` and `save_filter` have `Ask the person first`
- **AND** only `see_tv`, `what_can_play`, `get_filters`, `list_uploads`, `see_uploads`, `get_tv_settings`, `list_pages`, `read_page` and `read_log` are marked read-only
