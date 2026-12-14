## 1. Tests first

- [x] 1.1 `fake_mpv.js`: the screen's output, `force-window` and the black clip; `player.test.js`: `monitorBox` and one test per scenario (12)
- [x] 1.2 New `screen_signal.test.js`: "kmsblank holds the signal off until it is let go", with real programs standing in
- [x] 1.3 `setup.test.js`: "setup lets the box turn the picture signal off"
- [x] 1.4 Run them: each that needs the new code fails on an assertion (the rest describe what must not change), and `node openspec/check-scenarios.js monitor-sleeps-with-device` reports nothing missing

## 2. The code

- [x] 2.1 `scheduler/screen_signal.js`; `setup.sh` (package, copy list)
- [x] 2.2 `player.js`: `standbyFailed`, `setScreen`, `turnSignalOff`, `followSignal`, and the tick
- [x] 2.3 README and the tvbox-schedule skill

## 3. Verification

- [x] 3.1 Every test file passes in the Linux container, and `node --check` on every changed `.js` file
- [x] 3.2 Disable check: 38 single-line breakages of the new code. All but two fail a test; those two are guards that another line also covers (an early answer in `snapshot`, and not closing a screen that is already closed)
- [x] 3.3 New checks in `inside.sh`, and `bash scheduler/tests/e2e/box.e2e.sh` passes: 155 passed, 0 failed (arm64, on the final code)
- [x] 3.4 On the person's Dell U2419H, from a temporary folder on the box with pretend readings: asleep a minute after the device stops and awake when it starts, while a show plays and while black; `kmsblank` gone after, the player never restarted. A 10-minute sleep woke too (`kmsblank` and mpv by hand)
- [x] 3.5 `openspec validate monitor-sleeps-with-device --strict`
- [x] 3.6 Implementation review: nothing BLOCKING; 3 WARNING and 5 SUGGESTION, all fixed (mpv's own lines filling the log while a monitor is missing, the fakes being too kind, a monitor returning to a show with the device off, letting go never waiting for ever, three gaps in the tests and docs). The fixes were tested but not reviewed again

## Workflow follow-up

- Archive after `tv-follows-device-power`.
- After the PR is merged, on the box: `cd ~/tvBox && git pull && sudo bash scheduler/setup.sh`.
- Box only: with roboPower switched on and the real lamp, the Dell sleeps a few seconds after it is switched off and wakes when it is switched on.
