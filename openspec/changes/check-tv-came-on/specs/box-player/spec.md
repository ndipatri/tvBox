## MODIFIED Requirements

### Requirement: Asks the TV to show the box when something starts
Whenever the box starts showing a filter after black or another filter (at start-up, from a schedule, an override or Play), it SHALL ask the TV over HDMI-CEC to turn on (Image View On) and show the box's input (Active Source, with the box's physical address), on the first HDMI port whose TV acknowledges, and log `TV: asked it to turn on and show the box (HDMI-CEC on <device>).`. It SHALL NOT ask while black, or again during the same filter once the TV has been seen on.

#### Scenario: the box asks the TV to show it when something starts playing
- **GIVEN** a box whose TV answers over HDMI-CEC and then says it is on, and Halloween kid scheduled now
- **WHEN** the box starts
- **THEN** it asks the TV once and logs `TV: asked it to turn on and show the box (HDMI-CEC on /dev/cec0).`
- **AND** while Halloween kid keeps playing it doesn't ask again
- **AND** when an override moves it to black and back to a filter, it asks once more

#### Scenario: the box doesn't ask the TV while black
- **GIVEN** a box whose TV answers over HDMI-CEC
- **WHEN** nothing is scheduled and the window stays black
- **THEN** the TV is never asked

## ADDED Requirements

### Requirement: Looks whether the TV came on for a show
After asking the TV to turn on for a show, the box SHALL ask it for its power status every 30 seconds, 8 times at most, one at a time with the asks and without holding up what plays. Once the TV says it is on, the box SHALL send it Active Source one more time and stop looking. When it had to ask again it SHALL then log `TV: it's on now, after being asked <n> times.`

#### Scenario: a TV that came on is told once more to show the box
- **GIVEN** a box whose TV was asked to turn on for Halloween kid on October 20, 2026 at 6 PM
- **WHEN** the TV says 30 seconds later that it is on
- **THEN** it is told once more to show the box, and nothing is logged
- **AND** it isn't looked at or asked again while Halloween kid plays, even if it is turned off by hand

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
At every second look, so 1, 2 and 3 minutes after the first ask, the box SHALL ask the TV again to turn on and show the box if it says it is off or turning off, or doesn't acknowledge. A TV that acknowledges but has never said SHALL be asked again once, and no longer looked at. At the last look, 4 minutes after the first ask, the box SHALL ask nothing, and log a TV that says it is off: `WARNING: The TV still says it's off, after being asked <n> times to turn on.`

#### Scenario: a TV that is still off is asked again
- **GIVEN** a box whose TV was asked to turn on for Halloween kid
- **WHEN** the TV says it is off for the first minute, and then that it is on
- **THEN** it is asked again once, a minute after the first ask, logging `TV: it was still off, so asked it again to turn on and show the box (HDMI-CEC on /dev/cec0).`
- **AND** half a minute later the log says `TV: it's on now, after being asked 2 times.`

#### Scenario: a TV that never comes on is given up on
- **GIVEN** a box whose TV acknowledges but always says it is off
- **WHEN** Halloween kid plays for 10 minutes
- **THEN** the TV is asked to turn on 4 times, a minute apart
- **AND** `WARNING: The TV still says it's off, after being asked 4 times to turn on.` is logged once, 4 minutes after the first ask

#### Scenario: a TV still turning on is left to it
- **GIVEN** a box whose TV was asked to turn on for Halloween kid
- **WHEN** it says for a minute and a half that it is turning on, and then that it is on
- **THEN** it isn't asked to turn on again

#### Scenario: a TV that doesn't say whether it's on is asked once more
- **GIVEN** a box whose TV acknowledges but never says whether it is on
- **WHEN** Halloween kid plays for 10 minutes
- **THEN** the TV is asked to turn on twice, a minute apart, the second logging `TV: it doesn't say whether it's on, so asked it again to turn on and show the box (HDMI-CEC on /dev/cec0).`

#### Scenario: a TV that misses one look is still looked at
- **GIVEN** a TV that says it is off, then once gives no status, then says it is off again
- **WHEN** Halloween kid plays for 10 minutes
- **THEN** the box goes on looking, and asks it again at the minutes it says it is off

#### Scenario: a TV that didn't answer is asked again
- **GIVEN** a box whose TV doesn't acknowledge the first ask or any look
- **WHEN** it acknowledges the ask a minute later, and says it is on from then on
- **THEN** `WARNING: Couldn't ask the TV to show the box: <why>` is logged once, then `TV: it hadn't answered, so asked it again to turn on and show the box (HDMI-CEC on /dev/cec0).`
- **AND** a TV that never acknowledges is asked 4 times, with no other warning

### Requirement: Stops looking when the TV is no longer wanted on
The box SHALL stop looking at the TV, and act on no answer still on its way, when the box goes black, when the TV is asked to turn off, when roboPower takes over the TV, and when another show starts (which starts the looking afresh). It SHALL NOT look for roboPower's device, nor on a box with no HDMI-CEC.

#### Scenario: a TV is no longer looked at once the box is black
- **GIVEN** a box whose TV was asked to turn on 20 seconds ago
- **WHEN** an override moves the box to black
- **THEN** the TV is asked to turn off, and never looked at or asked to turn on again

#### Scenario: an answer that comes after the box went black is ignored
- **GIVEN** a box waiting for the TV's answer about its power
- **WHEN** an override moves the box to black, and the TV then answers that it is on
- **THEN** it isn't told to show the box, and is asked to turn off

#### Scenario: another show starts the looking afresh
- **GIVEN** a TV that always says it is off, asked to turn on for Halloween kid at 7:28:20 PM on October 20, 2026
- **WHEN** Halloween grownup takes over at 7:30 PM
- **THEN** the TV is asked then, and 1, 2 and 3 minutes later, and no more for Halloween kid

#### Scenario: roboPower taking over ends the looking
- **GIVEN** a box whose TV was asked to turn on for Halloween kid 10 seconds ago
- **WHEN** roboPower is switched on with no readings, and the TV says it is off
- **THEN** the TV isn't asked to turn on again
- **AND** nor is it looked at after being turned on for the device

#### Scenario: a box with no HDMI-CEC doesn't look
- **GIVEN** a box with no /dev/cec device
- **WHEN** Halloween kid plays for 10 minutes
- **THEN** the TV's power is never asked
