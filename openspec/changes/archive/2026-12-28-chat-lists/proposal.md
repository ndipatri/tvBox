# Lists in the chat

## Why

Asked for all the playlists, the chat answers with one dense paragraph (tvbox2, 2026-12-27). The words were right and hard to read on a phone, and to do something about one of them the owner has to type its name. The chat already draws forms from A2UI, a format that has lists, but the AI can use it only to ask for something, not to show it.

## What Changes

- **Lists.** The AI can show a list in the chat: a title, and for each item its name, a line or two about it, a short note such as `Playing now` or `Turned off`, and a small picture for a photo or video. The box makes it an A2UI 1.0 message, with A2UI's own `List`, and the page draws it. A list can be of anything the box has: playlists, photos and videos, or pages.
- **Buttons on each item**, at most four:
  - **Delete** on everything that can be deleted. The page asks for a **Yes** first, as it does now.
  - **Turn off** or **Turn on** in its place on a playlist from GitHub, which can't be deleted from a box.
  - **Edit** on everything that can be changed. It opens a form filled in with what is there now: a playlist's name, what it plays and when; a photo's tags; a page's contents.
  - **Play** on what can be played.
- **A tap is the same as asking in words.** It shows in the conversation as the person's own request, such as `Delete the playlist Party`, and the AI looks at what is there now before it does anything.
- **Short answers stay sentences.** A list is for three things or more.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `box-chat`: the AI can show a list, and its buttons ask for things.

## Impact

`chat.js`, `chat-page.js`, `chat-log.js` and `setup.sh`; new `list.js`, which has the list tool and makes its message; their tests, the rehearsal, the README and the tvbox-schedule guide. No packages, and nothing new for other agents: a list is only for the chat. Both boxes need setup.

## Assumed product decisions

- **Every item that can be deleted has Delete.** What can't be, doesn't: a playlist or video from GitHub would come back with the next sync. A playlist gets **Turn off** there instead.
- **A tap goes through the AI**, so it costs about as much as a typed request and takes a few seconds. Rejected for now: the box doing it at once with no AI. It would be quicker and free, but **Edit** needs the AI anyway, and the AI's next answer would not know what had changed.
- **A list says when it was made** and isn't updated: `As of 7:55 PM`. Rejected: changing old lists as things change, which would need the box to know what each item is.
- **Edit uses the form parts there are.** Hours are typed, such as `5 PM`, not picked on a clock. A clock is a possible next step.
- **No Delete all.** One tap is for one item.
