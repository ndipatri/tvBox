## Why

On tvbox2, "Christmas no village" was playing but the TV showed nothing until something else was played and the box asked the TV again. The box asks the TV to turn on and switch to it once, when a show starts, and never looks whether that worked.

## What Changes

- **After asking the TV to turn on for a show, the box looks every 30 seconds whether it is on** (HDMI-CEC's power status), for 4 minutes at most:
  - once it says it is on, the box tells it one more time to show the box's input, in case it missed that while turning on, and is done;
  - while it says it is off, or doesn't answer, the box asks it again to turn on, once a minute, up to 3 times more;
  - while it says it is turning on, the box only looks;
  - if it answers but never says, the box asks once more after a minute, and is done.
- If the TV still says it is off after 4 minutes, the box logs a warning and leaves it.
- The log says when the box had to ask again and why, and when that worked.

## Capabilities

### Modified Capabilities

- `box-player`: asking the TV to turn on for a show is checked, and repeated when it didn't work.

## Assumed product decisions

- **A TV turned off by hand stays off once the box has seen it on**, usually half a minute after the show starts. Turned off before that, it comes back a minute after the start; until it is seen on, that can happen 3 times. Rejected: looking all evening, which would fight the person.
- **The same goes for another input.** tvbox2's TV can't say which input it shows, so it is told once more, when it is seen on. Rejected: leaving that out, as a TV still starting up can miss it, which looks the same from the sofa.
- **Not for roboPower.** While the TV follows a device, it is asked once per change, as now. Rejected for now: looking there too, as the box with roboPower has a monitor without HDMI-CEC.
- **No setting.** A TV without HDMI-CEC is asked a few more times for nothing; the log says so once, as now.

## Impact

- **Code:** `scheduler/cec.js` (`tvPower`, `showBox`), `scheduler/player.js` (the TV's power and input).
- **Tests:** `cec.test.js`, `player.test.js`; the rehearsal and its pretend `cec-ctl`.
- **Docs:** README, the tvbox-schedule skill.
- **Boxes:** needs an update (setup, with sudo) on each box.
- **Archive** after `tv-input-over-hdmi` and `tv-off-when-black`, whose requirement it changes.
