# Proposal

## Why

With no PIN, any guest on the Wi‑Fi can change the chat's model, key and daily limit, or take the chat off. The owner wants a PIN for that, and only for that. They also want no settings page: every change on the box is asked for in the chat and made by a tool, which draws what it needs.

## What Changes

- **A tool, `change_settings`.** Asked `Change the model`, the chat's AI calls it, and it shows a form: the model, a new key, the daily limit, how many questions the suggestions are made from, and the PIN. It also shows the form that takes the chat off.
- **The PIN is checked by the box and never given to the AI.** So the AI can't tell it to anyone, whatever it is asked. The same goes for the key. Neither is in the conversation, in what is kept of it, or in the log.
- **The PIN is in a file on the box**, `~/video-scheduler/chat-pin`, which only the box's own user can read. Setup makes one of six digits when there is none, and says where it is, not what it is. The owner reads or changes it over `ssh`.
- **BREAKING: no settings page.** The **Settings** link and its page go.
- **A key screen, only when the chat has no key that works**, as no AI can be asked then. It asks for the PIN and a key, and nothing else. It comes on a new box, and when the company refuses the key the box has.
- **BREAKING: `/chat#edit=<page>` opens only the chat.** It showed a form with no tool asked for. No code on a TV uses it any more.
- **Nothing else needs the PIN:** asking, tapping suggestions, changing the cafe sign, adding photos.

## Capabilities

### New Capabilities
- `chat-settings`: how the chat's own setup is changed: the tool and its form, the PIN, where it is kept, and the key screen.

### Modified Capabilities
- `box-chat`: when the chat opens and when the key screen does; what the page says; who picks the model; what is kept out of the conversations; five tools of its own.
- `page-forms`: no address opens a page's form.
- `chat-suggestions`: where the number of questions is set.
- `agent-tools`: what `list_pages` says about changing a page from a phone.

## Assumed product decisions

The owner decided on the PIN, the file, the tool, no settings page and the key screen. These are mine, and each can still be changed.

- **Setup picks the PIN**, at random. Turned down: asking for one during setup, which would stop an update run without anyone there.
- **The PIN is six digits.** The owner may write another of 4 to 12 digits in the file.
- **After 5 wrong PINs the box takes none for a minute**, then for twice as long after each further wrong one, up to an hour. This is for the whole box, as a phone's number can be made up. So a guest who keeps sending wrong ones can keep the owner out of the settings, for as long as they go on. Starting the box again gives 5 new tries, and the owner can always use `ssh`.
- **The key screen starts a new box on Claude Opus 5.6, $2 a day and 50 questions.** They are changed in the chat afterwards.
- **A new key is asked for in the same form as the model**, as a field that may stay empty.
- **Changing the model or key starts every conversation again**, as today. The phone that did it is told so in its new one.
- **When the AI can't answer for another reason than its key, the settings can't be changed in the chat**: the daily limit is used up (until midnight), the account has no credit, or the company took the model away. Over `ssh` the owner can change the limit, or delete the chat's file to get the key screen.
- **The daily limit, the model and the key's last four letters stay visible** to everyone below the field, as today.

## Impact

- **Box:** `chat.js` (the setup, the forms the box saves), a new `chat-settings.js` (the form and the PIN), `chat-form.js`, `form.js` (a field for secrets), `chat-log.js`, `website.js`, `setup.sh`.
- **Phone app:** `set_up_screen.dart` becomes the key screen; the **Settings** link, the taking off and `#edit=` go; a part for secrets. Built again into `scheduler/chat-app/`.
- **Saved on the box:** a new `chat-pin`. `chat.json` stays as it is.
- **Words:** the README's chat part, `tvbox-schedule`, `espresso-station`, `AGENTS.md`.
- **Agents at `/mcp`:** no tool for the chat's settings, as before. `list_pages` no longer gives an address that opens a form.
- **Order:** `live-pages`, `sign-videos` and `suggestion-chips` are archived before this one, as it changes their rules. It can be built and merged before that.
