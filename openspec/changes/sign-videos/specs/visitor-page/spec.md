# Spec Delta

## MODIFIED Requirements

### Requirement: The visitor page is the only one
The visitor page SHALL be the only page of the box's own website but for the owner's chat (`/chat`) and the page for choosing a page's video (`/video`). It SHALL link to the chat only when the chat is set up, and never to `/video`. Everything else SHALL be done by an agent, the chat's included, or with plain HTTP, and there SHALL be no page of settings.

#### Scenario: the visitor page is the only one
- **WHEN** a browser opens `/advanced`, where the settings page was
- **THEN** it gets 404 `Not found.`
- **AND** the visitor page has no link to it

#### Scenario: the easy page links to a chat that is set up
- **GIVEN** a box whose chat is set up
- **WHEN** a phone opens `/`
- **THEN** below **Back to the schedule** it shows the link **Ask the box**, which opens `/chat`

#### Scenario: visitors aren't sent to the chat
- **GIVEN** a box whose chat isn't set up, or a phone that can't find out
- **WHEN** the phone opens `/`
- **THEN** the link isn't shown

## ADDED Requirements

### Requirement: The box has a page for choosing a page's video
`/video` SHALL be opened for one page the box hosts, and a file of that page to go back to. It SHALL show every video on the box with a picture, and its title and length where the box knows them or else its file's name, and a button for one from the phone. Choosing one SHALL put it on the page, showing how far it is, and then go back to that file with the video's name in the address.

#### Scenario: a video on the box is chosen for a page
- **GIVEN** `/video` opened for `mochi-cafe`, to go back to `grind.html`
- **WHEN** Snowy window is chosen
- **THEN** it says how far it is, and then goes to `grind.html` on `mochi-cafe` with the new video's name
- **AND** the sign, the playlists and what is on the TV are as they were

#### Scenario: a phone's video is chosen for a page
- **GIVEN** `/video` opened for `mochi-cafe`
- **WHEN** a video of 20 seconds is picked from the phone
- **THEN** it is sent and made, and the page goes back with its name

### Requirement: The page for choosing a video does nothing else
`/video` SHALL change nothing but put the chosen video on the page, and SHALL say why when one is refused. It SHALL go back nowhere but to the page it was opened for, and SHALL say that anyone on the Wi‑Fi can see what is put there.

#### Scenario: the page for choosing says why a video is refused
- **GIVEN** `/video` opened for `mochi-cafe`
- **WHEN** a video over 2 minutes is chosen
- **THEN** it stays and says what the box said, and another can be chosen

#### Scenario: the page for choosing goes back only to its page
- **WHEN** `/video` is opened for a page that isn't there, or to go back to `https://example.com/`, `//example.com` or `../bakery/index.html`
- **THEN** it answers 404 `Not found.`
