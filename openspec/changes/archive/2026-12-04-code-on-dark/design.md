## Context

`followCode` (player.js) hides the code when nothing is active (`!active`: nothing scheduled, black chosen, or the clock not set) and keeps it up on a black screen only when something active has no items that are there or fit. `logic.addressCodeOn()` reads `{ show }` from `~/video-scheduler/address-code.json` (on when missing or unreadable). The website's `GET/POST /api/address-code` read and write `{ show }`.

## Decisions

**One more field in the same file.** `{ show, onDark }`; `logic.addressCodeOnDark()` is true only when the file says `onDark: true` (off when missing or unreadable, so existing boxes don't change). Writing either field keeps the other.

**The player treats "dark with onDark" like "black because nothing fits".** In `followCode`, when nothing is active and `addressCodeOnDark()` is true (and the code is switched on), it takes the same path as an active pick with no items: draw the code if it isn't up or the address changed, retrying at most every `CODE_RETRY_MS` with no address or no code; never redraw it otherwise. With `onDark` off, nothing changes.

**API.** `GET /api/address-code` → `{ show, onDark, url }`. `POST /api/address-code` takes `{ show }` and/or `{ onDark }`, each true or false (anything else in either: 400 `Say true or false.`; neither: the same); logs `Address code on a dark screen: on|off (from the website).` for `onDark`.

**Page.** Under TV, below "Show the box's address on the TV": a checkbox "Keep the address up when the screen is dark", ticked as the box has it, posting `{ onDark }` on change.

## Testability

`player.test.js` through `codeBox` with `address-code.json` set to `{ show: true, onDark: true }` and black chosen or nothing scheduled; `website.test.js` through `site()` for the API and page markup.

## Rehearsal

Touches `player.js` and `website.js`. The rehearsal's black-screen check (code taken away on a chosen black) still holds with `onDark` off; a new check turns `onDark` on and expects the code up on that black, then off again.

## Box-only

On the real TV: tvbox2 with the switch on shows the code with nothing scheduled.
