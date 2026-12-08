# Spec Delta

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
- **GIVEN** mpv refuses to take a screenshot
- **WHEN** the box is asked for a picture of the TV
- **THEN** it answers nothing and logs `WARNING: Couldn't take a picture of the TV: ` with mpv's reason
