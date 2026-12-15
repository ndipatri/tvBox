## Context

`player.js` asks the TV through `tvWant('on' | 'off', said)`: asks run one at a time (`tvAsk.running`, with `tvAsk.next` waiting), never awaited by the tick. `cec.js` runs `cec-ctl`. Nothing reads whether an ask worked. On tvbox2 the box played to a dark TV, and a second ask turned it on. Why the first failed isn't known: that evening's log can't be read from here.

tvbox2's TV reports its power truthfully, on and standby (tried by hand for `tv-off-when-black`), but doesn't say which input it shows. `cec-ctl --give-device-power-status` prints the reply as `REPORT_POWER_STATUS (0x90):` and, on the next line, `pwr-state: on (0x00)`; the values are on (0), standby (1), to-on (2) and to-standby (3). With no reply it prints only the message it sent.

## Goals / Non-Goals

- Goal: a TV that missed being turned on, or turned to the box, gets there within a few minutes by itself.
- Non-goal: keeping the TV on or on the box's input all evening; finding out which input it shows; checking that it turned off; roboPower's asks.

## Decisions

**`cec.js`**
- `tvPower(options)` → `{ device, address, power }`, null with no CEC device, rejects when no TV acknowledges (as `firstTv` does). `power` is `'on'`, `'standby'`, `'to-on'`, `'to-standby'`, or null when the TV didn't say; read from the number after `pwr-state:`.
- `showBox(tv, options)` sends Active Source to all on `tv`'s port; `wakeTv` uses it too. Separate from `tvPower`, so the player can decide in between.

**`player.js`: `tvLook`**, null or `{ at, looks, asks, said }`: when the next look is due (steady clock), how many there have been, how many asks, whether the TV ever gave a status.

| When | What |
|---|---|
| `askTvToShow` | `tvLook = { at: now + 30 s, looks: 0, asks: 1, said: false }` |
| Black (clock set or not), following starts, no CEC device | `tvLook = null` |
| End of the tick, `tvLook` due and no ask running | A look, in the asks' lane (`tvAsk.running = 'look'`), so an ask wanted meanwhile waits in `next`. `looks + 1`, `at + 30 s` |
| Its answer, when `tvLook` is null or another one by then | Nothing |

| Answer | Looks 1, 3, 5, 7 | Looks 2, 4, 6 (1, 2, 3 min) | Look 8 (4 min) |
|---|---|---|---|
| on | Done: `showBox`, log if asked more than once | same | same |
| to-on | - | - | Done |
| standby, to-standby | - | Ask again | Done, with the warning |
| no acknowledgement | - | Ask again | Done |
| didn't say, never has | - | Ask again, done | - |
| didn't say, but has before | - | - | Done |

A failed `showBox` is ignored: the TV is on, and was told once already. The repeated ask goes through `tvWant` without starting the looking afresh.

Without `options.tvPower` (tests of other things) nothing is looked at, nor the steady clock read.

**Why 30 seconds and a minute:** TVs take 5 to 30 seconds to start, so asking again sooner would be for nothing, but the sooner the TV is seen on, the sooner it is the person's again. **Why not only repeat the ask after a minute, with no status:** simpler, but it couldn't say in the log what happened, nor go on until the TV is on.

## What tests and the rehearsal cover

| Scenario | How |
|---|---|
| asks the TV for its power; tells the TV to show its input | `cec.test.js`, a pretend `cec-ctl` |
| all others | `player.test.js`, ticking once a second on a pretend steady clock, with pretend `wakeTv`, `sleepTv`, `tvPower` and `showBox` that note each call with its time |

The rehearsal runs `player.js` and `cec.js`. Its fake `cec-ctl` says on unless a file says otherwise, and forgets the file when asked to turn on a second time. A new section after "Turning the TV" leaves one show on for a minute and a half and sees the TV asked again, then on.

Only a real TV can show that `pwr-state` is printed as above by this `cec-ctl`, and that a second ask brings the TV on.

## Risks

- [A TV that says standby though on] → asked 4 times in 3 minutes, which also pulls it back to the box's input; one warning per show.
- [The TV shows its input banner again half a minute in] → once per show.
- [`cec-ctl --playback` claims the address again at each look] → the same as for every ask now; watched on the real TV.
- [A look takes up to 5 seconds per port on a screen without CEC] → not awaited; at most 8 per show, and an ask waits for it.

## Getting it onto the box

After the merge: `cd ~/tvBox && git pull && sudo bash scheduler/setup.sh`. To go back: check out the previous commit and run setup again; nothing is stored.

Box only, on tvbox2: start a show and turn the TV off with its remote within 20 seconds; it comes back about a minute after the start, and the log says so. Turned off again after that, it stays off.

## Design review

Round 1: 3 BLOCKING, 7 WARNING, 6 SUGGESTION.

| Finding | Settled |
|---|---|
| BLOCKING: checks went on when roboPower took over, and could turn the TV on for black | roboPower ends the looking; its asks aren't checked at all |
| BLOCKING: contradicted roboPower's "once per change" | The same |
| BLOCKING: "comes back once" was wrong, it could be 3 times | Looks every 30 s but asks every minute, so it is usually once; the proposal says when it isn't |
| WARNING: the last check's table and text disagreed, the warning's number could be wrong | A column per look; the asks are counted |
| WARNING: Active Source went out before the player could decide | `tvPower` and `showBox` are separate |
| WARNING: no-answer scenario, the unchanged scenario, the archive order, the rehearsal, the test table | Rewritten as above |
| SUGGESTION: one missed status ended the checks | Only a TV that has never said is given up on |
| SUGGESTION: read tvbox2's log first | Can't from here; both causes are covered |
