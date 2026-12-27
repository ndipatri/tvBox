# Forms in the chat

## Why

A new cafe screen needs a computer today: the box's tools can make a page, but not put a design or a photo on it. And the chat takes only typed words, a poor way to give two coffees, three pictures and two grind sizes. The owner wants to make a cafe screen, and change parts of one, from the chat alone.

## What Changes

- **Forms.** The AI can show a form in the chat: text, numbers, choices, switches, sliders and photos from the phone. It describes the form as data in the A2UI 1.0 format, and the page draws it. A form can be for anything, not only a cafe.
- **A new cafe screen from the chat.** "Make a new cafe screen" gives a form for the cafe's name, picture and two coffees. The box makes the page, fills it in and shows how it looks. It goes on the TV only when asked.
- **Editing one.** "I opened a new bag of decaf" gives a form with only what may change, filled in with what the sign has now. One small change, such as a grind, is still made from the words alone, with no form.
- **New for every agent, the chat or a computer's:**
  - `make_page` can start a page from a design the box has. The espresso sign is the first.
  - `put_picture` puts a picture on a page.
  - `see_page` shows how a page looks without putting it on the TV.
  - `list_pages` gives the designs, and what may go in each part.
- **Claude Opus 5.6 is first in the chat's list**, and gets more room for an answer. A box already set up keeps the model it has.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `box-chat`: forms, photos from the phone, and which model comes first.
- `hosted-pages`: a page from a design, a picture put on a page, and a picture of a page.
- `agent-tools`: the tools for those.

## Impact

`chat.js`, `chat-page.js`, `chat-anthropic.js`, `mcp.js`, `pages.js`, `website.js`, `small_picture.js`, `player.js`, `setup.sh` and `sync_videos.sh`; new `form.js`, `chat-form.js` and `pages/designs.json`; their tests, the rehearsal, the README and the guides for agents. What the setup page says about cost and what is sent changes too. No packages. Both boxes need setup.

## Assumed product decisions

- **Editing means what is on the sign:** its words, pictures and grinds. Its layout stays the design's. Rejected: letting the AI rewrite the page's code.
- **A new screen isn't put on the TV by itself.** Rejected: showing it at once, since it would take the place of what is on.
- **The button on a form is the go-ahead** for what the form says. Deleting or replacing something still needs its own **Yes**.
- **A photo isn't sent to the AI with the form.** The AI gets a name for it. But once it is on a page, the AI looks at a picture of the whole page to check it, and the photo is in that. The setup page and the README will say so. Rejected: showing that picture to the person only, since the AI then can't see its own mistakes.
- **Photos only, no GIFs.** The sign's phone app still takes those.
- **A replaced picture stays on the page's folder.** Nothing shows it. Rejected: deleting it, which would need a **Yes** each time.
