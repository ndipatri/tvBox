## ADDED Requirements

### Requirement: Asks the TV to show the box when something starts
Whenever the box starts showing a filter after black or another filter (at start-up, from a schedule, an override or Play), it SHALL ask the TV over HDMI-CEC to turn on (Image View On) and show the box's input (Active Source, with the box's physical address), on the first HDMI port whose TV acknowledges, and log `TV: asked it to turn on and show the box (HDMI-CEC on <device>).`. It SHALL NOT ask while black or again during the same filter, and SHALL NOT turn the TV off.

#### Scenario: the box asks the TV to show it when something starts playing
- **GIVEN** a box whose TV answers over HDMI-CEC, and Halloween kid scheduled now
- **WHEN** the box starts
- **THEN** it asks the TV once and logs `TV: asked it to turn on and show the box (HDMI-CEC on /dev/cec0).`
- **AND** while Halloween kid keeps playing it doesn't ask again
- **AND** when an override moves it to black and back to a filter, it asks once more

#### Scenario: the box doesn't ask the TV while black
- **GIVEN** a box whose TV answers over HDMI-CEC
- **WHEN** nothing is scheduled and the window stays black
- **THEN** the TV is never asked

### Requirement: Copes with a TV that doesn't answer over HDMI-CEC
One ask SHALL run at a time, without holding up what plays. A TV that doesn't answer SHALL be logged once (`WARNING: Couldn't ask the TV to show the box: <why>`) until an ask works. A box with no HDMI-CEC device SHALL log `TV: no HDMI-CEC here, so the TV isn't asked to show the box.` once and ask nothing. Setup SHALL install `cec-ctl` (v4l-utils).

#### Scenario: a TV that doesn't answer is logged once
- **GIVEN** a box whose TV doesn't acknowledge
- **WHEN** two shows start one after the other
- **THEN** `WARNING: Couldn't ask the TV to show the box: <why>` is logged once
- **AND** once an ask works, the success is logged

#### Scenario: a box with no HDMI-CEC asks no TV
- **GIVEN** a box with no /dev/cec device
- **WHEN** two shows start
- **THEN** `TV: no HDMI-CEC here, so the TV isn't asked to show the box.` is logged once and nothing else about the TV

#### Scenario: the box sends the TV the HDMI-CEC commands for its input
- **GIVEN** two HDMI ports, the first with no TV (its command not acknowledged) and the second at physical address 2.0.0.0
- **WHEN** the TV is asked to show the box
- **THEN** `cec-ctl` claims a playback address on each port named after the box and sends Image View On to the TV (address 0)
- **AND** on the second port it then sends Active Source with phys-addr 2.0.0.0 to all, and the answer names that port

#### Scenario: setup installs the HDMI-CEC tools
- **GIVEN** a fresh box
- **WHEN** setup runs
- **THEN** it installs v4l-utils
