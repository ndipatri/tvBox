## Context

`check-tv-came-on` looks at the TV every 30 s after asking it to turn on for a show, up to 8 times (`tvLook`), then sets `tvLook = null` and leaves the TV alone. Looks and asks share one lane (`tvAsk.running`), never awaited by the tick. tvbox2's TV said "on" with a dark screen, so that check passed while the window was dark.

## Goals / Non-Goals

- Goal: while a show plays, a TV that went off, went to another input, or says on while dark is asked again within 2 minutes.
- Non-goal: telling a dark TV that says on from one that is fine (CEC can't); a standby and turn-on cycle; roboPower's asks.

## Decisions

**`tvKeep`**, null or `{ at, was, changed }`: when the next look is due (steady clock), what the last look found (`on`, `to-on`, `off`, `silent`, `unanswered`), and the trouble last logged.

| When | What |
|---|---|
| `lookAtTv` sees on | `tvLook = null`, `tvKeep = { at: now + 2 min, was: 'on' }` (it is told to show the box, as before) |
| `lookAtTv`'s last look, or a silent TV asked once more | the same, with `was` from that look, and `changed` set, as that look already logged |
| A new show (`askTvToShow`), black, following starts, no CEC device | `tvKeep = null` |
| End of the tick, `tvKeep` due, no `tvLook`, no ask running | `lookAgainAtTv`: a look in the asks' lane, `at + 2 min` |
| Its answer when `tvKeep` is null or another by then | nothing |

| Answer | Then |
|---|---|
| on | `showBox`; `TV: it's on again.` when the last look wasn't on |
| to-on | nothing |
| standby, to-standby | `tvWant('on')`, logged `it was off during the show …` unless already logged since it was last on |
| no power status | the same, `it doesn't say whether it's on during the show …` |
| not acknowledged | the same, `it hadn't answered during the show …` (the ask's own warning is logged once, as ever) |

`tvWant` takes a null `said` to log nothing.

## Risks / Trade-offs

- A TV that shows a banner on every Active Source shows it every 2 minutes. tvbox2's doesn't say; if it does, the next change can send it only when a look finds the TV not on.
- A TV that says on while dark and ignores Active Source stays dark: the log shows only the first ask. The skill's troubleshooting says what to try.
