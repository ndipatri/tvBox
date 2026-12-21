## 1. Tests first

- [x] 1.1 `player.test.js`: a test per new scenario; the old tests' windows end before the 2-minute looks start

## 2. Code

- [x] 2.1 `player.js`: `tvKeep`, `keepTvOn`, `lookAgainAtTv`; `tvWant` with no `said` logs nothing

## 3. Docs

- [x] 3.1 README, the tvbox-schedule skill

## 4. Checks

- [x] 4.1 Disable check: with `lookAgainAtTv` off, 5 tests fail
- [x] 4.2 All tests (the known Mac gaps aside: `cards`, `sync`), the rehearsal (159 passed, 0 failed), `openspec validate --strict`, `node openspec/check-scenarios.js keep-tv-on`

## 5. On the box

- [x] 5.1 After the merge and setup on tvbox2: during a show, turn the TV off with its remote; it comes back within 2 minutes, and the log says `it was off during the show` and `it's on again`
- [x] 5.2 Archive after `check-tv-came-on`
