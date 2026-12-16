## Why

On 16 Dec 2026, tvbox2 played "Christmas no village" from 5 pm to a dark TV. At 5:00 it asked the TV to turn on, and half a minute later the TV said it was on, so the box told it once more to show its input and stopped looking (`check-tv-came-on`). At 5:25 the TV still said it was on, but the screen was dark. A standby and turn-on from the box at 5:36 lit it. The same evening showed the TV ignores Image View On from standby and wakes only to Active Source. A single check at the start of a show isn't enough for this TV, and the person wants the TV to always show the window while a show plays.

## What Changes

- **After the first looks, the box looks at the TV every 2 minutes for as long as the show plays**:
  - said to be on, it is told again to show the box's input (Active Source);
  - off, turning off, not saying or not answering, it is asked again to turn on and show the box;
  - turning on, it is left to it.
- The log says when that changes: `TV: it was off during the show, so asked it again …` and `TV: it's on again.`, not at every look.
- It stops, as the first looks do, when the box goes black, roboPower takes over, another show starts, or there is no HDMI-CEC.

## Capabilities

### Modified Capabilities

- `box-player`: the TV is kept on and on the box's input for the whole show, not only checked at its start.

## Assumed product decisions

- **The TV belongs to the box while a show plays.** Turned off by hand or switched to another input, it comes back within 2 minutes. This reverses `check-tv-came-on`'s "a TV turned off by hand stays off once the box has seen it on". The person said the box has the TV to itself.
- **Every 2 minutes.** Often enough that a dark window is short; rare enough that a TV still starting up isn't asked over and over. Rejected: every 30 seconds.
- **Active Source every 2 minutes, even when the TV is on the box.** tvbox2's TV can't say which input it shows, and can say it is on while dark. A TV already on the box doesn't change.
- **Not a standby and turn-on cycle.** That lit tvbox2's TV once by hand, but would blank a TV that was fine. If Active Source every 2 minutes doesn't light a TV that says it is on, that is the next step, decided from the log.

## Impact

- **Code:** `scheduler/player.js` (`tvKeep`, `lookAgainAtTv`).
- **Tests:** `player.test.js`.
- **Docs:** README, the tvbox-schedule skill.
- **Boxes:** needs an update (setup, with sudo) on each box.
- **Archive** after `check-tv-came-on`, whose requirement it changes.
