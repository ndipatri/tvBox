## ADDED Requirements

### Requirement: Turns the TV on and off with a device's power
While roboPower is switched on for the box on its website (off as shipped, and off when what is saved can't be read, logged once), the box SHALL ask the TV over HDMI-CEC to turn on and show the box as soon as a reading is above the threshold, and to go to standby once readings have stayed at or below it for 60 seconds (at once at start-up). It SHALL ask each once per change, and shows starting or the screen going black SHALL NOT turn the TV on or off.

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

#### Scenario: shows starting and stopping leave the TV to the device
- **GIVEN** roboPower on, the device drawing power and the TV turned on for it, with Halloween kid playing
- **WHEN** an override moves it to black, and is cleared again
- **THEN** the TV is asked nothing more

#### Scenario: a box that stops hearing from roboPower leaves the TV as it is
- **GIVEN** roboPower on and the TV turned on for the device
- **WHEN** no reading arrives for 10 seconds, and then for minutes more
- **THEN** the TV is asked nothing, and `WARNING: No reading from roboPower for 10 seconds: leaving the TV as it is.` is logged once
- **AND** when readings come back, `roboPower: reading again.` is logged and the TV follows them again

#### Scenario: a box with roboPower off turns the TV on and off with the shows
- **GIVEN** nothing saved about roboPower (as shipped), or it saved as off, and readings of 1712
- **WHEN** Halloween kid plays, then an override moves it to black
- **THEN** the TV is asked to turn on when it starts and off when it goes black, as without roboPower
- **AND** with what is saved not JSON, it logs `WARNING: Couldn't read <videoRoot>/power.json: not following roboPower.` once and turns the TV on and off with the shows

### Requirement: Reads roboPower over USB
The box SHALL read roboPower from its USB serial port (a Particle device under `/dev/serial/by-id`, or else `/dev/ttyACM0`) as lines of `{"power":<number>}`, keeping the latest number and when it arrived. Other lines SHALL be ignored. A port that is missing or closes SHALL be tried again every 5 seconds, without filling the log.

#### Scenario: the box reads roboPower's lines
- **GIVEN** roboPower's port sends `{"power":15}`, a line that isn't JSON, `{"power":"x"}`, and `{"power":1712}`, the last split across two reads
- **WHEN** the box reads it
- **THEN** its latest reading is 15 and then 1712, with the time each arrived

#### Scenario: the box finds roboPower's port
- **GIVEN** `/dev/serial/by-id` holds `usb-Particle_Photon_3a0021-if00`
- **WHEN** the box looks for roboPower
- **THEN** it opens that port, and with no such entry it opens `/dev/ttyACM0`
- **AND** when the port closes or can't be opened, it tries again 5 seconds later and logs `roboPower: no USB port (<why>).` only once until it reads again

### Requirement: Setup lets the box read roboPower
Setup SHALL let the box's service read USB serial ports, so a roboPower plugged in later is read without running setup again.

#### Scenario: setup lets the box read roboPower
- **WHEN** setup runs
- **THEN** it adds the box's user to the `dialout` group, the service runs with it, and the sensor reader is copied to `/opt/tvbox`
