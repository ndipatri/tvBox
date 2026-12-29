# The pictures to tick, in two sections

## Why

Editing a playlist shows every photo and video on the box in one long grid. The owner's own photos and GitHub's season videos are different things, and the owner wants them apart, each in a section that can be closed.

## What Changes

- The pictures to tick are in two sections, **Added on this box** and **From GitHub**, in that order. Tapping a section's title opens or closes it.
- Each title says how many in it are ticked, such as `2 of 14 ticked`, and that changes with each tap. So what is ticked in a closed section isn't forgotten.
- A section starts open when something in it is ticked. When nothing is ticked at all, as for a new playlist, **Added on this box** starts open.
- With only one kind to show, such as a form to delete photos or a box nobody has added to, there are no sections, as now.

## Capabilities

### Modified Capabilities

- `box-chat`: how the page draws the photos and videos to pick from.

## Impact

- `scheduler/chat-page.js` only. The form, what the AI is told and what is saved stay the same.
- The README's words on **Edit**.
