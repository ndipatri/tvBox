## 1. The check and the note

- [x] 1.1 Tests: the box checks whether a site lets it in; `takePagePicture` gives the page or the note
- [x] 1.2 `checkSite`, `noteHtml`, `takePagePicture` in `webshot.js`; the player's `webshot` uses `takePagePicture`

## 2. The player

- [x] 2.1 Tests: a site that refuses the box gets a note on the TV; a site that lets the box in again is shown
- [x] 2.2 `showPage` puts up a note and warns once; rehearsal check in `inside.sh`

## 3. Docs

- [x] 3.1 README (website filters, If something's wrong) and the tvbox-schedule skill

## Workflow follow-up

- [x] 4.1 Archive `filters-without-days` in this PR; update both boxes; point a filter at a refusing site and see the note (boxes updated; the note seen in the rehearsal)
