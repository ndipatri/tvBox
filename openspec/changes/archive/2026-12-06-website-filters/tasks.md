## 1. Website filters are usable

- [ ] 1.1 Tests: a website filter is usable; a filter with both tags and a website is skipped; a website filter with a bad address or refresh is skipped
- [ ] 1.2 `filterError` and `compileFilter` for `website`; `playlistItems` gives a website filter its page

## 2. Loading and showing the page

- [ ] 2.1 Tests: the box takes a picture of a page at the TV's size (webshot command line); a website filter shows its page; the page is loaded again on its refresh; turning the TV loads the page at its new shape; a page that stops loading keeps its last picture; a page that never loads leaves the screen black
- [ ] 2.2 `webshot.js`; the player shows, refreshes and replaces the picture, and logs

## 3. The website and setup

- [ ] 3.1 Tests: the website saves a website filter; the website plays a website filter only on its own; the page offers website filters; setup installs Chromium
- [ ] 3.2 Saving, Play refusing a mix, the editor's "Shows" choice, `chromium` in setup and the test image, rehearsal checks

## 4. Docs

- [ ] 4.1 README, the tvbox-schedule and emulator skills

## Workflow follow-up

- [x] 5.1 Update both boxes (done: Chromium 156 on both). Seeing a website filter on the TV moved to filters-without-days 3.1, as saving one without days was refused
