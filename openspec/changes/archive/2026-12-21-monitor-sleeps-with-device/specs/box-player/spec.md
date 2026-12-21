## ADDED Requirements

### Requirement: Puts a screen without HDMI-CEC to sleep for roboPower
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
- **WHEN** what holds it off ends by itself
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

#### Scenario: kmsblank holds the signal off until it is let go
- **WHEN** the box turns the signal off
- **THEN** it counts as off once `kmsblank` has held the screen for half a second, stays off until let go, and is free again when letting go finishes
- **AND** one that ends well at once is started again with `-w`, as newer versions need
- **AND** a `kmsblank` that is missing, or ends in that half second otherwise, is a failure that gives its reason

### Requirement: Setup lets the box turn the picture signal off
Setup SHALL install what turns the picture signal off.

#### Scenario: setup lets the box turn the picture signal off
- **WHEN** setup runs
- **THEN** it installs `kms++-utils`, and the code that uses it is copied to `/opt/tvbox`
