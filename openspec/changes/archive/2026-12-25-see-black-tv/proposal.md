# See a black TV

## Why

When the TV is black, mpv has no picture to save, so `see_tv` says "Can't see the TV right now" and the log gets a warning. It reads like a fault, though the box is doing what it should. This is the usual state of a box outside its schedule.

## What Changes

- Asked for a picture while there is nothing to show, the box says that the TV is black and why, without asking mpv and without a warning. A screen asleep with the device it follows is said to be asleep.
- `GET /api/tv` still answers 503 then, with the reason and `black: true`.
- `see_tv` passes the reason on and says that nothing is wrong.
- When the box really can't take a picture, nothing changes.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `box-player`: what the player answers when the TV is black.
- `override-website`: `GET /api/tv`.
- `agent-tools`: `see_tv`.

## Impact

`player.js`, `website.js` and `mcp.js`, their tests, the rehearsal, and the guides `tvbox-use` and `tvbox-schedule`. Also in this branch: `remove-settings-page` is archived, as both boxes run it.
