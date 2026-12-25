## MODIFIED Requirements

### Requirement: Takes a picture of the TV
The player SHALL, when asked, have mpv save what it draws on the TV (the picture as turned for the TV, with the address code and the time and weather strip when they are up) as a JPEG in `/run/tvbox/tv.jpg`, and answer with its bytes and how far mpv turns the picture. When mpv can't take one or the file can't be read, it SHALL answer nothing and log `WARNING: Couldn't take a picture of the TV: <why>`.

#### Scenario: the box takes a picture of what is on the TV
- **GIVEN** a box playing with the TV portrait
- **WHEN** it is asked for a picture of the TV
- **THEN** mpv is told `screenshot-to-file /run/tvbox/tv.jpg window`
- **AND** the answer is that file's bytes, turned 270
- **AND** with the TV landscape it is turned 0, and with portrait turned over it is turned 90

#### Scenario: no picture of the TV when mpv can't take one
- **GIVEN** something playing, and mpv refusing to take a screenshot
- **WHEN** the box is asked for a picture of the TV
- **THEN** it answers nothing and logs `WARNING: Couldn't take a picture of the TV: ` with mpv's reason

## ADDED Requirements

### Requirement: Says why the TV is black
Asked for a picture of the TV while no filter plays, or nothing in what plays is there or fits, the player SHALL answer that the TV is black and why, and whether its address code is up. While it keeps the screen asleep with the device it follows, it SHALL answer that the TV is asleep. It SHALL NOT ask mpv or log a warning then.

#### Scenario: a black TV has no picture, and that is not a fault
- **GIVEN** black picked by hand
- **WHEN** the box is asked for a picture of the TV
- **THEN** it answers `The TV is black: nothing is on now.`
- **AND** mpv isn't asked, and no warning is logged
- **AND** just after starting, before it knows what to show, it doesn't say so

#### Scenario: a TV with nothing to play says why it is black
- **GIVEN** a filter on now with nothing in it
- **WHEN** the box is asked for a picture of the TV
- **THEN** it answers `The TV is black: Nothing in ` and the rest of the logged reason

#### Scenario: a website with no picture yet is why the TV is black
- **GIVEN** a website filter on now whose page can't be loaded
- **WHEN** the box is asked for a picture of the TV
- **THEN** it answers `The TV is black: its website has no picture yet.`
