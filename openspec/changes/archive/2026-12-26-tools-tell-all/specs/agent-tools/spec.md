## MODIFIED Requirements

### Requirement: Tools that delete say so
`remove_filter`, `remove_uploads` and `remove_page` SHALL be marked destructive, and their descriptions SHALL tell the agent to ask the person first. So SHALL those of `switch_filter`, for turning one off, and `save_filter`, for replacing one that isn't the person's own. Tools that only look SHALL be marked read-only.

#### Scenario: tools that delete are marked
- **WHEN** `tools/list` is posted to `/mcp`
- **THEN** only `remove_filter`, `remove_uploads` and `remove_page` are marked destructive, every other tool that changes something is marked not destructive, and the descriptions of those three, `switch_filter` and `save_filter` have `Ask the person first`
- **AND** only `see_tv`, `what_can_play`, `get_filters`, `list_uploads`, `see_uploads`, `get_tv_settings`, `list_pages`, `read_page`, `about_box`, `read_guide` and `read_log` are marked read-only

### Requirement: An agent plays something for a while
`play` SHALL take tags, filters, single items, or black, as `what_can_play` names them, and how long: a number of minutes, `schedule` or `cleared`. `what_can_play` SHALL give the filters, the tags, and apart from those the tags of the videos shared from GitHub, so that part of a filter can be played, and every video and photo on the box: its name, tags, kind and shape, whether it suits the way the TV faces, and for a video from GitHub what it shows and its length. `play` SHALL refuse an item that isn't on the box or wouldn't show, and say why. How long SHALL be required. `back_to_schedule` SHALL end any pick.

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

#### Scenario: an agent finds a video from GitHub by what it shows
- **GIVEN** the video `christmas/santa.mp4`, which GitHub describes as `Mochi, Santa's helper`, and the upload `photos/00001-us.jpg` tagged `family`
- **WHEN** `what_can_play` is called
- **THEN** it has both, the first with that description, its length and the tag `christmas`, the second with the tags `upload` and `family`, each with its shape and whether it suits the TV

#### Scenario: an agent plays one video by itself
- **GIVEN** the videos `christmas/santa.mp4` and `christmas/snow.mp4`
- **WHEN** `play` is called with the item `christmas/santa.mp4` for 10 minutes
- **THEN** only that is picked, and the result says `Showing christmas/santa.mp4 until 6:10 PM`

#### Scenario: an item that wouldn't show is refused
- **GIVEN** a portrait TV, the landscape video `christmas/wide.mp4`, and the upload `photos/00001-odd.jpg`, which can't be measured
- **WHEN** `play` is called with each, and with `christmas/none.mp4`
- **THEN** each is refused with why, and nothing is picked

#### Scenario: an agent looks before it says something isn't there
- **WHEN** an agent connects
- **THEN** its instructions say to look for a video or photo in `what_can_play`, by what it shows, before saying it isn't there

### Requirement: An agent reads the filters and every tag
`get_filters` SHALL give the box's filters in order, GitHub's own, those off on this box, every tag in use, what each filter plays now by name, and a version. An item that doesn't suit the way the TV faces SHALL be left out of what a filter plays.

#### Scenario: an agent reads the filters with every tag in use
- **GIVEN** a video tagged `halloween-kid`, named by a GitHub filter, and an upload tagged `family`
- **WHEN** `get_filters` is called
- **THEN** the result has the filters, the version, and both tags

#### Scenario: an agent reads what each filter plays
- **GIVEN** the filter Christmas with a portrait and a landscape video, on a portrait TV, and the filter Sign with only a web page
- **WHEN** `get_filters` is called
- **THEN** Christmas plays the portrait one, and Sign no items
- **AND** a filter sent back to `save_filter` as `get_filters` gave it is taken

### Requirement: An agent reads the log and gets new videos
`read_log` SHALL give the last 20 lines of the box's log, or as many as asked, up to 200, and with some words given, only the lines that have them. `get_new_videos` SHALL start a check of GitHub.

#### Scenario: an agent reads the log
- **GIVEN** a log ending `Now showing: Christmas`
- **WHEN** `read_log` is called
- **THEN** the result has that line

#### Scenario: an agent checks for new videos
- **WHEN** `get_new_videos` is called
- **THEN** a sync starts, and the result says `Checking GitHub for new videos. New ones play within a minute or two.`

#### Scenario: an agent looks for something in the log
- **GIVEN** a log of 300 lines, three of them with `sync:`
- **WHEN** `read_log` is called for lines with `SYNC:`, then for 200 lines
- **THEN** the first gives those three, and the second the last 200

## ADDED Requirements

### Requirement: Everything the box can be asked has a tool
Every address the website answers with `GET` SHALL be asked by some tool, unless it gives only what another one does or what only the chat's owner may see.

#### Scenario: everything the box answers has a tool
- **WHEN** the website's addresses are compared with the ones the tools ask
- **THEN** only the visitor page's own, `/api/uploads`, is left over

### Requirement: An agent sees a frame of any video
`see_uploads` SHALL also take the videos from GitHub, by the names `what_can_play` gives.

#### Scenario: an agent sees a video from GitHub
- **GIVEN** the video `christmas/santa.mp4`
- **WHEN** `see_uploads` is called with it
- **THEN** the result has one frame of it

### Requirement: An agent reads about the box itself
`about_box` SHALL give the box's name and addresses, its date, time and time zone, how long a photo stays on, the free space, when GitHub was last checked and how that went, the commit the box has, whether its software is older than that and so needs setup, and the videos set aside because GitHub no longer has them. It SHALL give nothing of the chat's key, PIN or spending. What isn't known SHALL be `null`.

#### Scenario: an agent reads about the box
- **GIVEN** a box whose last check of GitHub worked, whose software is from an older commit, and with `christmas/old.mp4` set aside
- **WHEN** `about_box` is called
- **THEN** the result has all of that, with `needs_setup` true

#### Scenario: a box that never checked GitHub says so
- **GIVEN** a box with no note of a check
- **WHEN** `about_box` is called
- **THEN** the check and `needs_setup` are `null`, and the rest is there

#### Scenario: the chat's secrets are in no tool
- **GIVEN** a box with a chat key and PIN saved
- **WHEN** every tool that only looks is called
- **THEN** none of the results has any of what is saved with them

### Requirement: An agent reads the guide
`read_guide` SHALL give the names of the sections of the box's guide, the repo's README, and with one named its text.

#### Scenario: an agent reads a section of the guide
- **GIVEN** a guide with the sections `Set it up` and `What you need`
- **WHEN** `read_guide` is called with nothing, then with `what you need`, then with `Nonsense`
- **THEN** the first gives both names, the second only that section's text, and the third is refused with the names
