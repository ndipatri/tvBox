## 1. The box

- [x] 1.1 Tests: a GitHub filter turned off on a box doesn't play on its schedule; a GitHub filter turned off still plays when picked under Play; an unreadable list of turned-off GitHub filters turns none off
- [x] 1.2 `readGithubOff`, `off` on GitHub filters, skipped by `scheduledFilter` and `nextScheduleChange`

## 2. The website

- [x] 2.1 Tests: the website turns a GitHub filter off and on; the website refuses to turn off a filter that isn't from GitHub; the page offers turning GitHub filters off
- [x] 2.2 `POST /api/github-filters`, `off` in `GET /api/filters`, the switch on the page, and rehearsal checks in `inside.sh`

## 3. Docs

- [x] 3.1 README and the tvbox-schedule skill

## Workflow follow-up

- [x] 4.1 Update tvbox2 (tvbox at its next update); on tvbox2 turn Christmas off and check Monday nights are dark
