## 1. Tests first

- [x] 1.1 `cec.test.js`: "the box sends the TV the HDMI-CEC standby command"; player tests named after each scenario in the spec delta
- [x] 1.2 Run them: they fail on assertions, not crashes; `node openspec/check-scenarios.js tv-off-when-black` reports no missing tests

## 2. Turning the TV off

- [x] 2.1 `scheduler/cec.js`: `sleepTv`, sharing the port loop with `wakeTv`
- [x] 2.2 `scheduler/player.js`: one queue for on and off asks; ask off once per stretch of black with the clock set; `sleepTv` passed in `main`
- [x] 2.3 README's HDMI line; drop "never turns the TV off" from `tv-input-over-hdmi`

## 3. Verification

- [x] 3.1 Every test file passes except the known Mac gaps (`cards.test.js`, `sync.test.js`); `node --check` on player.js and cec.js
- [x] 3.2 `node openspec/check-scenarios.js tv-off-when-black` and `openspec validate tv-off-when-black --strict`
- [x] 3.3 Disable check: with the off ask commented out, the five new player tests fail; restored, 100 passed
- [x] 3.4 On tvbox2, `sleepTv()` put the TV in standby (its power status said standby) and `wakeTv()` turned it back on
- [x] 3.5 Rehearsal (tvbox-e2e image): 127 passed, 0 failed
