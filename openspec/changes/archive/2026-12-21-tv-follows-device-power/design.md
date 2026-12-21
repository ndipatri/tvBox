## Context

See proposal.md - Why. Today `scheduler/player.js` turns the TV on and off with the shows: `tickNow` (every second) calls `askTvToShow()` when a filter starts and `askTvOffForBlack()` while black, and both go through `tvWant(kind)`, which runs one `cec-ctl` ask at a time and keeps one more waiting. `scheduler/tilt.js` and `followTilt` are the pattern for a sensor that is switched on per box on the website (`readTilt()` in `logic.js`, `setTilt` in `website.js`, `tilt.json`).

The website and the player run in one process. `main` in `player.js` builds both and hands the website what it needs from the player (`snapshot`, `refilter`).

roboPower's firmware (`hardware/roboPower/`) has been compiled and flashed, and its lines read on a Mac: one `{"power":N}` a second ending in CR LF. The sensor reads about 90-122 with the outlet as it was found, under the default threshold (1000; 200 at first).

## Goals / Non-Goals

**Goals:** the TV's power follows the device while roboPower is switched on, with nothing about roboPower able to stop or stall what plays.

**Non-Goals:** watts (the number is the sensor's swing); switching the device's power; reading roboPower over Wi-Fi or the Particle cloud; checking whether the TV really is on (the existing limit of `tv-off-when-black`); more than one roboPower on a box.

## Decisions

### A child process reads the port, not `fs.createReadStream`

New `scheduler/power_sensor.js` starts `sh -c 'exec <"$1" && stty raw -echo && exec cat' sh <port>` and reads its output. The port is opened once, `stty` sets that open port (no local echo back to the Photon, lines as they come), and `cat` takes the shell's place, so there is one child to watch and its exit means the port closed.

Opening the port in Node was rejected for two reasons:
- **Unplugging could stop the player.** systemd starts a service as a session leader. A session leader that opens a terminal device without `O_NOCTTY` gets it as its controlling terminal, and is sent SIGHUP when it hangs up, which ends Node. A child has a session of its own (`detached`), so if anything is sent SIGHUP it is the child, which was ending anyway. Tried on Debian 13 with a pseudo-terminal that goes away: Node reading it directly ended with SIGHUP (exit 129), and Node with this child carried on.
- **A port that goes quiet would hold a thread.** A read waiting on a tty keeps one of libuv's four file threads for as long as it waits, and can't be cancelled.

npm's `serialport` was rejected: the box uses only Node's built-in modules. `stty`, `cat` and `sh` are always on Debian.

### `createPowerReader({ listDir, open, steady, log, quiet, later })`

Returns `{ start(), latest() }`.
- **Port:** `findPort(listDir)` takes the first name (sorted) holding `Particle` in `/dev/serial/by-id`, or else `/dev/ttyACM0`. Looked up at every try, so a roboPower plugged in later, or into another socket, is found.
- **`open(port, { data, close })`** is the child above for real (`openPort`) and a fake in the tests. It answers `{ stop(why) }`. `data(text)` gets text as it arrives; `close(why)` comes once, when the child ends or can't start; `why` is the last line of its stderr without the `sh: 1: ` in front, or `the port closed` when it said nothing (an unplugged port is a plain end of file). It never starts a child for a port that isn't there (most boxes: a `sh` every 5 seconds for nothing), and a child that can't be started (no memory or file descriptors left) is a `close` too, not an exception that would end the player.
- **Lines:** text is kept until its newline. `parsePower(line)` answers the number or null: `{"power": <finite number>}` and nothing else (CR is JSON whitespace). An unfinished line over 1000 characters is dropped, so a port sending rubbish without newlines can't grow in memory.
- **`latest()`** is `{ power, at }` or null; `at` is the steady clock when the line arrived. It stays after the port closes: the player judges its age.
- **Silence:** every 30 seconds without a reading since the last look, the port is stopped: the child's whole process group is killed (as `webshot.js` does, so a stuck `stty` goes too) and the port counts as closed at once. So another device on `/dev/ttyACM0`, or a stuck port, can't keep a roboPower plugged in later from being found.
- **Retry:** on `close`, `later(try again, 5000)`. It logs `roboPower: no USB port (<why>).` unless already said since the last good line or `quiet()` (roboPower is off on the website). `quiet()` is checked at every failure, and while it is true the line counts as not said, so switching roboPower on with nothing plugged in says so within 5 seconds, every time.

It reads whether or not roboPower is switched on, so the website can show the number beside the switch. Unlike the tilt switch, whose pin reads as something even with no switch, no port means no reading, so there is nothing to be fooled by. Rejected: reading only while on (the person would have to let the TV follow a threshold they haven't set yet, to see the number to set it from).

### A steady clock for readings

A Pi starts with a wrong clock and jumps when the network sets it. Measured by `now()`, a jump forward would make fresh readings look hours old, and a jump back would hold the TV on for as long again. So the reader and the follower share `steady()` (milliseconds that only go forward: `performance.now()` in `main`, the fake clock in the tests). The schedule keeps using `now()`.

### `followDevice(threshold)` in `player.js`, before anything else asks the TV

`tickNow` reads `logic.readPower()` first. While `on`, with `readPowerSensor` given, `followDevice` runs; otherwise `stopFollowing` does.

State, made afresh when following starts: `{ since, tv: null | 'on' | 'off', drewAt, warned }` (`since`: when following started). `at` below is when the reading arrived, not the tick: the last reading before a silence is looked at for 10 seconds, and those don't count towards the 5 seconds.

| Each tick, the latest reading is | Then |
|---|---|
| 10 seconds old or more, or none for 10 seconds since following started | Warn once (`warned`); ask nothing |
| Not there yet, under 10 seconds since following started | Nothing |
| Fresh, after a warning | Log `roboPower: reading again.`, `drewAt = at` (the 5 seconds start again), then as below |
| Fresh and above the threshold | `drewAt = at`; if `tv` isn't `'on'`, ask on, `tv = 'on'` |
| Fresh and at or below it | If `tv` is null, or it is `'on'` and `at - drewAt >= 5 s`, ask off, `tv = 'off'` |

`tv` is null at start-up and when just switched on, so the first reading acts at once either way. After a warning with `tv` still null (nothing ever heard), the first reading is the start-up one and acts at once.

`askTvToShow()` and `askTvOffForBlack()` return straight away while following, so nothing else changes in `tickNow`.

**Leaving** (switched off, or the file can't be read): if following was under way, forget it, and if a filter is playing, call `askTvToShow()`, even if the TV was last asked on for the device: it may not have answered, and asking a TV that is on does nothing. While black, `askTvOffForBlack()` asks by itself on the same tick, because `offAsked` is cleared on leaving.

### The TV queue is told what to say

`tvWant(way, said)` takes the direction (`'on'`/`'off'`) and the words for the log when it works, instead of one kind with fixed words. `running` and `next` hold `{ way, said }`, and an ask in the running direction is still covered by it. The failure lines, and warning once per reason and direction, stay as they are. Rejected: new kinds `device-on`/`device-off`: each comparison would then have to know which kinds are the same ask to the TV.

| Ask | Logged when it works |
|---|---|
| a show starts | `TV: asked it to turn on and show the box (…)` (unchanged) |
| black | `TV: turned it off for black (…)` (unchanged) |
| device above the threshold | `TV: turned it on, the device is drawing power (<reading>) (…)` |
| device below it for 5 seconds | `TV: turned it off, the device stopped drawing power (…)` |

As today, an ask the TV doesn't answer isn't repeated until the next change.

### The setting and the website

- **`logic.readPower()`** → `{ on, threshold }` from `POWER_PATH` (`<videoRoot>/power.json`), like `readTilt()`: off and `config.box.powerThreshold` (1000) when nothing is saved or it can't be read (warned once). A saved threshold that isn't a whole number from 1 to 4095 counts as the default.
- **The player's `powerReading()`** → `{ power, secondsAgo }`, or null with no reading or one 10 seconds old or more (the same limit as following), passed to the website by `main` as `snapshot` is. The website doesn't need the steady clock.
- **`GET /api/power`** → `{ on, threshold, reading, above }`, `above` false with no reading.
- **`POST /api/power`** `{ on?, threshold? }`, no PIN, at least one of them, each checked; what isn't given is kept. With only a threshold while off, it answers `Saved. It's used once you switch this on.` and logs `roboPower: off, threshold 900 (from the website).`
- **The page:** under the tilt switch: the switch, the threshold with Set, and a line with the reading: `roboPower reads 1712 now, above the threshold.`, `roboPower reads 15 now, not above the threshold.`, or `No reading from roboPower. Is it plugged into the box by USB?` (while switched off, `No reading from a roboPower.`, so a box without one shows nothing that looks like a fault) `refresh()` (every 3 seconds) fills them, but not the threshold while the person has typed one they haven't Set.

### Setup

`power_sensor.js` joins the copy list; `dialout` (which owns `/dev/ttyACM*` on Debian) joins the group loop, `usermod -aG` and the unit's `SupplementaryGroups`.

## Testability

| Scenarios | Reached through |
|---|---|
| Turns the TV on and off with a device's power (10) | `player.test.js`: the fake player with `readPowerSensor` and `steady`, ticked second by second, fake `wakeTv`/`sleepTv` |
| Reads roboPower over USB (4) | new `power_sensor.test.js`: `createPowerReader` with a fake `listDir`, `open`, clock and `later`; `openPort` itself on paths that can't be read |
| setup lets the box read roboPower | `setup.test.js`'s dry run, and the unit it installs |
| Switches roboPower on and off (4) | `website.test.js`: the handler, with a fake `powerReading`; the page's text |

## Rehearsal

The change touches `setup.sh`, `tvbox.service`, `player.js` and `website.js`. The existing checks cover setup finishing, systemd accepting the units, and the player and website running. New checks in `inside.sh`:
- `/opt/tvbox/power_sensor.js` is there and the box's user is in `dialout`.
- With roboPower off (as shipped), the log says nothing about it.
- With a pretend port, the box reads it through the real `sh`, `stty` and `cat`: a Python pseudo-terminal (a real tty, so `stty` works on it, unlike a FIFO) linked as `/dev/serial/by-id/usb-Particle_Photon_rehearsal-if00` sends `{"power":1712}` each second, and `GET /api/power` reports it. Root makes the link; the pseudo-terminal is made readable to `dialout` as udev does for the real port.
- Switched on with 1712, the TV is asked to turn on for the device. The container has no CEC device and the player gives up on CEC at the first ask, so from the start it gets a pretend one: an empty `/dev/cec0` (the box only lists the name) and a fake `cec-ctl` that records its arguments and answers with a physical address. The log then says `TV: turned it on, the device is drawing power (1712)`.
- The pretend port goes away: the player keeps running and warns once. roboPower is then switched off again, so the checks after it are as before.

The player isn't a session leader there, so the rehearsal doesn't show the SIGHUP case; the unplug is checked on the box.

**Only on the box:** that the Pi lists the Photon under `/dev/serial/by-id`, that the real TV turns on and off with the device, that unplugging roboPower doesn't restart the player, and that a video playing while the TV is in standby (new with this change) is there when it wakes.

## Risks / Trade-offs

- [The threshold is under the sensor's noise, so the TV never turns off] → 1000 is well above the noise seen; the website shows the reading beside it.
- [The player looks about once a second, so it can miss one reading of two that arrive between looks] → a device that draws does so for many readings.
- [A device whose draw rises and falls, like a compressor or heater, turns the TV off in its pauses] → only pauses under 5 seconds are ignored; the person chose that for a lamp, over the minute it was first.
- [With no Particle port, `/dev/ttyACM0` may be another USB device] → the box has no other; its lines aren't `{"power":…}`, so they are ignored.
- [The box restarts, or TV's remote is used, while the device draws] → at start-up the TV is asked again; a TV switched off by hand stays off until the device stops and starts again, as with shows today.
- [The sensor is lost while the TV is on] → it stays on, as decided; the log warns once.
- [The Photon opens the port but stops sending] → the same: no reading for 10 seconds. A Photon that restarts closes the port, which is tried again.

## Text that changes

- README: a plain section on turning the TV on with a device, a line in the parts list, the HDMI paragraph, the troubleshooting table.
- The tvbox-schedule skill: `power_sensor.js`, `power.json`, the `dialout` group, `powerThreshold`, `/api/power`, the log lines, troubleshooting.

## Getting it onto the box

roboPower's Photon already has the new firmware (another one: see `hardware/roboPower/README.md`). Setup must be rerun (`scheduler/` changed). After the merge, on the box: `cd ~/tvBox && git pull && sudo bash scheduler/setup.sh`. Then plug roboPower's USB cable into the Pi and, on the website's advanced page under **TV**:
1. Read the number with the device off, then on.
2. Set the threshold between them.
3. Switch on **Turn the TV on and off with a device plugged into roboPower**.

Check: the TV turns on with the device and off 5 seconds after it stops, and the log says `TV: turned it on, the device is drawing power (…)`. To go back, switch it off: the TV follows the shows as before.

## Design review

Reviewed by an independent read-only agent following the `review-opsx-design` skill, on 2026-12-13: 1 BLOCKING, 4 WARNING, all settled before the tasks were written.

| Finding | Settled by |
|---|---|
| BLOCKING: the rehearsal couldn't show that the TV is asked for the device, because the player gives up on CEC at the first ask | A pretend CEC device and `cec-ctl` from the start of the rehearsal (see Rehearsal) |
| WARNING: switching roboPower on mid-show with the device off: at once, or after a minute? | At once; now in the requirement, its own scenario and the assumed decisions |
| WARNING: starting the minute again after lost readings was in no scenario | In the requirement and the lost-readings scenario |
| WARNING: the website could show an old reading as if it were live | A reading 10 seconds old or more is no reading; in the spec, with the page's exact words here |
| WARNING: the pretend port would be unreadable to the box's user | Made readable to `dialout`, as udev does (see Rehearsal) |

Suggestions taken: what `<why>` says on a plain unplug; splitting the unreadable-setting scenario from the as-shipped one; repeating the no-port line each time roboPower is switched on; the standby-while-playing and real-unplug checks on the box; the firmware comment about its noise; mentioning the flash in the rollout; naming the two older requirements this one takes the place of. Missing a lone high reading between two looks is accepted under Risks.
