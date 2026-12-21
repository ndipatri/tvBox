## Why

When a website's first picture fails, the box waits a whole refresh before trying again, and the site is left out of the round (black, for a filter of only that site) until then. On tvbox, renaming the CNN filter to ABC News, refreshed every 5 minutes, left the TV black for 5 minutes after one failed load; with a refresh of an hour it would be an hour.

## What Changes

- A site with no picture yet is tried again a minute after a failed load ends, whatever its refresh.
- A site that has a picture (also one at the TV's old shape, after a turn) still waits for its refresh after a failed load: its last picture stays on screen.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `website-filters`: "A page that can't be loaded" says when a site with no picture is tried again.

## Impact

- `scheduler/player.js` (`keepSitePictures`), `scheduler/tests/player.test.js`, the tvbox-schedule skill.
- Needs setup rerun on both boxes.
