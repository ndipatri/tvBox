## Why

On 10 December tvbox2 played its Christmas filter all evening while its TV showed nothing: the TV was asleep or on another input, and the person had to find the remote. The Pi 5 can talk to the TV over the HDMI cable (HDMI-CEC), and tvbox2's TV answers there (it reports its power and sees the box on its HDMI 2), but the player never uses it.

## What Changes

- Whenever something starts playing (at start-up, or when a schedule, an override or Play moves from black or one filter to another), the box asks the TV over HDMI-CEC to turn on and switch to the box's input.
- Black never turns the TV off, and the box never asks again while the same thing plays, so someone who switches the TV to another input keeps it until the next show starts.
- A TV that doesn't answer is logged once until one does; a box with no HDMI-CEC (the emulator) says so once and asks nothing.
- Setup installs `v4l-utils` (for `cec-ctl`).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `box-player`: two new requirements, "Asks the TV to show the box when something starts" and "Copes with a TV that doesn't answer over HDMI-CEC".

## Impact

- New `scheduler/cec.js`; `scheduler/player.js` (`tickNow`, `main`); `scheduler/setup.sh`; tests in `scheduler/tests/cec.test.js`, `player.test.js`, `setup.test.js`; the README's TV troubleshooting line; the tvbox-schedule skill.
- Needs setup rerun on both boxes.
