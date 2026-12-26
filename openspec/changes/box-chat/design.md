# Design: ask the box from a phone

## Context

See proposal.md for why. What matters here:

- `createMcp()` in `scheduler/mcp.js` holds the 23 tools. Its inner `call(tool, args, host)` checks the arguments, logs `Agent: ...`, runs the tool through the website's `handle()` and gives `{ content, isError }`. Only `answer()` is exported today.
- `startWebsite` checks every request that isn't `GET` or `HEAD` with `refusedOrigin` and `fromOwnAddress` before anything else. Bodies are capped at 10,000 characters.
- Pages the box hosts are on port 8090, another origin, and are refused as senders of changes. Cookies don't tell ports apart; `localStorage` does.
- The website runs inside the player's process. An error thrown there and not caught would stop the TV.
- The box uses only Node's built-in modules (Node 20 on it, 18 or later allowed), and is plain `http` on a private address. So browsers give its pages no `crypto.subtle` and no reading of the clipboard.
- `sync` copies the repo's folders into `~/video-scheduler`; a plain file there is left alone.

## Goals / Non-Goals

**Goals:** ask, see what was done, and confirm deletes from a phone, with the computer off; the same tools and refusals as any agent; money and deletes guarded by code.

**Non-Goals:** use from outside the home; adding photos in the chat (the visitor page does it); writing a page's files (needs an agent on a computer); voice; closing the box's other addresses, which stay open to the Wi‑Fi; moving to another company by itself; an AI running at home (an adapter could be added for one).

## Decisions

### The box runs the loop
`scheduler/chat.js` exports `createChat({ agents, adapters, log, now, tick, clockIsSet, file, spentFile, wait })` → `{ route({ method, path, headers, body }) }`. It reaches an AI only through an adapter. Tests replace `fetch` and `wait` (the timers), so time limits, second tries and status codes are tested too. For each question it sends the conversation and the tools, adds the answer as it came, runs the tools asked for, adds their results in one message, and repeats until the answer asks for none. *Alternatives:* Claude Managed Agents (the loop would run at Anthropic, which can't reach a box on a home network without opening it up); an AI on the Pi itself (too slow and too unreliable with 23 tools).

### A Port, and an adapter for each company
The chat's core knows no AI company. It talks to a **Port**: the box's own words for what an AI is sent and what comes back. An **adapter** puts that into one company's words and back.

| File | Part | Has |
|---|---|---|
| `chat.js` | core | The loop, the PIN, the limit, asking first, the time limit, the second try. Names no company. |
| `chat-port.js` | the Port | What is sent (`buildAsk`), checks on what an adapter gives back (`readBack`), and the one way out to a company (`reach`) |
| `chat-anthropic.js` | adapter | Anthropic's Messages, its models and prices |
| `chat-openai.js` | adapter | OpenAI's Responses, its models and prices |

`createChat` takes `adapters`, a list. `website.js` is the one place that names them.

**What the AI is sent**, the same for every company. `ask()` takes:

| Field | What |
|---|---|
| `instructions` | What the box is, the pages on it, how to answer on a phone, and what the page asks about by itself. Made once for each conversation. |
| `tools` | `[{ name, description, input }]`: the box's own, always in the same order |
| `turns` | The conversation. `{ said, results: [{ id, parts, error }] }` is the person's words, with the date and time, and what tools gave. `{ answered: raw }` is an earlier answer. |
| `model`, `effort`, `maxTokens` | From the adapter's own list |
| `key`, `signal` | The key, and the core's 120-second limit |

`parts` is what `call()` gave: words and pictures in their order, since `see_uploads` gives up to 8 pictures, each after its name.

**What comes back** is one of two:

- `{ calls: [{ id, name, args, bad }], words, end, raw, used }`
  - `bad` marks a call whose arguments can't be read as an object. It gets an error result and isn't run; the others in that answer are.
  - `end` is `done`, `tools`, `cut` or `declined`.
  - `used` is `{ in, kept, reused, out }`, with no token counted twice. One rule for answers and trouble: when `used` is missing, or any part isn't a number of 0 or more, what was set aside stands. Costing nothing is said with four zeros.
  - `raw` is the answer as the company sent it. The core keeps it and never looks inside; the same adapter gets it back unchanged. Claude's thinking and OpenAI's encrypted reasoning must come back as they were, or the next request is refused. So a conversation can't move to another company or model, and changing either starts again.
- `{ trouble, after, again, used }`
  - `trouble` is `unreachable`, `key`, `credit`, `slow`, `busy`, `conversation`, `request` or `other`. The core has the sentence for each.
  - `again` alone says whether a second try is right, and the core gives one. It waits `after` seconds, 2 when there is none, and doesn't try when it is over 20. `used` is four zeros when an error status came in place of an answer, or the company was never reached (no such name, no route, refused), so being told to wait, or having no internet, costs nothing.

**An adapter** is `{ id, name, keysPage, limitHint, dataPage, models, check({ key, model, signal }), ask({ ... }) }`, made with `createAnthropic({ fetch })` or `createOpenAI({ fetch })`. It makes one request each time it is called and keeps nothing. Second tries and money are the core's. `models` is `[{ id, name, about, effort, maxTokens, prices: { in, keep, reuse, out } }]`; one with no price isn't listed, and the log says so, since the limit couldn't be kept. An adapter's address is fixed in its own file, and every request goes through one function in `chat-port.js`, with `redirect: 'manual'`: Node's `fetch` would otherwise follow one with the key. A redirect is `other`, costs nothing, and isn't tried again. That function never passes on an error's own words: Node puts a key with a line break in it into them, and they would end up in the log.

One adapter serves all of a company's models: what differs between them is in `models`.

**Where the two differ**, each dealt with inside its adapter:

| | Anthropic (`/v1/messages`) | OpenAI (`/v1/responses`) |
|---|---|---|
| Instructions | `system` | `instructions` |
| Tool | `input_schema` | `parameters`, `strict: false`, since the box's tools have arguments that may be left out |
| Tool asked for | `tool_use`, arguments as an object | `function_call`, arguments as text that may not be JSON: then `bad` |
| Result | `tool_result`, first in the next message, `is_error` | `function_call_output` with `call_id`; no mark for errors, so its text starts with `Error:` |
| Picture in a result | `image` | `input_image` as a data address |
| Nothing kept there | nothing to ask for | `store: false`; the encrypted reasoning is asked for (`include`), comes in the answer and goes back |
| Reusing the start of a conversation | `cache_control` | by itself |
| Tokens | reused and kept ones are apart from `input_tokens` | they are inside it, so they are taken off |
| Cut short | `max_tokens` | `incomplete`, `max_output_tokens` |
| Declined | `refusal` | a `refusal` part, or `content_filter` |
| No credit | 402, or a 400 or 429 that says so | 429 with a code such as `credit_balance_exhausted` or `..._spend_limit_exceeded` |
| Slow down | 429 | 429 with `rate_limit_exceeded` or `slow_down` |
| Too busy | 529 | 503 |
| Checking a key | `GET /v1/models/<model>` | the same |

Tools go to OpenAI by Responses and not by its older Chat Completions: that takes no pictures in a tool's result, and OpenAI's newer models don't take tools with it.

*Alternatives:* OpenRouter, one account for many companies (turned down by the owner on December 26, 2026: one more company to pay and to see what is sent, for little gained); a ready-made package that covers many companies (the box has none, and prices, limits and pictures would still be ours); adapters that only translate, with the core doing the requests (less to write twice, but then the core knows about addresses and headers).

**Adding another** is one file with an adapter, its name in `website.js` and `setup.sh`, and the trial. Tests that start with `every provider` run over each adapter `website.js` names. A new one needs a stand-in there too, which answers as that company does and refuses what it would: a result with no call, a call with no result, thinking that was changed.

### Changing the setup
A key may be left out only when the provider stays the same: the saved key is then checked with the model picked. With another provider it is refused and nothing is sent, so one company's key never goes to another. The answer says to delete the old key where it was made.

Each request keeps the provider, model, key and conversation it began with. After every wait it checks that they are still the ones in use. If not (a change, **Start again**, the chat taken off), its cost is counted and it stops: nothing more is sent or run, and nothing is put in the new conversation.

### Plain HTTP requests, not a package
Anthropic and OpenAI each recommend their own package. The box has no packages at all, and setup copies files rather than installing any. Few kinds of request are needed, so the adapters use Node's `fetch`, and the core gives each request 120 seconds. What the packages would have done is done in the core: one second try when the adapter says so. There is one after a connection that never opened, which can't have been charged for, and none after a timeout or a dropped connection, which may have been. Each request has a connection of its own (`connection: close`): the trial had one kept from before closed just as it was used again, which cut an answer off. If the chat grows to need streaming or more, that is the time to change.

The version header, field names and stop reasons are taken from each provider's documentation when this is built, and checked with one real request each, not from memory.

### What goes in it
- The model picked, with its `effort`, `maxTokens` and prices, such as `{ in: 4, keep: 5, reuse: 0.2, out: 20 }`. No `temperature` is sent.
- `tools`: `LISTED` from `mcp.js`.
- `instructions`: the text `initialize` gives an agent, without its sentence on asking before a delete, then a few lines for the chat: answer in one to three short sentences for a phone; the page itself asks the person before a delete, a changed filter or a new website, and that counts as asking them, so call the tool at once; it can't send files, and says to use the visitor page for photos. It is made once for each conversation and kept, even if the box's pages change.
- The time, day and time zone go at the start of each question, not in `instructions`, so the kept part stays the same.
- What each needs for keeping the start of a conversation ready, so the tools and earlier messages cost far less when sent again within a few minutes.
- Not Anthropic's `fallbacks`, which would answer a refused request with another model at another price. Requests about a TV are very unlikely to be refused, and one that is is said so.

### A conversation that stays good
Providers refuse a history that was changed, and one where a tool asked for has no result in the very next message. So answers go back exactly as they came, thinking included, and:

- A question and what follows are added only as far as they are complete. An answer that is empty, refused or cut short is never kept: a half-written call in it would spoil the rest.
- An answer with a `bad` call is kept. When it is sent back, the adapter puts an empty object in place of that call's unreadable arguments and touches nothing else. Task 5.2 tries this with real requests; if a company refuses it, that conversation ends, and no tool is run again.
- An answer that is `done` with no words is dropped too, and the page says `The AI didn't say anything back. Look at the TV, or ask again.` Anthropic's documentation says asking again by itself doesn't help.
- When a question ends early (refused, cut short, 15 answers, no internet), every tool asked for in the last answer kept gets its result, or `This wasn't done.`, at the front of the next question's message. A refused answer goes, with a question that has nothing after it. What came before isn't touched.
- After a 400 or 413 the conversation only takes **Start again**. So does one with 40 questions, or whose last request had over 60,000 tokens in. No request that could have over 90,000 is sent, since some models cost more above 100,000.
- A new provider, model or key clears every conversation, since thinking is tied to all three.

Claude Opus 5.6 needs Anthropic to keep requests for 30 days. The setup page links to Anthropic's own words on this instead of repeating them.

### Tools run in the same process
`createMcp` also gives `tools` (`LISTED`), `introduce()` (the text for `initialize`), `wrong(name, args)` and `call(name, args, host)`, which refuse an unknown name and arguments that aren't an object as `answer()` does. The adapter turns pictures and errors into the company's own. `host` is the phone's own `Host`. *Alternative:* posting to `/mcp` over the network: the same, with more to go wrong.

Tools run only when `end` is `tools`. Results are sent only for calls in an answer that was kept: every result has its call, and every call its result.

### Asking first
A table in `chat.js` has, for each thing asked about, a check of the box and the words: `remove_filter`, `remove_uploads`, `remove_page`; `save_filter` when the box has a filter by that name (or by `replaces`); and `save_filter` with an address that isn't the box's and isn't in that filter already. The check uses the tools that only look. When what is named isn't there, the AI is told so, and the tool isn't run: a tool that deletes is never run without a **Yes**. A tool marked destructive with no row is refused, so a new one can't slip by. A filter that is both changed and given a new website is asked about once, with both sentences.

The tools in an answer are done in order. At one that must be asked about, the box keeps `{ results so far, the calls left }`, sets `asking: { id, words, pictures }`, and stops. Each ask has its own random `id`. **Yes** or **No** goes on from there, to the next ask or to the end, and then all the results go to the AI in one message.

- Waiting doesn't count as busy. A **Yes** while another phone's request runs is refused and can be tapped again.
- The `id` is used up before anything else happens, so a second **Yes** finds nothing.
- Another question, or 10 minutes, counts as **No** for that and every call left. Time running out sends nothing: the results wait for the next question.
- With nothing left of the day's limit, **Yes** still does what it says, and the page says so without the AI.
- A pass that ends takes its conversation and its ask with it. A tool already running finishes; nothing after it starts.

### The pass
A right PIN gets a random 32-byte pass, which the page keeps in `localStorage` and sends in the header `X-Chat-Pass`. *Alternative:* a cookie, which the browser would also send to the pages on port 8090. The header also can't be sent by another site without its asking first, which the box never allows. A pass is good until the PIN changes or the chat is taken off, for the 20 phones used last. `http://10.0.0.25` and `http://tvbox.local` count as two phones.

`GET`s aren't covered by `refusedOrigin`, so the conversation needs the pass too. Passes and PINs are compared in constant time (`crypto.timingSafeEqual`). Each PIN is counted as wrong before it is looked at, so many sent at once don't get past the 5.

The first person to open `/chat` can set it up. They'd be putting in their own key, and there is nothing to guard before that. A forgotten PIN is fixed over `ssh` by removing the file; the README says how.

### Where it is kept
`~/video-scheduler/chat.json`, mode 0600, written to a new file and renamed: the provider and model, the key, the PIN as a salted `scrypt` hash, the limit, and the passes as SHA-256 hashes. `chat-spent.json` has a sum for each of the last 7 dates. A file that is there and can't be read counts as the limit reached. Conversations are only in memory. `config.js` never holds the key.

### Keeping to the limit
Before each request the box works out the most it could cost: the tokens in the last answer's `usage` plus one for every 2 characters added since (5,000 for a picture); or, for a first question or after an answer with no counts, all of it, instructions and tools included; all at the `keep` price, and `maxTokens` at the `out` price. It writes that to the day's sum first, and puts the true cost in its place when the answer comes. If it can't be written, nothing is sent. A first question on Opus 5.6 sets aside about 15 cents, which is why the lowest limit is $0.50.

Nothing is sent until the clock is set (`clockIsSet`, as the player uses), since a Pi that lost power starts with an old date.

### Sending the key over the home Wi‑Fi
The key crosses the Wi‑Fi once, inside Wi‑Fi's own encryption but not the web's. *Alternatives:* `https` on the box (a warning on every phone, or a public name and certificate); encrypting in the page with code of our own (guards against listening but not against someone changing the page, and looks safer than it is). Instead the harm is kept small: the setup page has the person make a key for the box alone, with a monthly limit of its own, which can be deleted at any time in the Console.

### Checking a key
The adapter's `check` asks the company about its models with the key, which uses no tokens. 200 saves it; 401 and 403 refuse it; anything else says why and saves nothing. This also finds a key that can't use the model. It doesn't show whether there is credit: the first question does, and says so.

### The addresses
| Address | Takes | Gives |
|---|---|---|
| `GET /chat` | | the page |
| `GET /api/chat` | a pass, if there is one | how things stand: `{ ready, allowed, providers }` |
| `GET /api/chat/talk` | pass | `{ id, messages, doing, asking, full, today, limit, key, provider, model }` |
| `GET /api/chat/picture/<id>` | pass | a picture in this conversation |
| `POST /api/chat/setup` | `{ provider, model, key, pin, limit }`, and once set up a pass and `{ was }`, the PIN now | a pass |
| `POST /api/chat/pin` | `{ pin }` | a pass |
| `POST /api/chat/ask` | pass, `{ text }` | 202 at once |
| `POST /api/chat/answer` | pass, `{ id, yes }` | 202 at once |
| `POST /api/chat/again` | pass | clears the conversation |
| `POST /api/chat/off` | pass, `{ pin }` | the chat taken off |

The page asks `GET /api/chat/talk` every second while the box works, and when the phone wakes. So a locked phone loses nothing, and no request is held open. They are handled in `chat.js`, after the two address checks, and aren't tools: an agent at `/mcp` can't spend the owner's money or answer **Yes**. A failure in the loop is caught there, logged, and said in the conversation; nothing is thrown into the player.

### The page
`scheduler/chat-page.js`, in the visitor page's style. Everything from the AI, the box or the person is put in as text, never as HTML. Its content security policy has a fresh nonce for its script and style, `connect-src 'self'`, `img-src 'self' blob:` and `frame-ancestors 'none'`, beside `X-Frame-Options: DENY`. The conversation gives a picture's `id`; the page fetches it once with the pass and shows it as a blob, turned by `turned`, which `see_tv` now gives `call()` as a number too. It has the tags that let a phone add it to the Home Screen.

Setup is three steps on one page: **1** pick the company, Anthropic or OpenAI, then the model, with about what a request costs; **2** open that company's page for keys, make one for the box alone with a monthly limit (at Anthropic, in a workspace called tvBox; at OpenAI, on the key itself), and paste it; **3** choose the PIN and the daily limit.

### What the AI reads can't do more than the person could
Words on a web page, in a file's name or in the log could try to steer the AI. Deletes and changed filters wait for a tap, and so does a new website, whose address could otherwise carry something off the box. The day's cost is capped. What is left is a wrong change that can be put back, and a value on a hosted page (`change_page_data`) that the page might treat as an address: the shipped sign doesn't.

## How each scenario is tested

`scheduler/tests/chat.test.js`, in three parts: the core with a made-up adapter; each adapter with a stand-in `fetch` that answers as that company does; and the `every provider` scenarios with the two together. The core's use `withBox()` from `hosted_page.js`: a real website on a temporary folder, `fetch` replaced by a list of ready-made answers that also keeps what was sent, and `now` and `tick` moved by hand. File modes are read with `fs.statSync`. The page's text is read from `GET /chat`, and its script runs with a fake page, as the visitor page's does. The sign's link is in `espresso.test.js`, the visitor page's in `website.test.js`, the tools' in `mcp.test.js`. No test reaches a provider. One reads `chat.js` for company names and finds none.

**In the rehearsal** (`inside.sh`; `setup.sh` and `website.js` change): the five new files are in `/opt/tvbox`; `/chat` opens; `/api/chat` says it isn't set up; a key with no internet is refused in words, and the TV goes on.

**Only with a real key:** one real request for each adapter, and the trial of the models (below).

## The trial of the models

On the practice box, with the owner's keys and after they agree to the cost: 12 requests in plain words (play, stop, a new schedule, a grind size, what's on and why, a refusal, a delete) on each of five models: Claude Opus 5.6, Sonnet 5.6 and Haiku 5.5; GPT-6.1 Terra and GPT-6 Luna. GPT-6.3 Astra, at twice the price of Opus 5.6, only if the owner wants it. It reports what each got right, how long it took and what it cost. The candidates are in the list on the practice box only; what fails is taken out before the change ships. A model stays only if it got all 12 right, and never said it did something it hadn't. The owner picks which is chosen to begin with. An adapter that hasn't been tried with a real key isn't offered on the page until it has.

A rough guess before measuring: 5 to 15 cents a request on Opus 5.6, half that on Sonnet 5.6, 1 to 4 cents on GPT-6.1 Terra, under a cent on Haiku 5.5.

### Results so far, December 26, 2026

Anthropic's three, on the practice box, with the real key, tools and videos. Each request was a new conversation.

| Model | Right the first time | Usual time | Cost of the 12 |
|---|---|---|---|
| Claude Haiku 5.5 | 11 of 12 | 1 to 5 seconds | $0.02 |
| Claude Sonnet 5.6 | 11 of 12 | 1 to 9 seconds | $0.41 |
| Claude Opus 5.6 | 10 of 12, and one cut off | 1 to 11 seconds | about $0.90, and up to $0.15 for the one lost |

None said it had done something it hadn't, and none deleted anything without a Yes. All three failed the same request, "Play the Christmas village for 10 minutes", because of the box:

- They sent `until` as the text `"10"`, which the box refused, and most sent it again unchanged when told. The box now takes a whole number sent as text.
- `what_can_play` left out the tags of GitHub's videos, so Haiku and Opus tried the whole Christmas filter. It now gives them.

Also changed: after "Set the decaf grind to 7.5", Sonnet and Opus kept looking at a TV that hadn't caught up, and Opus said it could take an hour. The tool now says when the change shows. And when the AI can't be reached after a change was made, the chat now says that it may be done.

Repeated on the changed box: Haiku got all 12 right, for $0.02. Sonnet and Opus got the play, the stop and the grind right. Opus's "What will be on tomorrow at 6?" was cut off twice, once by the network and once by the limit agreed for the trial, after it had looked at the right things. **Still to do, later:** that one, and OpenAI's two models, which the page doesn't offer until then (`TRIED` in `website.js`). The whole trial cost at most $2.28, counting each cut-off answer at the most it could have cost.

Some answers were cut off while the network was fine. Node had kept a connection open, and the other end closed it just as it was used again. Each request now has its own. The Mac's own network also dropped for about a minute at a time, so a request that was never sent is now tried once more.

Haiku also took the turned picture in `see_tv` for a fault, and offered to put it right. `see_tv` now says that it isn't one.

**A call whose arguments can't be read:** Anthropic takes it back as an empty object with an error for its result, and the model calls again properly (Haiku and Sonnet, one real request each). There was no thinking in those answers, so that part is untried. OpenAI's is for later, with its trial.

## Risks / Trade-offs

- [The PIN and the pass cross the Wi‑Fi unencrypted] → they guard a capped sum, not the box, which is open to the Wi‑Fi anyway.
- [Anyone on the Wi‑Fi can change a page the box hosts, and point its **Ask the box** link at a copy that asks for the PIN or key] → the README says to set the chat up by typing the box's address, and to open it from the Home Screen. The Console's monthly limit stands behind it.
- [On an iPhone, a page on the Home Screen asks for the PIN once more, as it keeps its own storage] → the page says so.
- [The sign's link goes to port 80, so it doesn't work on the practice box] → tried there by hand.
- [Prices change] → they're in the adapters. The company's own bill is the true one. The page says "about".
- [OpenAI's thinking counts toward `maxTokens`, and OpenAI suggests far more room than 4,000] → the trial shows whether answers are cut short; more room means more set aside for each request.
- [Either company's page may be awkward on a phone] → tried first, before anything is built (task 1.1).
- [Someone else sets the chat up first] → they pay for it; the owner removes the file.
- [A provider changes something and the chat stops] → it says so, and the owner can change to the other. The TV and the other ways to use the box don't depend on it.

## Getting it onto the box

Setup again on each box (`cd ~/tvBox && git pull && sudo bash scheduler/setup.sh`), then `http://<the box>/chat` on the phone. Each box has its own provider, key, PIN and limit. The cafe's phone app is a copy already on the box: its new link is put there with the owner's yes, keeping their coffees and pictures. Going back is taking the chat off on the page, or setup from the commit before.

## Design review

An independent reviewer read this against the code on December 25, 2026. All 5 blocking findings and the 12 warnings were settled here; none was left open.

| Finding | Settled by |
|---|---|
| BLOCKING: a hosted page could frame the chat and steal a tap | No framing, with a scenario |
| BLOCKING: what happens while a delete waits was undefined | **Asking first**, with scenarios for two deletes, two taps, a lost pass, the limit and another phone |
| BLOCKING: a refused or empty answer could break a conversation for good | **A conversation that stays good**, with two scenarios |
| BLOCKING: the limit could be passed by much more than cents | The most a request could cost is set aside first; no second try after a timeout; no `fallbacks` |
| BLOCKING: the 2-minute wait contradicted the second try, and couldn't be tested | No second try after a timeout; tests replace `fetch` and the timers |
| WARNING: people asked about things that aren't there; a removed page can be put back | The box looks first, and its words say so |
| WARNING: a new website could carry text off the box | Asked about first |
| WARNING: replacing a filter loses the old one | Asked about first |
| WARNING: no way for the picture to reach the page | Its own address, with the pass |
| WARNING: PINs sent at once got past the count | One at a time, counted first |
| WARNING: the log holds words from tools' arguments | The requirement now covers the question and the AI's words only |
| WARNING: an old clock resets the sum | Waits for the clock; sums kept by date |
| WARNING: a changed cafe page can lead to a false chat | The README's advice, and the risk listed |
| WARNING: a new key breaks old conversations | They are cleared |
| WARNING: errors with no words | Words for the rest |
| WARNING: a scenario about the tools was false | Reworded, and its test reads `chat.js` |
| WARNING: the AI was told both to ask and not to ask | That sentence is left out for the chat |

The provider layer was added the same day at the owner's request, and reviewed again by an independent reader. All 10 findings were settled. On December 26 the owner turned OpenRouter down and asked for a Port with an adapter for Anthropic, then OpenAI; what the findings settled was carried over, but for the three marked, which went with OpenRouter. A third reading, of the Port, gave the 8 findings in the last table.

| Finding | Settled by |
|---|---|
| BLOCKING: changing one setting needed the key again, or could send it to the wrong company | **Changing the setup**, with two scenarios |
| BLOCKING: a change of provider while a request runs was undefined | Each request checks after every wait that it is still current, with a scenario |
| BLOCKING: unreadable or cut calls could run a tool, or end the conversation | `bad`; cut answers dropped; two scenarios |
| BLOCKING: a result held one picture, and `see_uploads` gives 8 | `parts`, in order; the shared scenario uses two photos |
| WARNING: being told to wait counted as money spent | `used` for trouble, with a scenario |
| WARNING: a first question was set aside too low | The core counts instructions and tools, with a scenario |
| WARNING: OpenRouter's cost may leave some out | Went with OpenRouter |
| WARNING: the company's own steps had no place | In its adapter (its sign-in went with OpenRouter) |
| WARNING: a sign-in could waste its code | Went with OpenRouter |
| WARNING: the list and the trial waited on each other | `adapters` is given to `createChat` |

| Finding on the Port | Settled by |
|---|---|
| BLOCKING: a key pasted with a line break ended up in the log | Such a key is refused before it is used; errors' own words never leave the one function; a scenario |
| BLOCKING: a missing `used` meant two things, and no internet used up the day | One rule, with zeros said; a scenario |
| BLOCKING: two rules for cut answers, one of which broke the conversation | One rule: results only for a kept answer's calls |
| WARNING: a redirect gave the wrong words, and its test proved nothing | `redirect: 'manual'`, which the test looks for |
| WARNING: an answer with no words left the person with silence | A sentence, with a scenario |
| WARNING: what to do with a `bad` call was open | Settled above; task 1.3 is now 5.2 |
| WARNING: the second try was decided in two places | The adapter says whether, the core how |
| WARNING: OpenAI's reasoning may have to be asked for | Asked for; the stand-ins are strict |

An independent reader then went through the code, on December 26, and ran it.

| Finding in the code | Settled by |
|---|---|
| BLOCKING: a double tap on **Yes** also answered the next delete | A new question takes no tap for 1.2 seconds; a scenario |
| WARNING: a tool that never ends kept the chat busy for every phone | 90 seconds for each tool; a scenario |
| WARNING: the page could show the old conversation for the new one | Each conversation has an `id` |
| WARNING: **Ask** could be tapped when it does nothing | One place decides which buttons are on |
| WARNING: a certificate that can't be trusted counted as money spent | It is free, as nothing was sent |
| WARNING: some guards had no test | Tests for each |
