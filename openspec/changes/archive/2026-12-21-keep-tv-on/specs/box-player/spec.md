## MODIFIED Requirements

### Requirement: Looks whether the TV came on for a show
After asking the TV to turn on for a show, the box SHALL ask it for its power status every 30 seconds, 8 times at most, one at a time with the asks and without holding up what plays. Once the TV says it is on, the box SHALL send it Active Source one more time and stop these looks. When it had to ask again it SHALL then log `TV: it's on now, after being asked <n> times.`

#### Scenario: a TV that came on is told once more to show the box
- **GIVEN** a box whose TV was asked to turn on for Halloween kid on October 20, 2026 at 6 PM
- **WHEN** the TV says 30 seconds later that it is on
- **THEN** it is told once more to show the box, and nothing is logged
- **AND** it isn't looked at again for 2 minutes

#### Scenario: the box asks the TV for its power over HDMI-CEC
- **GIVEN** two HDMI ports, the first with no TV and the second at physical address 2.0.0.0
- **WHEN** the TV is asked for its power
- **THEN** `cec-ctl` claims a playback address on each port and sends Give Device Power Status to the TV (address 0)
- **AND** the answer names the second port and its `pwr-state`: on, standby, to-on or to-standby, or none when the TV gives none

#### Scenario: the box tells the TV to show its input
- **GIVEN** a TV at physical address 2.0.0.0 on /dev/cec1
- **WHEN** it is told to show the box
- **THEN** `cec-ctl` sends Active Source with phys-addr 2.0.0.0 to all on that port

### Requirement: Asks again when the TV didn't come on
At every second look, so 1, 2 and 3 minutes after the first ask, the box SHALL ask the TV again to turn on and show the box if it says it is off or turning off, or doesn't acknowledge. A TV that acknowledges but has never said SHALL be asked again once, and these looks end. At the last look, 4 minutes after the first ask, the box SHALL ask nothing, and log a TV that says it is off: `WARNING: The TV still says it's off, after being asked <n> times to turn on.`

#### Scenario: a TV that is still off is asked again
- **GIVEN** a box whose TV was asked to turn on for Halloween kid
- **WHEN** the TV says it is off for the first minute, and then that it is on
- **THEN** it is asked again once, a minute after the first ask, logging `TV: it was still off, so asked it again to turn on and show the box (HDMI-CEC on /dev/cec0).`
- **AND** half a minute later the log says `TV: it's on now, after being asked 2 times.`

#### Scenario: a TV that never comes on is given up on
- **GIVEN** a box whose TV acknowledges but always says it is off
- **WHEN** Halloween kid plays for 6 minutes
- **THEN** the TV is asked to turn on 4 times in the first 4 minutes, a minute apart
- **AND** `WARNING: The TV still says it's off, after being asked 4 times to turn on.` is logged once, 4 minutes after the first ask

#### Scenario: a TV still turning on is left to it
- **GIVEN** a box whose TV was asked to turn on for Halloween kid
- **WHEN** it says for a minute and a half that it is turning on, and then that it is on
- **THEN** it isn't asked to turn on again

#### Scenario: a TV that doesn't say whether it's on is asked once more
- **GIVEN** a box whose TV acknowledges but never says whether it is on
- **WHEN** Halloween kid plays for 3 minutes
- **THEN** the TV is asked to turn on twice, a minute apart, the second logging `TV: it doesn't say whether it's on, so asked it again to turn on and show the box (HDMI-CEC on /dev/cec0).`

#### Scenario: a TV that misses one look is still looked at
- **GIVEN** a TV that says it is off, then once gives no status, then says it is off again
- **WHEN** Halloween kid plays for 6 minutes
- **THEN** the box goes on looking, and asks it again at the minutes it says it is off

#### Scenario: a TV that didn't answer is asked again
- **GIVEN** a box whose TV doesn't acknowledge the first ask or any look
- **WHEN** it acknowledges the ask a minute later, and says it is on from then on
- **THEN** `WARNING: Couldn't ask the TV to show the box: <why>` is logged once, then `TV: it hadn't answered, so asked it again to turn on and show the box (HDMI-CEC on /dev/cec0).`
- **AND** a TV that never acknowledges is asked 4 times in the first 6 minutes, with no other warning

## ADDED Requirements

### Requirement: Keeps the TV on for the rest of the show
Once the looks above end, the box SHALL look at the TV every 2 minutes while the show plays, in the same lane. Said to be on, it SHALL send Active Source. Off, turning off, silent or not acknowledging, it SHALL ask it again to turn on and show the box. Turning on, nothing. It SHALL log `TV: it was off during the show, so asked it again …` and `TV: it's on again.` only when that changes, and stop as the first looks do.

#### Scenario: a TV that is on is told every 2 minutes to show the box
- **GIVEN** a box whose TV said it was on 30 seconds after Halloween kid started
- **WHEN** it keeps saying so for 6 more minutes
- **THEN** it is told to show the box 2, 4 and 6 minutes after that, and nothing more is logged

#### Scenario: a TV that turns off during the show is turned on again
- **GIVEN** a box whose TV is on for Halloween kid
- **WHEN** it is turned off by hand
- **THEN** it is asked to turn on within 2 minutes, logging `TV: it was off during the show, so asked it again to turn on and show the box (HDMI-CEC on /dev/cec0).`, and again every 2 minutes without logging while it stays off
- **AND** once it says it is on, it is told to show the box and `TV: it's on again.` is logged

#### Scenario: a TV given up on is still asked every 2 minutes
- **GIVEN** a TV that always says it is off, or never says
- **WHEN** Halloween kid plays on after the first looks
- **THEN** it is asked to turn on every 2 minutes, with nothing more logged

#### Scenario: keeping the TV on stops when the box goes black
- **GIVEN** a box keeping its TV on for Halloween kid
- **WHEN** an override moves the box to black
- **THEN** the TV is asked to turn off and isn't looked at again
