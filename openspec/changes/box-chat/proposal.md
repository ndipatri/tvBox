# Ask the box from a phone

## Why

The box is run by an AI assistant, but only from a computer with one installed and switched on. The owner wants to type "Play the Christmas village for an hour" on a phone and have the box do it, with no computer, and to set it up from the phone too.

## What Changes

- A new page on the box, `/chat`: the owner types what they want in plain words, and the box does it with the tools it already has, says what it did, and can show the picture of the TV.
- The box itself talks to an AI over the internet, from the company the owner picks: Anthropic (Claude) or OpenAI (GPT). The box has one set of words for what an AI is sent (a Port), and an adapter for each company, so another can be added without changing the rest. The computer isn't involved. The TV keeps playing when the internet is down; only the chat stops.
- Set up on the phone. The page opens the company's own page for keys, where the owner signs in and makes one; they paste it, and choose a PIN and the most to spend in a day.
- Only a phone where the PIN was typed can chat, since each request costs the owner money. Everything else about the box stays as open as it is now.
- Nothing is deleted, no filter is replaced, and no new website is put on the TV until the person taps **Yes** on the page. The box makes sure of that; it isn't left to the AI.
- The cafe sign's phone app gets a link to the chat.

## Signing in instead of copying a key

The owner asked whether the phone could sign in and hand the key over by itself. Looked into on December 25, 2026, in Anthropic's and OpenRouter's documentation:

| Way | Why not, or why |
|---|---|
| Sign in with a claude.ai account (Pro, Max...) | Anthropic doesn't let other apps offer it. |
| "Linked billing" (sign in, approve, no key; in beta) | It sends the phone back only to an `https` address or the same device, and the box's is plain `http` on the home network. It also needs an identity service of our own running on the internet. |
| The `ant` command's sign-in, with its code pasted | Made for a person's own computer, and it runs out and has to be done again. |
| **A key made on the phone and pasted once** | What Anthropic says to use for a device like this. |
| OpenRouter's sign-in, with a one-time code | It works for a device like this, but adds a company to pay and to see everything sent. The owner turned it down on December 26, 2026. |

If a company offers a sign-in that suits a device like this, its adapter can take it in place of the pasting.

## Capabilities

### New Capabilities

- `box-chat`: asking the box for things in plain words from a phone: setup, who may use it, what it costs, and what it asks first.

### Modified Capabilities

- `visitor-page`: no longer the only page. It gets no link to the chat: visitors don't need it.
- `agent-tools`: the chat's own steps need no tool. A whole number sent as text is taken, and `what_can_play` names the tags of GitHub's videos: the trial of the models showed the need for both.
- `espresso-sign`: the phone app links to the chat.

## Impact

New `scheduler/chat.js`, `chat-page.js`, `chat-port.js`, `chat-anthropic.js` and `chat-openai.js`; `mcp.js` lets the box call its own tools; `website.js`, `config.js`, `setup.sh`, the sign's phone app, the README and the guides change. New: the box sends what is typed, what its tools answer, and pictures of the TV or of uploads the AI looks at, to the provider picked, and the owner pays it for use. No packages are added.

## Assumed product decisions

To confirm with the owner:

- **A PIN for the chat only.** Rejected: open to the Wi‑Fi like the rest, since guests could spend the owner's money.
- **$2 a day to start with**, from $0.50 to $50, changed on the page. Rejected: no limit on the box, and trusting only the provider's own.
- **Anthropic first, OpenAI straight after, in the same change** (the owner's choice). OpenAI isn't offered on the page until its models have been tried with a real key: on December 26, 2026 the owner chose to ship Claude first. The second is written without touching the core: if it can't be, the Port is wrong and is put right then.
- **Only models that passed the trial are on the list.** Running a box with 23 tools is more than some cheap models manage. The trial has three Claude models and two GPT. The page starts on Claude Haiku 5.5, which got all 12 right at about a 50th of the price of Opus.
- **One company at a time.** Changing it replaces the key. Rejected: moving to another by itself when one is down, since what is sent would go to a company nobody picked.
- **Its own page, linked from the cafe's phone app.** Rejected: a chat inside that app, since the pages the box hosts are kept from changing the box.
- **A tap for changing a filter that's already there**, as well as for deletes: the old one isn't kept anywhere. A new filter, playing something, and a grind setting need none.
- **Home Wi‑Fi only**, as for the rest of the box.
- **A conversation isn't kept** when the box restarts, or after an hour without a message.
