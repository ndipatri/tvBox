# Proposal

## Why

The chat can do nearly everything on the box, but someone who scans the code on the TV doesn't land there, and someone who does land there has to know what to type. The owner wants every code on the TV to open the chat, and the chat to greet people with a few things to tap, made from what people have asked this box before. The PIN stands in the way of that, and the owner doesn't need it.

## What Changes

- **One place for every code.** The box's own QR code and the one on the espresso sign both open the chat, at the same address. Today the first opens the photo page, and the second the sign's form.
- **Suggestions.** A new conversation shows up to five short requests above the field, such as `Change the decaf grind size`. A tap asks one, word for word.
- **Made by the AI.** The box gives the AI the last 50 questions and one tool, `show_suggestions`. It joins questions that differ only in a value, and puts the common ones first.
- **Made ahead of time.** The box does this once nobody has asked anything for 10 minutes, and only if there was something new. So they are there at once when the chat is opened, without the internet too.
- **The number of questions is a setting**, in the chat's settings: 10 to 200, or 0 for no suggestions.
- **BREAKING: no PIN.** Nobody is asked for one, to ask or to change the settings. A PIN a box has is deleted when it starts, and its chat goes on as set up.
- **The photo page stays**, at the box's own address. The chat has a link to it, **Add photos**, also before the chat is set up.
- **Taking the chat off asks first**, now that one tap would be enough.

## Capabilities

### New Capabilities
- `chat-suggestions`: what a new conversation offers to tap, what it is made from, when, and what it may cost.

### Modified Capabilities
- `box-chat`: no PIN; who can use the chat and change its setup; what the page says; how many phones it keeps a conversation for.
- `visitor-page`: the code on the TV no longer opens it; the chat links to it.
- `box-player`: the address code is of the chat.
- `espresso-sign`: the sign's code opens the chat, not the sign's form.
- `page-forms`: a form's address asks for no PIN.
- `agent-tools`: `about_box` gives nothing of the suggestions either.

## Assumed product decisions

Each can still be changed.

- **Anyone on the Wi‑Fi can change the chat's settings**: the model, the key, the daily limit, and taking it off. That is what removing the PIN completely means. Turned down: needing the saved key again to raise the limit, which is a PIN by another name. What still bounds the cost is the daily limit, and the key's own limit at Anthropic, which nobody on the Wi‑Fi can raise.
- **The sign's code opens the chat, not the sign's form.** So changing a grind from the sign takes a tap on a suggestion, and a few seconds of the AI, where today the form is there at once. Turned down: a different code on the sign, since the owner asked for one place. The old address, `/chat#edit=mochi-cafe`, keeps working for anyone who kept it.
- **Whoever puts in a key gets what is asked from then on.** Anyone on the Wi‑Fi could put in a key of their own account, and what is typed, pictures of the TV and photos would then go to that account. It is accepted with the PIN's removal. The log says that the key was changed, and the earlier questions are never sent with a new one.
- **Suggestions are the same for everyone**, and come from everyone's questions.
- **A tapped suggestion counts as asked**, marked as tapped. Without counting it, one that is tapped daily would drop out, since nobody types it any more. Without the mark, whatever is shown would stay forever.
- **Questions from before this change don't count.** They are kept in a way that can't be told from a **Yes** or a filled-in form. So each box starts with five suggestions of its own, until five questions were asked.
- **Suggestions are made by the model the owner picked** for the chat.

## Impact

- **Box:** `chat.js` (no PIN, phones, the settings), a new `chat-suggestions.js`, `chat-log.js`, `website.js`, and `address_code.js` and `player.js` (the code's address).
- **Phone app:** the PIN page goes; the set-up page, the conversation and the field change; built again into `scheduler/chat-app/`.
- **Sign:** `store.js`, `index.html`. tvbox's own sign takes it when its files are put on the page again.
- **Saved on the box:** `chat.json` loses the PIN and the passes, and gains the number of questions. A new `chat-suggestions.json`.
- **Words:** the README's chat part, and the guides `tvbox-schedule`, `tvbox-use` and `espresso-station`.
- **Cost:** about 1 to 3 cents each time with Claude Opus 5.6, by estimate; to be read in the log.
- **First:** `live-pages` and then `sign-videos` are archived, since this changes their rules and removes two of `sign-videos`' tests. `live-pages` waits for a look at tvbox about January 3.
