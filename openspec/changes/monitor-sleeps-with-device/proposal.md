## Why

roboPower turns the TV on and off over HDMI-CEC. The person's `tvbox` has a computer monitor (a Dell U2419H), which doesn't have HDMI-CEC, so roboPower can't control it. A monitor goes to sleep when its picture signal stops and wakes when it returns, and the box can do that itself (tried on that monitor: it went into power save and came back).

## What Changes

- While roboPower is switched on and its device has stopped drawing power, the box still asks the TV to go to standby first. If nothing answers, it stops sending a picture, so a monitor goes to sleep.
- As soon as the device draws power again (or roboPower is switched off on the website), the picture comes back, showing whatever should be playing then.
- What was playing stops while there is no picture, and carries on from there when it returns.
- Setup installs `kmsblank` (the `kms++-utils` package), which turns the signal off.
- Nothing changes for a TV that answers HDMI-CEC, or while roboPower is switched off: black on the schedule still sends a black picture.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `box-player`: new requirements "Puts a screen without HDMI-CEC to sleep for roboPower" and "Setup lets the box turn the picture signal off". They add to "Turns the TV on and off with a device's power" of the unarchived change `tv-follows-device-power`; archive this change after it.

## Impact

- `scheduler/player.js`, a new `scheduler/screen_signal.js`, `scheduler/setup.sh`
- The box's packages: `kms++-utils` (already on the person's Raspberry Pi OS)
- README, the tvbox-schedule skill
- The person runs setup again on the box after the merge

## Assumed product decisions

Made while designing, for the person to confirm or change:

- **The show stops while the screen sleeps** and carries on from the next item where it was. Rejected: playing on unseen, which mpv can't do without the screen.
- **Only roboPower puts a monitor to sleep.** A black schedule still sends a black picture, as today. Rejected: sleeping for black too, which would change every box with a monitor and take down the address code some keep up while dark.
- **If the signal can't be turned off, the show plays on** and the log says why once. Rejected: a black screen that isn't asleep.
- **If roboPower stops sending readings while the monitor sleeps, it stays asleep** until they come back or roboPower is switched off on the website, as a TV stays off. A monitor can't be woken by a remote. Rejected: waking it, which would light the room up for a loose cable.
- **The website still says what is scheduled** while the screen sleeps, as it does for a TV that is off.
