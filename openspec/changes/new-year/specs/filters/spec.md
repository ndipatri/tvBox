## MODIFIED Requirements

### Requirement: The box keeps its playlists, in order
The box's playlists SHALL be one list, in the order saved in `filters.json` in the video folder: its own playlists, and GitHub playlists, each either following GitHub (saved as a marker, `{"github": <name>}`, and taking GitHub's playlist of that name from `github-filters.json`) or edited on the box (saved in full with `"github": <name>`, and kept as saved whatever GitHub does). GitHub playlists not in the list SHALL come after it, in `github-filters.json`'s order. A marker whose GitHub playlist is gone SHALL be skipped; an edited GitHub playlist SHALL stay when GitHub drops it. Each playlist has a name, its items, its folders, what it leaves out, its websites and its schedule entries. A box's own playlist with a GitHub playlist's name, ignoring case, SHALL be left out and logged once. The website SHALL list the box's playlists in that one order, each GitHub one marked with its GitHub name, and as edited when it is the box's version, and GitHub's playlists as GitHub has them.

#### Scenario: the website lists the playlists
- **GIVEN** `filters.json` holding Late, then a marker for Thanksgiving, then Party, and `github-filters.json` holding Halloween kid, then Thanksgiving
- **WHEN** the website is asked for the playlists
- **THEN** it answers with the box's playlists Late, Thanksgiving (GitHub's, marked `github`, not edited), Party, then Halloween kid (GitHub's, marked), each with its folders and schedule entries
- **AND** with GitHub's playlists Halloween kid, then Thanksgiving, as GitHub has them

#### Scenario: custom playlists come before the GitHub playlists
- **GIVEN** the starting playlists from GitHub, and a custom playlist Party, with the folder `halloween`, on Oct 1–31 from 17:00 to 23:00
- **WHEN** the scheduler decides what to show at 6:00 PM on Oct 20, 2026
- **THEN** Party plays, with the status `Party (scheduled until 11:00 PM)`
- **AND** the box's playlists are, in order, Party, Halloween kid, Halloween grownup, Thanksgiving, New Year and Christmas

#### Scenario: a custom playlist named like a GitHub playlist is left out and logged
- **GIVEN** the starting playlists from GitHub, and `filters.json` holding a custom playlist called `halloween KID` (the folder `x`, Jan 1–Dec 31), then Party
- **WHEN** the box reads the playlists twice
- **THEN** the custom playlists are just Party
- **AND** `ERROR: Ignoring playlist 1 (halloween KID): GitHub has a playlist called Halloween kid.` is logged once

#### Scenario: a GitHub playlist edited on a box keeps the box's version
- **GIVEN** the starting playlists from GitHub, and `filters.json` holding Christmas edited on the box: the folder `christmas`, Fridays in December, 17:00–23:00
- **WHEN** the box reads the playlists
- **THEN** Christmas is the box's version, marked as a GitHub playlist and edited, in the place of GitHub's
- **AND** it plays on Friday Dec 11, 2026 at 8 PM, but not on Monday Dec 7
- **AND** after GitHub's Christmas changes to Dec 15–31, the box's Christmas is still Fridays in December

#### Scenario: a GitHub playlist can sit anywhere in the box's order
- **GIVEN** the starting playlists from GitHub, and `filters.json` holding a marker for Thanksgiving, then Party (the folder `halloween`, Nov 1–30, 17:00–23:00)
- **WHEN** the scheduler decides what to show at 8 PM on Friday Nov 20, 2026
- **THEN** Thanksgiving plays
- **AND** the box's playlists are, in order, Thanksgiving, Party, Halloween kid, Halloween grownup, New Year and Christmas

#### Scenario: a new GitHub playlist arrives at the bottom
- **GIVEN** `filters.json` holding Party, then a marker for Christmas
- **AND** `github-filters.json` holding Halloween kid, Christmas, then Easter
- **WHEN** the box reads the playlists
- **THEN** they are, in order, Party, Christmas, Halloween kid, Easter

#### Scenario: a GitHub playlist GitHub drops leaves the box unless edited there
- **GIVEN** `filters.json` holding a marker for Easter, then Christmas edited on the box, then Party
- **AND** `github-filters.json` holding only Halloween kid
- **WHEN** the box reads the playlists
- **THEN** they are, in order, Christmas (the box's), Party, Halloween kid

### Requirement: The GitHub playlists are today's seasons
The repo's GitHub playlists (`playlists/filters.json`; "the starting playlists" in other scenarios) SHALL be Halloween kid and grownup at today's days and times, Thanksgiving on its days in the evening only, New Year from the evening of New Year's Eve until 1 am and on the evening of New Year's Day, and Christmas every evening in December. New Year SHALL come before Christmas, so that it plays instead on New Year's Eve. The snowy village SHALL have its own folder, `christmas-village`, so a box can leave it out with a playlist of its own.

#### Scenario: the GitHub playlists are today's seasons
- **GIVEN** the repo's `playlists/filters.json`
- **WHEN** the box reads them
- **THEN** all five are usable, in this order:
  - Halloween kid: the folders `halloween`, `halloween-kid`; Oct 1–31, 05:00–07:00 and 17:00–19:30;
  - Halloween grownup: the folders `halloween`, `halloween-grownup`; Oct 1–31, 19:30–23:00;
  - Thanksgiving: the folder `thanksgiving`; Fridays and Saturdays from Nov 1 to `11-4thu`, plus `11-4thu-1` and `11-4thu`; 17:00–23:00
  - New Year: the folder `new-year`; Dec 31, 17:00–01:00, and Jan 1, 17:00–23:00
  - Christmas: the folders `christmas`, `christmas-village`; Dec 1–31, 17:00–23:00

#### Scenario: Christmas: every evening in December, 5 to 11 pm
- **GIVEN** the starting playlists
- **WHEN** the scheduler checks each day of December in 2026 and 2027, and Nov 30 and Jan 1
- **THEN** Christmas is scheduled at 8 PM on every December day up to Dec 30, Dec 24 and 25 included, and New Year on Dec 31
- **AND** not at 4 PM or 11:30 PM, and not on Nov 30 or Jan 1

#### Scenario: Christmas plays the village from its own folder
- **GIVEN** the starting playlists, `christmas/mochi.mp4` and `christmas/village/snow.mp4`
- **WHEN** Christmas plays three items
- **THEN** they are `christmas/mochi.mp4`, `christmas/village/snow.mp4`, then `christmas/mochi.mp4` again

#### Scenario: a box can leave the village out of Christmas
- **GIVEN** the starting playlists, `christmas/mochi.mp4`, `christmas/village/snow.mp4`, and the custom playlist Christmas no village (the folder `christmas`; Dec 1–31, 17:00–23:00)
- **WHEN** the scheduler checks Dec 10 at 8 PM, and Christmas no village plays two items
- **THEN** Christmas no village is scheduled
- **AND** both items are `christmas/mochi.mp4`

#### Scenario: New Year: New Year's Eve until 1 am, and New Year's Day until 11 pm
- **GIVEN** the starting playlists
- **WHEN** the scheduler checks Dec 30 to Jan 2 in the winters that start in 2026, 2027 and 2028
- **THEN** New Year is scheduled from 5 PM on Dec 31 until 1 AM on Jan 1, and from 5 PM to 11 PM on Jan 1
- **AND** at no other time

#### Scenario: on New Year's Eve, New Year plays instead of Christmas
- **GIVEN** the starting playlists, `christmas/mochi.mp4` and `new-year/party.mp4`
- **WHEN** the scheduler checks 8 PM on Dec 30 and Dec 31, 2026, and New Year plays two items
- **THEN** Christmas is scheduled on Dec 30, and New Year on Dec 31
- **AND** both items are `new-year/party.mp4`
