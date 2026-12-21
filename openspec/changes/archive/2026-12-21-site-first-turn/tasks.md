## 1. Test first

- [x] 1.1 `player.test.js`: "a website's first picture isn't kept waiting behind repeats", failing before the code (village, village, village, then S1)
- [x] 1.2 "a website with no picture yet is left out of the round" now expects S1 right after the first b

## 2. Code and docs

- [x] 2.1 `player.js`: `usePicture` and `keepSitePictures` say when a site got its first picture; the tick then queues again behind the item on screen (`refilterNow`)
- [x] 2.2 README

## 3. Checks

- [x] 3.1 Disable check: 4 one-line breakages, 3 caught; the fourth (a first picture lost while Chromium is busy) can't happen, as a picture only arrives with Chromium idle
- [x] 3.2 Implementation review: round 1, nothing blocking; the docs said "comes next" (true for one item only) and a refused site's note was untested, both fixed
- [x] 3.3 All tests on Debian, the rehearsal (156 passed, 0 failed), `openspec validate --strict`

## 4. On the box

- [x] 4.1 After the merge and setup on tvbox: with Mochi Cafe on, switch the lamp off and on; the village plays once, then Nick's Cafe
