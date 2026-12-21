## Context

`tickNow` in `scheduler/player.js` notices when the filter to show changes (`name !== activeName`) and restarts mpv's playlist. The Pi 5's HDMI ports each have a CEC device (`/dev/cec0`, `/dev/cec1`, group `video`, which the service already has). `cec-ctl` (v4l-utils) is already on tvbox2's Raspberry Pi OS; on tvbox2, `cec-ctl -d /dev/cec0 --playback --osd-name tvbox2 --to 0 --image-view-on` was acknowledged and printed `Physical Address : 2.0.0.0`, and `--to 15 --active-source phys-addr=2.0.0.0` was sent; the same on `/dev/cec1` (no TV) printed `Not Acknowledged`.

## Goals / Non-Goals

**Goals:** a TV left asleep or on another input shows the window when a show starts.

**Non-Goals:** turning the TV off when black (a TV in standby may also stop answering, and the person may want it on); asking again during a show (it would undo someone choosing another input); a switch on the website to turn this off (not asked for; `wakeTv` is optional in `createPlayer`).

## Decisions

- **A new `scheduler/cec.js`**, like `tilt.js`: `wakeTv({ name, devices, runner })` tries each `/dev/cecN` in order with one `cec-ctl -d <dev> --playback --osd-name <name> --to 0 --image-view-on`, which claims a playback logical address (needed before sending; harmless if already claimed) and wakes the TV. A port whose output says `Not Acknowledged`, whose physical address is `f.f.f.f`, or whose run fails is skipped. On the first that works it sends `--to 15 --active-source phys-addr=<its address>` and answers `{ device, address }`. No devices: answers `null`. None works: rejects with the last port's reason. The OSD name is the box's hostname, cut to CEC's 14 characters.
- **The player asks when `name` changes to a filter**, in `tickNow`, without awaiting (a TV that doesn't answer takes `cec-ctl` a few seconds), one ask at a time; a show starting while an ask runs isn't asked again (the running ask covers it).
- **Logging:** success each time (a few times a day); failure once per distinct reason until a success; "no HDMI-CEC" once.
- **Setup installs `v4l-utils`**, so a fresh card doesn't depend on Raspberry Pi OS shipping it.

## Risks / Trade-offs

- [Some TVs ignore Active Source or need CEC turned on in their menus (Anynet+, SimpLink, Bravia Sync)] → the ask is logged; the README's troubleshooting line says to turn on the TV's HDMI control.
- [A TV switched to another input by hand is pulled back when the next show starts] → only at a show's start, a few times a day.

## Testability

`cec.test.js` drives `wakeTv` with a fake runner (two ports, the first not acknowledged). The player tests pass a fake `wakeTv` to `box()` and wait a turn of the event loop after each tick for the non-awaited ask. Setup's test checks `v4l-utils` in the apt-get call.

## Rehearsal

The rehearsal's container has no `/dev/cec*`, so it covers setup installing v4l-utils and copying cec.js, and the player running as before with no CEC device; the real ask was checked by hand on tvbox2.

## Text that changes

- README: one line under the TV's troubleshooting about the box switching the TV, and HDMI control in the TV's settings.
- The tvbox-schedule skill isn't in this repo; nothing else.

## Getting it onto the box

After the merge, on each box: `cd ~/tvBox && git pull && sudo bash scheduler/setup.sh`, then check the log for the `TV:` line once a show starts.
