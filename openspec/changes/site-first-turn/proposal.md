## Why

On tvbox, Mochi Cafe (the snowy village and the Nick's Cafe website) showed the village about three times in a row, a minute in all, before the website's first turn. The box queues three items ahead; the website's picture takes a few seconds to arrive, so the village filled all three. It happens each time the filter starts, and with roboPower each time the device comes back on, as the pictures are dropped when what plays stops.

## What Changes

- **A website's first picture gets the next turn.** When it arrives, what was queued behind the item on screen is queued again, with the website in its place in the round.

## Capabilities

### Modified Capabilities

- `website-filters`: a website that has just got its picture comes next in the round, instead of after what was queued while it waited.

## Assumed product decisions

- **Only the first picture.** A refreshed picture, or one for a turned TV, waits behind what is queued, as now: the site is already taking turns.
- **The item on screen plays to its end.** Cutting it short would jump; the website follows it.
- **Rejected for now: keeping the pictures while the filter is stopped,** so it would start with the website. A picture of a page an hour old would be shown, and the pictures would linger on the box while black.

## Impact

- **Code:** `scheduler/player.js` (website pictures).
- **Tests:** `player.test.js`.
- **Boxes:** needs an update (setup, with sudo) on each box.
