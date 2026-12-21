## Context

`takePicture` runs Chromium with `--screenshot`; `usePicture` in `player.js` uses whatever arrives. A failure keeps the last picture; everything else replaces it. Tried on the box's image: no network or a refused connection saves no picture (a failure, as intended); one cut-off piece saves a picture and exits 0.

## Goals / Non-Goals

- Goal: nothing a bad network does puts a worse picture, or black, on the TV when there is a better one.
- Non-goal: pieces that the site answers with 404 or 500; pieces from other hosts; a page whose own script shows an error for another reason.

## Decisions

**Telling a half-loaded page:** `--log-net-log` writes Chromium's network log into the run's profile folder (deleted with it). `missingPiece` streams it a line at a time (a news site's is 25 MB): `REQUEST_ALIVE` gives each request's address and how it ended. Network errors only: -100 to -199, -7, -21, -324, -337, -354 to -356. An address (without its query) asked for again that then arrived isn't missing. A log that can't be read means nothing is missing. Rejected: driving Chromium over its debugging protocol (a rewrite of a part that works), and reading its console output (network failures aren't in it).

**What a try does** (`usePicture`):

| The try gave | With a good picture at this shape | Otherwise |
|---|---|---|
| the whole page | shown, kept on the card if an hour since the last | the same |
| part of it, or a refusal | the last one stays, for an hour from the first such try | shown |
| nothing | the last one stays | the site sits out |

With no picture at all, one kept on the card is taken first and counts as a good one. A try that gave part of a page, or with a kept picture showing, is followed by another a minute after it ends; the rest wait for the refresh.

**On the card:** `~/video-scheduler/.web-pictures/<hash of the address>-<shape>.png`, written aside and renamed, at most once an hour for each, the newest 20.

**The clock** (`followClock`): known once the network has set it, or 2 minutes (steady clock) after the box starts. Once known it stays known. Until then only an override until cleared plays (`whatToShowWithoutClock`).

## Risks / Trade-offs

- A box new from the card, never on a network, goes by the date of its software: a schedule could play out of season until it is online.
- When the network sets the clock, the schedule jumps to the right time.
