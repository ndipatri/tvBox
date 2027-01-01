# Spec Delta

## MODIFIED Requirements

### Requirement: Keeps its address on the TV while something plays
While something plays and the address code is switched on, the box SHALL keep a QR code of its chat's address (`http://<its IPv4 address>/chat`) on top of the picture in the viewer's bottom-right corner, left up from item to item without being redrawn. It SHALL also keep it up while the screen is black because nothing in what is playing (an override or a scheduled playlist) is there or fits the TV, redrawing it there only for a new address. It SHALL take it away only when switched off, with no address, or on a black chosen on the website or by the schedule (nothing playing) unless the box is set to keep it up on a dark screen, and put it back straight away after a turn or being switched back on. It SHALL also take it away while the picture of a page whose website hides the address code is on screen, and draw it again as soon as the next item that isn't one starts.

#### Scenario: the address code stays up while items play
- **GIVEN** the box at 10.0.0.25 with the address code on, playing the uploads a and b, 10 seconds each
- **WHEN** a starts, and a minute passes with a and b taking turns
- **THEN** mpv is told to draw the code of `http://10.0.0.25/chat` when a starts
- **AND** it is up every second of that minute, and is not drawn again as each item starts

#### Scenario: the address code sits bottom-right however the TV faces
- **GIVEN** a 1920×1080 panel and a 120-pixel code
- **WHEN** the picture is turned 0, 90, 180 or 270 degrees
- **THEN** the code is upright, 24 pixels in from the bottom-right corner as people see it, each time

#### Scenario: the address code is a QR code of the box's address
- **GIVEN** `qrencode`'s text output for `http://10.0.0.25/chat`
- **WHEN** the box makes the code
- **THEN** each dark module is black and each light one white, every module the same whole number of pixels, inside a white border two modules wide
- **AND** the whole code is at most 120 pixels square, each module at least 4 pixels, for `http://192.168.100.125/chat` too

#### Scenario: the address code follows a new address
- **GIVEN** the box showing the code of `http://10.0.0.25/chat`
- **WHEN** the router gives it 10.0.0.31 and the next item starts
- **THEN** the code drawn is of `http://10.0.0.31/chat`

#### Scenario: no address code without an address or when switched off
- **GIVEN** the box with no network address, or with the address code switched off
- **WHEN** an item plays
- **THEN** no code is drawn
- **AND** once it is switched back on, it is drawn within a second and stays up

#### Scenario: no address code on a black screen chosen on the website or by the schedule
- **GIVEN** the box showing the address code
- **WHEN** black is picked by hand, or nothing is scheduled, with the dark-screen switch off
- **THEN** the screen is black and the code is taken away straight away, and stays away

#### Scenario: the address code stays up on a black screen when nothing fits
- **GIVEN** the box showing the address code, playing portrait uploads
- **WHEN** the TV is turned landscape, so nothing playing fits and the screen goes black
- **THEN** the code is drawn again in the new corner straight away, and stays up without being redrawn
- **AND** a new address draws it again for that address, and no address takes it away
- **AND** with every upload removed, the code is up on the black screen from the start

#### Scenario: setup installs qrencode for the address code
- **GIVEN** a fresh box
- **WHEN** setup runs
- **THEN** it installs `qrencode`

#### Scenario: the address code stays up on a dark screen when the box is set to
- **GIVEN** the box at 10.0.0.25 with the address code on and "keep the address up when the screen is dark" on
- **WHEN** nothing is scheduled, and then black is picked by hand
- **THEN** the code of `http://10.0.0.25/chat` is drawn on the black screen and stays up without being redrawn
- **AND** it moves to the new corner when the TV is turned, and goes when the address code is switched off

#### Scenario: the address code steps aside for a page that hides it
- **GIVEN** the box at 10.0.0.25 with the address code on, playing a playlist of the upload a and the website `https://example.com/sign`, which hides the address code
- **WHEN** a plays, then the page's picture, then a again
- **THEN** the code is up while a plays, taken away when the page's picture starts, and drawn again when a starts

#### Scenario: a page that doesn't hide the address code keeps it
- **GIVEN** the same box playing the upload a and the website `https://example.com/news`, which doesn't hide it
- **WHEN** a plays, then the page's picture, then a again
- **THEN** the code stays up the whole time and is drawn only once

#### Scenario: a page shown with another playlist that hides it
- **GIVEN** the box playing Cafe and Morning together, both with the website `https://example.com/sign`, only Cafe's hiding the address code
- **WHEN** the page's picture is on screen
- **THEN** the code is taken away
