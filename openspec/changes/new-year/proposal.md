## Why

There is a new video for New Year's Eve: Mochi in a party hat, then fireworks and HAPPY NEW YEAR. No season covers it: on December 31 Christmas plays until 11 PM, and the TV is black at midnight and on January 1.

## What Changes

- A new season, New Year, with its own folder `new-year` and a GitHub playlist that every box gets:
  - December 31, 5 PM to 1 AM on January 1, so it is on at midnight;
  - January 1, 5 PM to 11 PM.
- It comes above Christmas in GitHub's list, so on New Year's Eve only the New Year video plays. Christmas keeps its own days, for a box that turns New Year off.

The dates are the same every year. The video names no year, so it can be used again.

On a box with playlists of its own, a new GitHub playlist arrives at the bottom of its list, as before. Where one of the box's own is on at the same time, New Year has to be moved above it there. A box whose own playlist is on all day goes on showing that.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `filters`: GitHub's playlists are five, with New Year before Christmas.
- `override-website`: the list of what can be picked has New Year.

## Impact

`playlists/filters.json`, `playlists/videos.json`, `playlists/new-year/`, the tests, the rehearsal's lists of playlists, the README and the two skills. No code changes, so setup doesn't have to be rerun: each box gets it with its next sync.
