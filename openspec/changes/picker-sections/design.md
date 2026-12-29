# Design

## Context

`MediaPicker` in `chat-page.js` draws one grid of tiles from the options the box sends, uploads first. An upload's name starts with `photos/`, and nothing else's does. A tile's picture is asked for only when it comes into view.

## Decisions

- **The page splits them, not the AI or the box.** The options already say which is which by name, so nothing that is sent changes, and it holds whatever AI makes the form.
- **The browser's own `details` and `summary`.** They open and close by touch, keyboard and screen reader with no code of ours. What is in a closed one isn't in view, so its pictures aren't made until it is opened, which also saves the box work.
- **"Added on this box", not "On the box".** GitHub's videos are on the box too. It covers what the owner and guests add.
- **Open where something is ticked.** Editing Christmas opens on GitHub's videos, and Family on the photos. Both start open when both have ticks. Always starting closed would hide what the form is for.
- **Closing a section unticks nothing.** The ticks are the form's, not the tiles'.
- **No sections inside GitHub's**, such as one for each season. It is a dozen videos today.

## Risks / Trade-offs

- [Something ticked in a closed section is missed] → the count in the title.
- [Both open is as long as before] → closing the first is one tap.

## Getting it onto the box

Setup on both boxes. Going back is setup on the commit before.
