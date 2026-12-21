## Why

tvbox2's TV stays on all day showing black between shows (on 11 December it reported its power as on at 4:40 AM, with nothing scheduled until 5 PM). The box already wakes the TV over HDMI-CEC when a show starts; the TV is used only for the box, so it can also be turned off when the box goes black.

## What Changes

- Whenever the box's screen goes black with the clock set (at start-up with nothing scheduled, or when a schedule, an override or Play ends), the box asks the TV over HDMI-CEC to go to standby. Once per stretch of black. The next show turns it back on as it does now.
- The TV is turned off whatever input it is on: the person said the box has the TV to itself.
- A TV that doesn't answer is logged once per reason (`WARNING: Couldn't turn the TV off: <why>`); a box with no HDMI-CEC asks nothing.
- The earlier change's "never turns the TV off" is dropped.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `box-player`: two new requirements, "Turns the TV off when the box goes black" and "Turns the TV on and off in the order wanted". The unarchived `tv-input-over-hdmi` change loses its "SHALL NOT turn the TV off".

## Impact

- `scheduler/cec.js` (`sleepTv`), `scheduler/player.js` (`tickNow`, the TV asks, `main`); tests in `scheduler/tests/cec.test.js` and `player.test.js`; the README's HDMI line.
- Needs setup rerun on both boxes. tvbox's monitor doesn't answer over HDMI-CEC, so there nothing changes but a warning in the log.
