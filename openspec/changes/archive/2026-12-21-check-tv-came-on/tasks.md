## 1. Tests first

- [x] 1.1 `cec.test.js` and `player.test.js`: a test per scenario, failing before the code (see design.md)

## 2. Code

- [x] 2.1 `cec.js`: `tvPower`, `showBox`
- [x] 2.2 `player.js`: `tvLook`, `lookAtTv`
- [x] 2.3 Rehearsal: the fake TV says its power; a TV that missed being turned on

## 3. Docs

- [x] 3.1 README, the tvbox-schedule skill

## 4. Checks

- [x] 4.1 Disable check: 19 one-line breakages, all caught
- [x] 4.2 Implementation review: round 1, 1 BLOCKING (the rehearsal's fake TV couldn't wake), 4 WARNING (a box without HDMI-CEC looked at from its second show; two behaviours untested; the skill's list), all fixed
- [x] 4.3 All tests on Debian, the rehearsal (159 passed, 0 failed; again with `site-first-turn` merged in), `openspec validate --strict`

## 5. On the box

- [x] 5.1 After the merge and setup on tvbox2: start a show, turn the TV off with its remote within 20 seconds; it comes back about a minute after the start, and stays off when turned off again
- [x] 5.2 Archive after `tv-input-over-hdmi` and `tv-off-when-black`
