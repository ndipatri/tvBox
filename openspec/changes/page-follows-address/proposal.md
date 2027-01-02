## Why

On January 2, 2027 the code on the cafe sign sent phones to `127.0.0.1`. The box had started while the network was down, so it opened the sign at `127.0.0.1`, and the sign makes its code from the address it was opened at. The sign was the only thing in its playlist, so it stayed open like that for more than half an hour after the network was back. The box's own code, in the corner, was right.

## What Changes

- A page the box hosts is opened again when the box has an IP other than the one the page was opened at, without waiting for its refresh.
- When the box loses its IP, its pages stay as they are: they work, and the address is most often the same when it is back.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `website-filters`: the box loads its own pages by its IP.

## Impact

`scheduler/player.js` and its tests. Setup has to be run on a box to get it.
