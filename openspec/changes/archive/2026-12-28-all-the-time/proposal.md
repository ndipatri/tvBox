# All the time, as a choice in a playlist's form

## Why

The owner edited a playlist in the chat and saw no way to say "just play this all the time". It could be done, with January 1 to December 31 and no times, but the form didn't say so. Nor did it say that the playlist they had open was already like that.

## What Changes

- The form for a playlist, made or edited, asks **When it plays**: all the time, on the days and times below, or only when picked by hand. It starts on what the playlist does now.
- All the time is saved as January 1 to December 31, all day, every day of the week. Only when picked is saved as no schedule. The days and times below then don't count.

- **Only one playlist plays all the time.** When one starts to, by a save or by being turned on, the box turns off any other that did. That one keeps its schedule, so turning it on again swaps them back. Playlists with days and hours of their own stay on. The owner asked for this while the choice was being built.
- The chat asks before that turns another off, and the box's answer names it.

## Capabilities

### Modified Capabilities

- `filters`: only one playlist plays all the time.
- `agent-tools`: an agent is told what that turned off.
- `box-chat`: what the AI is told to ask in a playlist's form, and the question before another is turned off.

## Impact

- `scheduler/logic.js` (what counts as all the time), `website.js` (saves and switches), `mcp.js` (what the tools say) and `chat.js` (an instruction, and the questions). No new part, tool or file, and nothing on the TV changes by itself.
- The README and the tvbox-schedule skill.
