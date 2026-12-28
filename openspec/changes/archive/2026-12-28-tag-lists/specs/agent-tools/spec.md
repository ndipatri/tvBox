## MODIFIED Requirements

### Requirement: Every change the box takes has a tool
`tools/list` SHALL give each tool's name, what it does in plain words, and the arguments it takes. There SHALL be a tool for every change the box's website takes, or, for sending a file, an answer that gives the address to send it to, but for the visitor page's own steps and the chat's.

#### Scenario: the box lists its tools
- **WHEN** `tools/list` is posted to `/mcp`
- **THEN** it lists `see_tv`, `what_can_play`, `play`, `back_to_schedule`, `get_playlists`, `save_playlist`, `move_playlist`, `remove_playlist`, `switch_playlist`, `list_uploads`, `see_uploads`, `tag_upload`, `list_tags`, `rename_tag`, `remove_tag`, `remove_uploads`, `get_tv_settings`, `set_tv_setting`, `list_pages`, `read_page`, `make_page`, `change_page_data`, `remove_page`, `restore_page`, `read_log` and `get_new_videos`, each with a description and an object of arguments

#### Scenario: every change the box takes has a tool
- **GIVEN** every address the website takes a `POST` at, at least 18 of them, uploads included
- **WHEN** each is looked for among those the tools use, and those given for sending files
- **THEN** none is missing, but `/api/visitor/play` and `/api/uploads/check`, the visitor page's own steps, and the chat's

#### Scenario: the chat can't be used as a tool
- **GIVEN** every address the chat takes a `POST` at, at least 5 of them
- **WHEN** each is looked for among those the tools use, and those given for sending files
- **THEN** none is there

## ADDED Requirements

### Requirement: An agent looks after the tags

`list_tags` SHALL give what `GET /api/tags/all` does. `rename_tag` SHALL rename a tag everywhere and `remove_tag`, marked as one that deletes, SHALL take it off everything. A refusal SHALL reach the agent in the box's words.

#### Scenario: an agent renames and deletes a tag
- **GIVEN** an upload tagged `babies`
- **WHEN** an agent calls `rename_tag` with `babies` to `twins`, then `remove_tag` with `twins`
- **THEN** `list_tags` gives `twins` and then neither, and the upload is still on the box

#### Scenario: an agent can't change a tag from GitHub
- **WHEN** `remove_tag` is called with `christmas`
- **THEN** the result is marked an error and says the tag comes from GitHub
