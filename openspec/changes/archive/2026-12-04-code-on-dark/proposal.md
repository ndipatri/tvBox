## Why

A new box (tvbox2) with nothing scheduled and no photos shows a black screen with no address code, so nobody at the TV can reach its page to add photos. The code is kept off on a dark screen on purpose, so a window display goes fully dark at night; a picture frame at home wants the opposite.

## What Changes

- **A per-box switch under TV: "Keep the address up when the screen is dark".** Off unless ticked (so the window box stays dark at night, as now). When on, the code also stays up on a dark screen: nothing scheduled, black chosen under Play, or the clock not set yet, in the viewer's bottom-right corner, following turns and a new address, as anywhere else.
- **Saved on the box** with the existing switch, in `~/video-scheduler/address-code.json` (`{ show, onDark }`); `GET /api/address-code` answers `onDark` too, and `POST /api/address-code` takes `{ onDark }` (true or false), keeping the other setting.
- "Show the box's address on the TV" off still turns the code off everywhere.

## Capabilities

### Modified Capabilities

- `box-player`: the address code requirement also keeps it up on any dark screen when the box is set to.
- `override-website`: the address code switch requirement adds the dark-screen switch.

## Impact

- **Code:** `scheduler/logic.js` (`addressCodeOnDark`), `scheduler/player.js` (`followCode`), `scheduler/website.js` (the API and the checkbox).
- **Tests and docs:** `player.test.js`, `website.test.js`, README (picture frame and QR code paragraphs), the tvbox-schedule skill.
