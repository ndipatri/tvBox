## 1. Tests first

- [x] 1.1 `scheduler/tests/cec.test.js` ("the box sends the TV the HDMI-CEC commands for its input", errors, no device, the OSD name); player tests ("the box asks the TV to show it when something starts playing", "the box doesn't ask the TV while black", "a TV that doesn't answer is logged once", "a box with no HDMI-CEC asks no TV", one ask at a time); setup test ("setup installs the HDMI-CEC tools")
- [x] 1.2 Run them: they fail on assertions (and cec.js missing), not crashes; `node openspec/check-scenarios.js tv-input-over-hdmi` reports no missing tests

## 2. The ask

- [x] 2.1 `scheduler/cec.js`: `wakeTv`, `osdName`, `cecDevices`
- [x] 2.2 `scheduler/player.js`: `askTvToShow` when `tickNow` starts a filter; `wakeTv` passed in `main`
- [x] 2.3 `scheduler/setup.sh`: installs v4l-utils, copies cec.js
- [x] 2.4 README: one line after "each box starts by itself"

## 3. Verification

- [x] 3.1 Every test file passes except the known Mac gaps (`cards.test.js` without Python's yaml, `sync.test.js` without `flock`); `node --check` on player.js and cec.js
- [x] 3.2 `node openspec/check-scenarios.js tv-input-over-hdmi`: all 273 scenarios have a test of the same name
- [x] 3.3 Disable check: with the `askTvToShow()` call commented out, four player tests fail; restored, 95 passed
- [x] 3.4 On tvbox2, `cec.js`'s `wakeTv()` answered `{ device: '/dev/cec0', address: '2.0.0.0' }`
- [x] 3.5 Rehearsal (tvbox-e2e image): 127 passed, 0 failed; setup's install line names the HDMI-CEC tools
- [ ] 3.6 After the merge and setup on tvbox2: with the TV on another input, start a show (Play) and see the TV switch to the box
