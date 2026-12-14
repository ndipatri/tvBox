## Context

See proposal.md - Why. `followDevice` in `scheduler/player.js` asks the TV through `tvWant`, which runs `cec-ctl` and rejects with `the TV didn't answer on /dev/cec0` for a screen without HDMI-CEC. mpv draws straight to the screen (`--gpu-context=drm`), so it is the only program that may change the screen's output while it has it open.

Tried on the person's box (Pi 5, Raspberry Pi OS on Debian 13, mpv 0.40, kms++-utils 0~git20250807) with its Dell U2419H:

| Tried | Result |
|---|---|
| `kmsblank` while mpv has the screen | Ends at once, exit 255, `Failed to set DPMS: -13` |
| `kmsblank` once mpv has closed its output | The connector's `dpms` is `Off` within 0.05 s; the monitor goes into power save (seen by the person) |
| Ending `kmsblank`, then mpv opening its output again | The picture is back; the player and mpv never restarted |
| `force-window=no` while mpv is idle with its output open | Nothing: mpv only looks at it when a file ends or fails |
| The same, then playing a tiny black clip | The output closes when the clip ends (0.07 s) |
| `force-window=yes` while idle with the output closed, then the clip, then `stop` | The output opens and stays open, black |

## Goals / Non-Goals

**Goals:** a monitor sleeps and wakes with roboPower's device, with nothing in it able to stop the player or leave the screen dark when it should be on.

**Non-Goals:** sleeping for black (proposal.md); knowing whether the monitor really slept; DDC/CI (the monitor's own control channel: needs the `i2c-dev` module, another package and root, and monitors differ in whether they can be woken by it).

## Decisions

### `kmsblank`, held by the player

New `scheduler/screen_signal.js`: `cutSignal({ start, settleMs })` starts `kmsblank` and answers a promise of `{ gone(), restore() }` once it has run for half a second (it fails within 0.05 s when it can't have the screen). It rejects with the last line it printed, or why it couldn't be started. Versions from November 2026 on end at once unless given `-w`, which older ones don't know, so one that ends well at once is started again with it. `restore()` ends it and resolves when it has gone, which is when the screen is free: SIGTERM, then SIGKILL after 2 seconds, and it stops waiting a second after that, so the tick can't hang on it. `gone()` says whether it has ended by itself.

`kmsblank` stops when its input ends, and a service's input is `/dev/null`, so it gets a pipe that stays open. It needs only the `video` group, which the service has. It is in the service's control group, so systemd ends it with the player: the box can't restart with the screen held off.

Rejected: writing to `/sys/class/graphics/fb0/blank` (needs root); ending mpv (the player restarts when mpv ends); our own program for the kernel's display interface (`kmsblank` is that program).

### mpv lets go of the screen first, and takes it back after

In `player.js`:
- `setScreen(false)`: `force-window=no`, play the clip (`av://lavfi:color=c=black:s=64x64:d=0.1`), wait until `vo-configured` is false, `stop`.
- `setScreen(true)`: `force-window=yes`, play the clip, wait until `vo-configured` is true, `stop`.
- Both throw away the clip's events, so `keepPlaying` never sees them.

Waiting is asking every 50 ms for up to a second (0.07 s was the longest seen). Both run inside the tick, which already has mpv to itself (`serially`).

### When: `wantSignalOff`, acted on by the tick

State: `signal = { off (wanted), held (cutSignal's answer), closed (mpv is without the screen), lost (and couldn't get it back), dark (nothing may play this tick), warned }`.

- **Wanted off** when an ask for standby fails, or there is no HDMI-CEC, and `following.tv` is `'off'` at that moment. `following.tv` is set before the ask, and is looked at when the answer comes, so a device back on meanwhile keeps its picture, and an ask started for black just before roboPower was switched on counts too.
- **Wanted on** at once when `followDevice` sees the device above the threshold, and when following stops.

`tickNow`, after roboPower's part:
1. `followSignal()`: held but not wanted: `restore()`, `takeScreen()`, log. Held but `gone()`: the same with a warning, and not wanted any more (tried again at the device's next stop, not every second). mpv that can't have the screen back (the monitor dropped off the HDMI port while asleep) leaves `closed` and `lost` set, so this is tried again every tick until it can, and nothing is queued to fail meanwhile. mpv writes its own lines about a screen it can't open to the log, so once that has been said, its `msg-level` is `all=no` during each further try.
2. `dark` is set, once for the tick: off is wanted, or `closed`. The choice of what to show is made and reported as ever, but while dark the filter counts as none. So the existing move to black sets the show aside and stops mpv, and the existing move from black carries on from there. The address code comes down too.
3. At the end of the tick, dark, wanted and not held: `setScreen(false)`, `cutSignal()`, log. (An ask that fails partway through a tick waits for the next one, so what plays is always set aside first.) If either fails: warn once per reason, `takeScreen()`, not wanted any more, so the next tick plays on. (If the screen can't be taken either, there is nothing to play on: off stays wanted and is tried again, so a monitor that returns while the device is off goes to sleep.)

The picture is back on the tick that sees the reading, before the show is queued.

`snapshot()` answers null without a warning while `closed`; the website then says `Can't see the TV right now.` as it does today.

### What the log says

| When | Logged |
|---|---|
| the screen doesn't answer | the existing `WARNING: Couldn't turn the TV off: …`, once |
| signal off | `TV: turned its picture signal off, the device stopped drawing power.` |
| signal back | `TV: turned its picture signal back on.` |
| can't turn it off | `WARNING: Couldn't turn the picture signal off: <why>`, once per reason until it works |
| the screen isn't there on waking | `WARNING: The screen isn't there to turn back on. Trying until it is.`, once |
| it came back by itself | `WARNING: Couldn't keep the picture signal off.` |

### Rejected: switching mpv to `--vo=null` and back

It would let the show play on unseen. But if the screen can't be opened again, mpv is left with no output at all and the items that play fail one after another; an idle mpv that is asked again each tick has neither problem.

## Testability

`player.test.js`: `powerBox` with a fake `cutSignal` and `sleepTv`/`wakeTv` that don't answer. The fake mpv gains `force-window`, `vo-configured` and the clip, behaving as tried above (an idle mpv ignores `force-window`), and the fake `cutSignal` fails while mpv still has its output open, as `kmsblank` does. New `screen_signal.test.js`: `cutSignal` with small real programs standing in for `kmsblank`. `setup.test.js`: the package and the copied file.

## Rehearsal

New checks in `inside.sh`, after roboPower's: the pretend `cec-ctl` stops answering and a pretend `kmsblank` is used. The real mpv closes its output before `kmsblank` starts and opens it again after; the frames stop and come back; a killed `kmsblank` is noticed. `kms++-utils` is really installed by setup there.

**Only on the box:** the monitor going to sleep and waking, after a long sleep too.

## Risks / Trade-offs

- **The screen may flash the text console** for a moment between mpv closing and `kmsblank` starting. → Both are within 0.1 s or so.
- **A monitor that drops off the HDMI port while asleep** leaves mpv nothing to open until it is back. → Tried every tick; and a 10-minute sleep on the Dell.
- **A TV with HDMI-CEC switched off in its settings** also gets no signal, and shows its own "no signal" until it turns itself off. → Better than staying on; README says to switch HDMI control on.
- **A TV that misses one standby** is put to sleep by the signal instead, and woken by both.

## Design review

An independent review of this design against the code, mpv 0.40 and kms++:

| Finding | Settled |
|---|---|
| BLOCKING: nothing tried again when mpv couldn't have the screen back | `closed`, tried every tick; scenario added |
| WARNING: off could be wanted partway through a tick, cutting a show not yet set aside | `dark`, set once a tick; tested |
| WARNING: a lost roboPower leaves a monitor dark, with no remote to wake it | Kept, as the person chose for a TV; now in proposal.md to confirm |
| WARNING: an address code kept up while dark was drawn with no screen | Taken down while `dark`; tested |
| WARNING: newer `kmsblank` ends at once without `-w` | Started again with it; tested |
| WARNING: `following.tv` was set after the ask | Set before it |
| SUGGESTION: a picture asked for during a change could log a warning | None while `closed` |
| SUGGESTION: `--vo=null` instead of the clip | Rejected, above |
