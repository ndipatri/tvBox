# Chat dropouts

## Why

On December 26 the chat failed four times in half a minute with `The box can't reach Anthropic right now.` About one name lookup in ten was failing on the box's Wi‑Fi. The box tried once more, after 2 seconds, and gave up. It then forgot the question, so when the person typed "try again" the AI had nothing to try.

## What Changes

- **A request that never left the box is tried for up to a minute**, 5 times at most, after 2, 4, 8 and 15 seconds. The page says that it is trying again. The same goes for a key being checked.
- **A question that got no answer is kept**, and goes with the next one, so "try again" works. The AI is told not to do it unless the new message asks for it.
- **The README says what Android's Chrome does**: it makes a shortcut that opens in Chrome, and refuses to install an app.

A request that may have reached the company is still never sent twice: it could cost twice. Slow or busy companies still get one more try.

## Capabilities

### Modified Capabilities

- `box-chat`: how often a request is tried again, and what the AI is told of a question that failed.

## Impact

`scheduler/chat.js`, its tests, `README.md`, `.claude/skills/espresso-station/SKILL.md`. Both boxes need setup.
