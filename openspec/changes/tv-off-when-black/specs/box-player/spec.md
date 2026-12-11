## ADDED Requirements

### Requirement: Turns the TV off when the box goes black
Whenever the box's screen goes black with its clock set (at start-up with nothing to show, or when a schedule, an override or Play ends), it SHALL ask the TV over HDMI-CEC to go to standby, whatever input the TV is on, on the first HDMI port whose TV acknowledges, and log `TV: turned it off for black (HDMI-CEC on <device>).`. It SHALL ask once per stretch of black and not while waiting for the clock.

#### Scenario: the box turns the TV off when it goes black
- **GIVEN** a box whose TV answers over HDMI-CEC, and Halloween kid scheduled now
- **WHEN** an override moves it to black, the box ticks on while black, and the override is cleared
- **THEN** it asks the TV to turn off once and logs `TV: turned it off for black (HDMI-CEC on /dev/cec0).`
- **AND** when Halloween kid starts again it asks the TV to turn on

#### Scenario: the box turns the TV off at start-up with nothing scheduled
- **GIVEN** a box whose TV answers over HDMI-CEC, and nothing scheduled now
- **WHEN** the box starts and ticks on
- **THEN** it asks the TV to turn off once and never to turn on

#### Scenario: the box doesn't turn the TV off before the clock is set
- **GIVEN** a box whose clock isn't set yet
- **WHEN** it ticks
- **THEN** the TV isn't asked to turn off until the clock is set

### Requirement: Turns the TV on and off in the order wanted
Asks to turn the TV on and off SHALL run one at a time, in the order wanted, without holding up what plays; the next show SHALL turn the TV back on. A TV that doesn't turn off SHALL be logged once per reason (`WARNING: Couldn't turn the TV off: <why>`).

#### Scenario: a show starting while the TV is being turned off still turns it on
- **GIVEN** a box going black whose ask to turn the TV off hasn't finished
- **WHEN** a show starts
- **THEN** once the off ask finishes, the TV is asked to turn on

#### Scenario: a TV that doesn't turn off is logged once
- **GIVEN** a box whose TV doesn't acknowledge
- **WHEN** the box goes black twice
- **THEN** `WARNING: Couldn't turn the TV off: <why>` is logged once

#### Scenario: the box sends the TV the HDMI-CEC standby command
- **GIVEN** two HDMI ports, the first with no TV and the second at physical address 2.0.0.0
- **WHEN** the TV is turned off
- **THEN** `cec-ctl` claims a playback address on each port named after the box and sends Standby to the TV (address 0), and the answer names the second port
