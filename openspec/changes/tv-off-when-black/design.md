## Context

`tickNow` in `scheduler/player.js` starts a filter when `name` changes and then calls `askTvToShow()` (unawaited, one at a time, `tvAsk.running`). `scheduler/cec.js`'s `wakeTv` tries each `/dev/cecN` with `cec-ctl ... --to 0 --image-view-on`, skipping ports that aren't acknowledged or have no physical address. On tvbox2 (TV at 2.0.0.0, the only CEC device on the bus) the TV answers Give Device Power Status, but doesn't answer Request Active Source whichever input it is on, so the box can't tell what input the TV shows; the person said the box has the TV to itself, so it doesn't need to.

## Goals / Non-Goals

**Goals:** the TV is off while the box is black, and on again when a show starts.

**Non-Goals:** checking the TV's input first (not possible on tvbox2's TV, and not wanted); turning off during the wait for the clock at boot (black for a few seconds, then possibly a show); a switch on the website.

## Decisions

- **`sleepTv({ name, devices, runner })` in `cec.js`** shares the port loop with `wakeTv` (`firstTv(args)`): `cec-ctl -d <dev> --playback --osd-name <name> --to 0 --standby`. Same answers: `{ device, address }`, `null` with no devices, rejects naming the plugged-in port.
- **One queue for both asks.** `tvWant('on' | 'off')`: if nothing runs it starts; if the same kind runs, the running ask covers it; otherwise it is kept as the next ask (replacing an older wish), run when the current one ends. So a show starting while the TV is being turned off still turns it on afterwards, and the old "the running ask covers the second start" holds.
- **When black:** each tick with no filter and the clock set, if the TV hasn't been asked off in this stretch of black, ask (`tvOffAsked`, cleared when a filter starts). Start-up black counts.
- **Logging:** success each time; failure once per reason per kind (`tvAsk.warned.on` / `.off`) until that kind works; "no HDMI-CEC" once, from either kind (the existing message).

## Risks / Trade-offs

- [Someone watching something else on the TV when the box goes black loses it] → the person said the box has the TV to itself.
- [A TV in deep standby might not wake on Image View On] → tvbox2's TV woke from standby when it was set up; checked again by hand on tvbox2 after this change.

## Testability

`cec.test.js` drives `sleepTv` with a fake runner. Player tests pass fake `wakeTv` and `sleepTv` that record `on`/`off` in order; a held promise checks the queue.

## Rehearsal

No `/dev/cec*` in the container: the player runs as before and logs "no HDMI-CEC" once. The real standby is checked by hand on tvbox2.

## Text that changes

- README: the HDMI line also says the box turns the TV off while black.
- `tv-input-over-hdmi` (unarchived): its "SHALL NOT turn the TV off" and the proposal's "Black never turns the TV off" go.

## Getting it onto the box

After the merge, on each box: `cd ~/tvBox && git pull && sudo bash scheduler/setup.sh`; on tvbox2 the TV should turn off right away (it is black until 5 PM).
