## 1. Tests first

- [x] 1.1 `webshot.test.js`, `player.test.js`: a test per new scenario

## 2. Code

- [x] 2.1 `webshot.js`: `missingPiece`, `savePicture`, `savedPicture`
- [x] 2.2 `player.js`: `usePicture`, `keepPicture`, `followClock`; `logic.js`: `whatToShowWithoutClock`

## 3. Docs

- [x] 3.1 README, the tvbox-schedule skill

## 4. Checks

- [x] 4.1 With the box image's Chromium: a missing `beans.json`, a photo cut off partway and every piece dropped are noticed; the whole cafe page and ABC News aren't
- [x] 4.2 Disable checks (10, each fails a test), all tests (`cards` and `sync` on Linux), the rehearsal (159 passed, 0 failed), `openspec validate --strict`, `node openspec/check-scenarios.js show-through-outages`

## 5. On the box

- [ ] 5.1 After the merge and setup: the cafe sign still refreshes, and its picture is in `~/video-scheduler/.web-pictures`
- [ ] 5.2 Archive after `retry-missing-picture` and `keep-tv-on`
