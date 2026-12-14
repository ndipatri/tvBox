## ADDED Requirements

### Requirement: Turns the TV on and off with a device's power
While roboPower is switched on for the box on its website (off as shipped, and off when what is saved can't be read, logged once), the box SHALL ask the TV over HDMI-CEC to turn on and show the box as soon as a reading is above the threshold, and to go to standby once readings have stayed at or below it for 60 seconds (at once when it starts following: at start-up, or just switched on). If readings stop and come back, the 60 seconds SHALL start again. It SHALL ask each once per change, and shows starting or the screen going black SHALL NOT turn the TV on or off: this takes the place of "Asks the TV to show the box when something starts" and "Turns the TV off when the box goes black" while it is on. Switched off on the website, the shows SHALL have the TV again at once: on if one is playing, off if black.

#### Scenario: the TV turns on when the device draws power
- **GIVEN** roboPower on with threshold 200, the TV off because the device has been reading 15, and black scheduled (October 20, 2026 at 11:30 PM)
- **WHEN** a reading of 1712 arrives
- **THEN** the box asks the TV to turn on and show the box, and logs `TV: turned it on, the device is drawing power (1712) (HDMI-CEC on /dev/cec0).`
- **AND** further readings above 200 ask nothing more

#### Scenario: the TV turns off a minute after the device stops drawing power
- **GIVEN** roboPower on with threshold 200, the device reading 1712 and the TV turned on for it
- **WHEN** readings of 15 arrive for 59 seconds, then for one second more
- **THEN** the TV is asked nothing during the 59 seconds, then asked once to go to standby, logging `TV: turned it off, the device stopped drawing power (HDMI-CEC on /dev/cec0).`

#### Scenario: a short drop in the device's power leaves the TV on
- **GIVEN** roboPower on with threshold 200 and the TV turned on for the device
- **WHEN** readings of 15 arrive for 30 seconds, then 1712 again, then 15 for another 30 seconds
- **THEN** the TV is never asked to turn off

#### Scenario: the TV starts off when the device isn't drawing power
- **GIVEN** roboPower on with threshold 200 and Halloween kid scheduled now (October 20, 2026 at 6 PM)
- **WHEN** the box starts and its first reading is 15
- **THEN** Halloween kid plays, and the TV is asked once to go to standby and never to turn on

#### Scenario: switching roboPower on takes the TV from the shows at once
- **GIVEN** nothing saved about roboPower, the device reading 15, and Halloween kid playing with the TV turned on for it
- **WHEN** roboPower is switched on on the website
- **THEN** the TV is asked once to go to standby, without waiting a minute, and Halloween kid plays on

#### Scenario: shows starting and stopping leave the TV to the device
- **GIVEN** roboPower on, the device drawing power and the TV turned on for it, with Halloween kid playing
- **WHEN** an override moves it to black, and is cleared again
- **THEN** the TV is asked nothing more

#### Scenario: a box that stops hearing from roboPower leaves the TV as it is
- **GIVEN** roboPower on and the TV turned on for the device
- **WHEN** no reading arrives for 10 seconds, and then for minutes more
- **THEN** the TV is asked nothing, and `WARNING: No reading from roboPower for 10 seconds: leaving the TV as it is.` is logged once
- **AND** when readings of 15 come back, `roboPower: reading again.` is logged, and the TV is asked to go to standby only once they have come for 60 seconds

#### Scenario: a box with roboPower off turns the TV on and off with the shows
- **GIVEN** nothing saved about roboPower (as shipped), and readings of 1712
- **WHEN** Halloween kid plays, then an override moves it to black
- **THEN** the TV is asked to turn on when it starts and off when it goes black, as without roboPower

#### Scenario: a box that can't read its roboPower setting doesn't follow it
- **GIVEN** what is saved about roboPower isn't JSON, and readings of 15
- **WHEN** Halloween kid plays
- **THEN** it logs `WARNING: Couldn't read <videoRoot>/power.json: not following roboPower.` once, and the TV is asked to turn on for the show and not off for the device

#### Scenario: switching roboPower off gives the TV back to the shows
- **GIVEN** roboPower on, Halloween kid playing, and the TV turned off because the device isn't drawing power
- **WHEN** roboPower is switched off on the website
- **THEN** the TV is asked once to turn on and show the box, and after an override to black, off

### Requirement: Reads roboPower over USB
The box SHALL read roboPower from its USB serial port (a Particle device under `/dev/serial/by-id`, or else `/dev/ttyACM0`) as lines of `{"power":<number>}`, keeping the latest number and when it arrived. Other lines SHALL be ignored. A port that is missing or closes SHALL be tried again every 5 seconds, and one that sends no reading for 30 seconds SHALL be let go and tried again the same way, without filling the log, and without a word in it while roboPower is switched off.

#### Scenario: the box reads roboPower's lines
- **GIVEN** roboPower's port sends `{"power":15}`, a line that isn't JSON, `{"power":"x"}`, and `{"power":1712}`, the last split across two reads
- **WHEN** the box reads it
- **THEN** its latest reading is 15 and then 1712, with the time each arrived

#### Scenario: the box finds roboPower's port
- **GIVEN** `/dev/serial/by-id` holds `usb-Particle_Photon_3a0021-if00`
- **WHEN** the box looks for roboPower
- **THEN** it opens that port, and with no such entry it opens `/dev/ttyACM0`
- **AND** when the port closes or can't be opened, it tries again 5 seconds later and logs `roboPower: no USB port (<why>).` only once until it reads again
- **AND** while roboPower is switched off it logs nothing about the port

#### Scenario: a port that sends no readings is let go and looked for again
- **GIVEN** something that isn't roboPower on `/dev/ttyACM0`
- **WHEN** 30 seconds pass without a reading, and roboPower is then plugged in
- **THEN** the box lets that port go, logs `roboPower: no USB port (/dev/ttyACM0 sends no readings).`, and 5 seconds later opens roboPower's
- **AND** a port that keeps sending readings is kept

#### Scenario: a port that can't be opened is said once and never stops the player
- **WHEN** the port isn't there, isn't a serial port, or the box has no file descriptors left to open it with
- **THEN** the reader is told why, once, and the player carries on

### Requirement: Setup lets the box read roboPower
Setup SHALL let the box's service read USB serial ports, so a roboPower plugged in later is read without running setup again.

#### Scenario: setup lets the box read roboPower
- **WHEN** setup runs
- **THEN** it adds the box's user to the `dialout` group, the service runs with it, and the sensor reader is copied to `/opt/tvbox`
