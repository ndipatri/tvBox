## 1. Tests first

- [x] 1.1 `player.test.js`: `powerBox`, a fake player with roboPower (a fake `readPowerSensor` and steady clock, ticked second by second), and one test per scenario of "Turns the TV on and off with a device's power" (10), each named as its scenario
- [x] 1.2 New `power_sensor.test.js`: "the box reads roboPower's lines" and "the box finds roboPower's port", with a fake port, folder, clock and timer (two more scenarios added after the implementation review)
- [x] 1.3 `setup.test.js`: "setup lets the box read roboPower"
- [x] 1.4 `website.test.js`: one test per scenario of "Switches roboPower on and off" (4)
- [x] 1.5 Run them: each new test fails on an assertion, not a crash, and `node openspec/check-scenarios.js tv-follows-device-power` reports nothing missing

## 2. Reading roboPower

- [x] 2.1 `scheduler/power_sensor.js`: `parsePower`, `findPort`, `openPort`, `createPowerReader`; the tests of 1.2 pass, and `openPort` reads the real Photon on a Mac
- [x] 2.2 `setup.sh` (copy list, `dialout`) and `tvbox.service`; the test of 1.3 passes

## 3. Following the device

- [x] 3.1 `config.js` (`box.powerThreshold`) and `logic.js` (`POWER_PATH`, `readPower`)
- [x] 3.2 `player.js`: `tvWant(way, said)`, `followDevice`, `stopFollowing`, `powerReading`, and the reader started in `main`; the tests of 1.1 and every older player test pass

## 4. The website

- [x] 4.1 `website.js`: `GET` and `POST /api/power`, and the switch, threshold and reading under TV; the tests of 1.4 pass
- [x] 4.2 README (the parts, the HDMI paragraph, a section on turning the TV on with a device, troubleshooting) and the tvbox-schedule skill (files, setting, API, log lines, troubleshooting)

## 5. Verification

- [x] 5.1 Every test file passes (`sync.test.js` in the Linux container: the Mac has no `flock`), and `node --check` on every changed `.js` file
- [x] 5.2 `node openspec/check-scenarios.js tv-follows-device-power`
- [x] 5.3 Disable check: with the code reverted and the tests kept, each new test fails; then restore it: all 19 failed, the two added after the review included (and ten single-line breakages of the code each fail at least one)
- [x] 5.4 The table of scenarios and tests below
- [x] 5.5 New checks in `inside.sh` (design.md, Rehearsal), and `bash scheduler/tests/e2e/box.e2e.sh` passes: 142 passed, 0 failed (arm64, on the reviewed code)
- [x] 5.6 `openspec validate tv-follows-device-power --strict`
- [x] 5.7 Implementation review (`review-orchestrator`'s four reviewers, full report), until nothing is BLOCKING
  - Round 1: 1 BLOCKING (the minute went on counting after readings stopped), 14 WARNING. All fixed, with a test or rehearsal check for each one in the code.
  - Round 2, on the fixes: 0 BLOCKING, 6 WARNING (a stuck `stty` could hold up letting a port go; two gaps in the sensor's tests; three in the words). All fixed and tested after it.
  - Left, for the person to decide: an ask the TV doesn't answer isn't repeated until the device next turns on or off.

### Scenarios and their tests

Each fails with the code reverted (5.3).

| Scenario | Test file |
|---|---|
| the TV turns on when the device draws power | `player.test.js` |
| the TV turns off 5 seconds after the device stops drawing power | `player.test.js` |
| a short drop in the device's power leaves the TV on | `player.test.js` |
| the TV starts off when the device isn't drawing power | `player.test.js` |
| switching roboPower on takes the TV from the shows at once | `player.test.js` |
| shows starting and stopping leave the TV to the device | `player.test.js` |
| a box that stops hearing from roboPower leaves the TV as it is | `player.test.js` |
| a box with roboPower off turns the TV on and off with the shows | `player.test.js` |
| a box that can't read its roboPower setting doesn't follow it | `player.test.js` |
| switching roboPower off gives the TV back to the shows | `player.test.js` |
| the box reads roboPower's lines | `power_sensor.test.js` |
| the box finds roboPower's port | `power_sensor.test.js` |
| a port that sends no readings is let go and looked for again | `power_sensor.test.js` |
| a port that can't be opened is said once and never stops the player | `power_sensor.test.js` |
| setup lets the box read roboPower | `setup.test.js` |
| the website switches roboPower on and sets its threshold | `website.test.js` |
| the website refuses a roboPower setting it doesn't understand | `website.test.js` |
| the website shows roboPower's reading | `website.test.js` |
| the page offers roboPower | `website.test.js` |

## Workflow follow-up

- Archive after `tv-input-over-hdmi` and `tv-off-when-black`.
- After the PR is merged, on the box: `cd ~/tvBox && git pull && sudo bash scheduler/setup.sh`, then plug roboPower's USB into the Pi.
- On the advanced page, under TV: read the number with the device off and on, set the threshold between them, and switch roboPower on. Check the website's status line and the log.
- Box only: `ls /dev/serial/by-id` lists `usb-Particle_Photon…`.
- Box only: the TV turns on with the device, and off 5 seconds after it stops.
- Box only: unplugging roboPower leaves the TV and the player as they are (no new `Started.` in the log), and plugging it back in logs `roboPower: reading again.`
- Box only: a video that plays while the TV is in standby is there when the TV wakes.
