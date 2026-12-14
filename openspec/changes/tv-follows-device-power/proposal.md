## Why

The person wants the TV on only while a nearby device is drawing real power (switched on), whatever tvBox is showing. They already built roboPower: an outlet box with a current sensor read by a Particle Photon (roboButton repo, `schematics/roboPower.jpg`). Plugged into the tvBox by USB, it can tell the box how much the device draws.

## What Changes

- A tvBox build of roboPower's firmware (`hardware/roboPower/`): it only measures (its outlet always has power, no daily allowance, no Adafruit IO) and sends the box one line a second over USB, `{"power":<number>}`.
- The box reads those lines from roboPower's USB serial port, when one is plugged in.
- A new per-box setting, **roboPower**, off as shipped, switched on under TV on the website with a threshold (1000 until set). While it is on, the TV's power follows the device: the box turns the TV on (over HDMI-CEC, to the box's input) as soon as a reading is above the threshold, and off once the readings have stayed at or below it for 5 seconds. Shows starting and the screen going black no longer turn the TV on or off; what plays is unchanged.
- No reading for 10 seconds while it is on: the TV is left as it is and the log warns once, until readings come back.
- The website shows roboPower's latest reading beside the switch, so the threshold can be set from it.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `box-player`: new requirements "Turns the TV on and off with a device's power", "Reads roboPower over USB" and "Setup lets the box read roboPower". While the setting is on they take the place of the unarchived changes' "Asks the TV to show the box" (`tv-input-over-hdmi`) and "Turns the TV off when the box goes black" (`tv-off-when-black`); archive this change after those two.
- `override-website`: new requirement "Switches roboPower on and off".

## Impact

- New `scheduler/power_sensor.js`; `scheduler/player.js` (the TV asks, `main`), `scheduler/logic.js` (reading the setting), `scheduler/website.js` (`/api/power`, the TV section), `scheduler/config.js` (the default threshold), `scheduler/setup.sh` (the `dialout` group, copying the new file), `scheduler/systemd/tvbox.service`.
- Tests in `player.test.js`, `website.test.js`, `setup.test.js` and a new `power_sensor.test.js`; the rehearsal's checks.
- README: a plain "turn the TV on with a device" section; the tvbox-schedule skill: the setting, the file and the log lines.
- Needs setup rerun on the box, and the firmware flashed onto roboPower's Photon (by the person, with the Particle CLI).

## Assumed product decisions

Made while designing, for the person to confirm or change:

- **Switching roboPower off while something plays turns the TV on.** The shows have the TV again, and one is playing. Rejected: leaving the TV off, with a show playing to a dark TV, until the next show starts. (While black, it is turned off, as the shows would.)
- **Switching roboPower on while the device isn't drawing turns the TV off at once**, as at start-up, rather than 5 seconds later. Rejected: the wait, which would look as if the switch did nothing.
- **The reading shows on the website even while roboPower is switched off**, so the threshold can be set before the TV starts following it. Rejected: reading the port only while it is on. A reading 10 seconds old or more is shown as no reading.
- **The 5 seconds start again if readings are lost meanwhile.** If readings stop and come back at or below the threshold, the TV is turned off 5 seconds after they come back. Rejected: counting the time without readings.

## Changed since

- The wait before the TV turns off was a minute, as first asked for. With a lamp on the real box that felt too long, so the person changed it to 5 seconds (2026-12-13). A device that pauses for longer than that while it is on, like a heater, turns the TV off in its pauses.
- The default threshold was 200, as first asked for. On the real box the lamp reads about 120-150 off (514 once, as it was switched) and 2,200-2,520 on, so the person changed it to 1000 (2026-12-13). A threshold already saved on a box stays as it is. A device that reads 1000 or less while it is on needs a lower one set on the website.
