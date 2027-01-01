## ADDED Requirements

### Requirement: The player and pages share the TV
The box SHALL show the player and its web pages on one screen, with nothing else on it: no pointer, no borders, and black where nothing is. Videos and photos SHALL be drawn at the TV's own resolution with the graphics chip. When they aren't, the box SHALL log `WARNING: The player isn't using the graphics chip.` once, and play on.

#### Scenario: the box starts the screen before the player
- **WHEN** the box starts
- **THEN** the screen is up before mpv starts, set to use the graphics chip's own device, and mpv draws on it as a window that fills it

#### Scenario: the box says when the graphics chip isn't used
- **GIVEN** a box whose player draws in software
- **WHEN** something plays
- **THEN** `WARNING: The player isn't using the graphics chip.` is logged once, and it plays on

#### Scenario: keys on a keyboard change nothing
- **GIVEN** a keyboard plugged into the box
- **WHEN** its keys are pressed
- **THEN** what is on the TV stays, and nothing opens or closes, with a live page in front too

### Requirement: Recovers when the screen stops
When what holds the screen exits, the box SHALL log `ERROR: The screen stopped (<why>). Exiting so the box restarts.` and exit with an error, so the system service starts all of it again. When a TV that was off is back and the player isn't on it within 30 seconds, the box SHALL do the same.

#### Scenario: the box exits when the screen stops
- **GIVEN** the box running
- **WHEN** what holds the screen exits with code 1
- **THEN** `ERROR: The screen stopped (exit code 1). Exiting so the box restarts.` is logged, and the box exits with code 1

#### Scenario: a TV that comes back has its picture
- **GIVEN** a TV that dropped off the HDMI port while Christmas played
- **WHEN** it is back
- **THEN** Christmas is on it, turned the right way
- **AND** if the player isn't on it within 30 seconds, the box logs why and restarts

#### Scenario: a box started with no TV there plays once there is one
- **GIVEN** a box started with no TV on the HDMI port while Christmas is scheduled
- **WHEN** the TV is there
- **THEN** nothing was played or skipped meanwhile, `WARNING: There is no TV on the HDMI port. Nothing plays until there is.` was logged once, and Christmas is on the TV

### Requirement: Nothing of the player is left when it stops
When the player ends, however it ends, everything it started for the TV SHALL end with it.

#### Scenario: nothing is left running when the player is killed
- **GIVEN** the box playing a video, under its service
- **WHEN** the service is restarted, stopped, or its program killed
- **THEN** what held the screen and the player before are gone, and at most one of each runs after

### Requirement: Setup installs what shares the screen
Setup SHALL install what the player and pages share the screen with, and what takes a picture of it, and let the box's service have the screen from the moment it starts, without anyone signing in.

#### Scenario: setup installs what shares the screen
- **GIVEN** a fresh box
- **WHEN** setup runs
- **THEN** it installs `sway` and `grim`, and no desktop
- **AND** the service has a session of its own on the screen, as the box's user

### Requirement: Puts a screen without HDMI-CEC to sleep
When roboPower's device has stopped drawing power and the screen doesn't answer HDMI-CEC's standby (or the box has no HDMI-CEC), the box SHALL stop playing and turn its picture signal off, so a monitor goes to sleep. The signal SHALL come back, with what should be playing then, as soon as the device draws power or roboPower is switched off. If it can't be turned off, or comes back by itself, the box SHALL play on and log why. A screen that answers SHALL keep its signal.

#### Scenario: a monitor goes to sleep when the device stops drawing power
- **GIVEN** roboPower on with threshold 200, Halloween kid playing, and a screen that doesn't answer HDMI-CEC
- **WHEN** readings of 15 have come for 5 seconds after one of 1712
- **THEN** playing stops, the picture signal is turned off once, and `TV: turned its picture signal off, the device stopped drawing power.` is logged
- **AND** the website still says `Halloween kid (scheduled until 7:30 PM)`

#### Scenario: a monitor wakes when the device draws power
- **GIVEN** the picture signal turned off for roboPower while the second of three videos played
- **WHEN** a reading of 1712 arrives
- **THEN** on the same tick the signal is back, the videos carry on from where they were, and `TV: turned its picture signal back on.` is logged

#### Scenario: a monitor sleeps and wakes while the box is black
- **GIVEN** roboPower on, black scheduled, and a screen that doesn't answer HDMI-CEC
- **WHEN** the device stops drawing power for 5 seconds, and then draws power again
- **THEN** the signal is turned off with nothing drawn, and then comes back as a black picture, with the address code if it is kept up while dark

#### Scenario: a TV that answers HDMI-CEC keeps its picture signal
- **GIVEN** roboPower on and a TV that answers HDMI-CEC
- **WHEN** the device stops drawing power for 5 seconds
- **THEN** the TV is asked to go to standby, the signal stays on and Halloween kid plays on

#### Scenario: a box with no HDMI-CEC puts its screen to sleep
- **GIVEN** roboPower on and a box with no HDMI-CEC device
- **WHEN** the device stops drawing power, time after time
- **THEN** the picture signal is turned off each time, with the show set aside first

#### Scenario: a device back on before the screen has answered keeps the picture
- **GIVEN** the box waiting for the screen's answer to standby
- **WHEN** a reading of 1712 arrives first, and then the screen turns out not to answer
- **THEN** the picture signal stays on

#### Scenario: switching roboPower off wakes the monitor
- **GIVEN** the picture signal turned off for roboPower
- **WHEN** roboPower is switched off on the website
- **THEN** the signal is back on the next tick, and Halloween kid plays

#### Scenario: a box that can't turn the picture signal off plays on
- **GIVEN** roboPower on, a screen that doesn't answer HDMI-CEC, and a box whose signal can't be turned off
- **WHEN** the device stops drawing power for 5 seconds
- **THEN** Halloween kid plays, and `WARNING: Couldn't turn the picture signal off: <why>` is logged once for the same reason

#### Scenario: a picture signal that comes back by itself is used
- **GIVEN** the picture signal turned off for roboPower
- **WHEN** it comes back without the box having turned it on
- **THEN** Halloween kid plays on the next tick, and `WARNING: Couldn't keep the picture signal off.` is logged

#### Scenario: a monitor that isn't there when the device draws power is tried until it is
- **GIVEN** the picture signal turned off for roboPower, and a monitor that has dropped off the HDMI port since
- **WHEN** the device draws power, and the monitor is back some seconds later
- **THEN** nothing is queued meanwhile, `WARNING: The screen isn't there to turn back on. Trying until it is.` is logged once, and Halloween kid plays within a tick or two of the monitor being back

#### Scenario: black doesn't put a monitor to sleep without roboPower
- **GIVEN** roboPower off and a screen that doesn't answer HDMI-CEC
- **WHEN** an override moves Halloween kid to black
- **THEN** the picture signal stays on

#### Scenario: a sleeping monitor has no picture to show on the website
- **GIVEN** the picture signal turned off for roboPower
- **WHEN** the website asks for a picture of the TV
- **THEN** there is none, and nothing is logged about it

#### Scenario: the signal counts as off only when the screen says so
- **WHEN** the box turns the signal off
- **THEN** it counts as off once the screen says it is, within 2 seconds
- **AND** a screen that refuses, or still says it is on after that, is a failure that gives its reason

## MODIFIED Requirements

### Requirement: Takes a picture of the TV
The player SHALL, when asked, save all that is on the TV (a live page included, with the address code and the time and weather strip when they are up) as a JPEG, upright as people see it, and answer with its bytes and that it is turned 0. When it can't take one, it SHALL answer nothing and log `WARNING: Couldn't take a picture of the TV: <why>`.

#### Scenario: the box takes a picture of what is on the TV
- **GIVEN** a box playing with the TV portrait
- **WHEN** it is asked for a picture of the TV
- **THEN** the answer is a JPEG of the whole screen, taller than wide, turned 0
- **AND** with the TV landscape it is wider than tall, turned 0

#### Scenario: no picture of the TV when mpv can't take one
- **GIVEN** something playing, and a screen that no picture can be taken of
- **WHEN** the box is asked for a picture of the TV
- **THEN** it answers nothing and logs `WARNING: Couldn't take a picture of the TV: ` with the reason

#### Scenario: a picture of the TV has the live page on it
- **GIVEN** a page on the TV that counts up
- **WHEN** the box is asked for two pictures of the TV, two seconds apart
- **THEN** both show the page, with different numbers

### Requirement: Turns the picture for the way the TV faces
The box SHALL turn the picture by `rotate` from the configuration (270 as shipped) while the TV is portrait, and by `landscapeRotate` (0 as shipped) while it is landscape, as saved from the website; with nothing saved, the TV is portrait. When the saved way changes, the box SHALL turn the picture straight away without restarting, refit the item on screen for the new shape (or move on from it, when it no longer matches the TV), and queue the items behind it again for the new shape.

#### Scenario: the box turns the picture when the TV is turned to landscape
- **GIVEN** the TV portrait, playing the uploads `00001-tall.jpg` (portrait) and `00002-wide.jpg` (landscape), with tall on screen and filling it
- **WHEN** the TV is saved as landscape
- **THEN** the box turns all that is on the TV by 0 degrees
- **AND** tall, no longer the TV's shape, gives way at once to wide, which fills the screen
- **AND** the box logs `Screen: landscape`
- **AND** when the TV is saved as portrait again, tall comes back, filling the screen

#### Scenario: a box started with the TV landscape turns the picture straight away
- **GIVEN** the TV saved as landscape
- **WHEN** the box starts
- **THEN** the box turns all that is on the TV by 0 degrees before anything plays

#### Scenario: everything on the TV turns together
- **GIVEN** `rotate` 270, and a live page with the address code and the strip over it
- **WHEN** the TV is portrait
- **THEN** the page, the code and the strip are upright, as a video is, and mpv itself turns nothing

### Requirement: Turns the picture over when it is flipped
The box SHALL turn the picture 180 degrees more than `rotate` (portrait) or `landscapeRotate` (landscape) while the picture is turned over for the way the TV faces, as saved from the website, separately for portrait and for landscape; with nothing saved, neither is turned over. When that changes, the box SHALL turn the picture straight away without restarting, keep the item on screen, and log `Screen: <way>, turned over (the picture turned <degrees> degrees).` A box started with the picture turned over SHALL turn it before anything plays. A saved setting that can't be read SHALL be logged once and treated as nothing turned over.

#### Scenario: the box turns the picture over when it is flipped on the website
- **GIVEN** the TV portrait, playing uploads
- **WHEN** the picture is saved as turned over for portrait
- **THEN** the box turns all that is on the TV by `rotate` plus 180 degrees (90 as shipped), once
- **AND** the box logs `Screen: portrait, turned over (the picture turned 90 degrees).`
- **AND** the same item stays on screen and nothing is queued again
- **AND** when it is saved as not turned over, the box turns all that is on the TV by `rotate` again

#### Scenario: a box started with the picture flipped turns it over straight away
- **GIVEN** the picture saved as turned over for portrait, and the TV portrait
- **WHEN** the box starts
- **THEN** the box turns all that is on the TV by `rotate` plus 180 degrees before anything plays

#### Scenario: a flip for one way of the TV leaves the other alone
- **GIVEN** the picture saved as turned over for portrait only, and the TV landscape
- **WHEN** the box plays
- **THEN** the box turns all that is on the TV by `landscapeRotate`
- **AND** when it is also saved as turned over for landscape, by `landscapeRotate` plus 180 degrees

#### Scenario: the box ignores a flip setting it can't read
- **GIVEN** the saved flip setting is not JSON
- **WHEN** the box plays for two seconds
- **THEN** the picture stays turned by `rotate`, and `WARNING: Couldn't read <videoRoot>/flip.json: not turning the picture over.` is logged once

### Requirement: Keeps its address on the TV while something plays
While something plays and the address code is switched on, the box SHALL keep a QR code of its website's address (`http://<its IPv4 address>/`) on top of the picture in the viewer's bottom-right corner, left up from item to item without being redrawn. It SHALL also keep it up while the screen is black because nothing in what is playing (an override or a scheduled playlist) is there or fits the TV, redrawing it there only for a new address. It SHALL take it away only when switched off, with no address, or on a black chosen on the website or by the schedule (nothing playing) unless the box is set to keep it up on a dark screen, and put it back straight away after a turn or being switched back on. It SHALL also take it away while the picture of a page whose website hides the address code is on screen, and draw it again as soon as the next item that isn't one starts.

#### Scenario: the address code stays up while items play
- **GIVEN** the box at 10.0.0.25 with the address code on, playing the uploads a and b, 10 seconds each
- **WHEN** a starts, and a minute passes with a and b taking turns
- **THEN** mpv is told to draw the code of `http://10.0.0.25/` when a starts
- **AND** it is up every second of that minute, and is not drawn again as each item starts

#### Scenario: the address code sits bottom-right however the TV faces
- **GIVEN** a 1920×1080 panel and a 120-pixel code
- **WHEN** the picture is turned 0, 90, 180 or 270 degrees
- **THEN** the code is upright, 24 pixels in from the bottom-right corner as people see it, each time

#### Scenario: the address code is a QR code of the box's address
- **GIVEN** `qrencode`'s text output for `http://10.0.0.25/`
- **WHEN** the box makes the code
- **THEN** each dark module is black and each light one white, every module the same whole number of pixels, inside a white border two modules wide
- **AND** the whole code is at most 120 pixels square

#### Scenario: the address code follows a new address
- **GIVEN** the box showing the code of `http://10.0.0.25/`
- **WHEN** the router gives it 10.0.0.31 and the next item starts
- **THEN** the code drawn is of `http://10.0.0.31/`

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
- **THEN** the code of `http://10.0.0.25/` is drawn on the black screen and stays up without being redrawn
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

## REMOVED Requirements

### Requirement: Puts a screen without HDMI-CEC to sleep for roboPower
**Reason**: How the signal is turned off changes, so its scenario about `kmsblank` goes.
**Migration**: "Puts a screen without HDMI-CEC to sleep" has the rest, unchanged.

### Requirement: Setup lets the box turn the picture signal off
**Reason**: What now holds the screen turns the signal off by itself, so `kms++-utils` isn't needed.
**Migration**: None. Setup no longer installs it, and leaves it on a box that has it.
