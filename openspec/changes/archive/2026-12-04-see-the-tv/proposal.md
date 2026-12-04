## Why

From another room, or away from home, there's no way to tell what a box's TV is showing: whether Mochi is on, whether it's black, whether the picture is the right way up. A snapshot of the screen, taken by the player, answers that from a phone.

## What Changes

- **The player takes a picture of the TV on request:** mpv saves exactly what it draws on the panel (the address code included) as a JPEG in `/run/tvbox/tv.jpg`, and the player answers with it and how far mpv turns the picture for the TV.
- **`GET /api/tv`** answers that JPEG (`image/jpeg`, header `X-Turned: <degrees>`), or 503 `Can't see the TV right now.` when there's no picture.
- **A See the TV button** in the advanced page's TV section shows the picture, turned back upright the way the TV looks, with when it was taken. Tap again for a new one.

## Capabilities

### Modified Capabilities

- `box-player`: a new requirement, takes a picture of the TV.
- `override-website`: a new requirement, shows a picture of the TV.

## Impact

- **Code:** `scheduler/player.js` (`snapshot`, `readBytes` in the real io, passed to the website), `scheduler/website.js` (`GET /api/tv`, binary answers with headers, the button and `uprightTurn`).
- **Tests:** `fake_mpv.js` (`screenshot-to-file`), `player.test.js`, `website.test.js`, `inside.sh`.
- **Docs:** README ("Using it"), the tvbox-schedule skill.
