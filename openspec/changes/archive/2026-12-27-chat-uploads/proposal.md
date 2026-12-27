# Photos and videos from the chat

## Why

The chat can make a filter, but only from what is already on the box. New photos and videos have to be added on the upload page first, under a visitor's name, and then found again from the chat. The owner wants to add them in the chat and use them in a filter in one go.

## What Changes

- **A form can take photos and videos**, several at once, with a new part, `FilePicker`. The phone shows each with its progress and its shape, and says which won't show the way the TV faces.
- **A new tool, `add_uploads`,** puts what was picked among the box's uploads with a tag, so a filter can play it.
- **Limits:** a video from the chat is at most 200 MB, and a form takes at most 20 files.
- `PhotoPicker`, one photo for a page, stays as it is.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `box-chat`: files in a form, their limits, and when they go.
- `agent-tools`: `add_uploads`.

## Impact

`form.js`, `chat-form.js`, `chat.js`, `chat-page.js`, `website.js` and `mcp.js`; their tests, the rehearsal, the README and the guides for agents. No packages. Both boxes need setup.

## Assumed product decisions

- **200 MB a video**, about one to three minutes from a phone. The owner asked for a limit and named no number; it is `MOST_BYTES` in `form.js`, which the page uses too. The upload page keeps its 1 GB. Rejected: the same limit there, since nobody asked to take that away.
- **Photos are redrawn on the phone**, at most 1920 pixels, the TV's own long side, so where they were taken isn't kept. **Videos go as they are**: a phone can't redraw one, so a video may still say where it was taken, as on the upload page. The README says so.
- **A tag is always given.** An upload without one could only be played with all the others.
- **Tapping the form's button is the go-ahead to add.** Replacing a filter still needs its own **Yes**.
- **The AI isn't sent the files.** It gets a name for each, and whether it is a photo or a video. It can look at one with `see_uploads` once it is added.
