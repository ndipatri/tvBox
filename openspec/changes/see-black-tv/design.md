# Design

## Context

mpv idles with nothing queued while the TV is black, and refuses `screenshot-to-file … window` then. The player knows why it is black: no filter plays, or nothing in what plays is there or fits the TV.

## Decisions

- **The player decides, before asking mpv.** It has the reason, in the words it logs already. Reading mpv's error instead would mistake a real failure for a black screen: mpv says `error running command` for both.
- **No drawn black picture.** A made-up picture would be sent as what the TV shows. With the address code up it would be wrong, so the words say that the code is there.
- **503 stays.** An older caller still sees "no picture"; `black: true` tells a newer one which kind.
- **A screen that isn't there** (a monitor that was unplugged while asleep) is still "Can't see the TV right now".

## Risks

- The answer goes by what the player means to show, not by what is on the glass: for a moment after a change the last picture may still be up.
