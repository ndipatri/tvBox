# Design: the box's MCP server

## Context

See proposal.md for why. What matters here:

- `createWebsite().handle({ method, path, headers, body })` in `scheduler/website.js` already answers every command the advanced page sends, checks it, and gives the reason for a refusal as `{ error }`. Its tests call it directly.
- `startWebsite` checks who may change the box (`refusedOrigin`, then `fromOwnAddress`) before anything reaches `handle()`, for every method but `GET` and `HEAD`. It reads a body of up to 10,000 characters, or 200,000 for `/api/filters`.
- A photo or video upload is streamed and never goes through `handle()`. A page's files are saved on the pages server, port 8090.
- `pages.list()` gives addresses by name (`tvbox.local`), which some computers, the owner's Mac among them, can't look up.
- `setup.sh` copies a fixed list of files to `/opt/tvbox`. A file `website.js` loads that isn't on the list stops the player from starting.

Tried on December 23, 2026, with a 16-line server using only `http`: Claude Code 2.1.318 connected to it at `http://<address on the network>:8099/mcp`. It sent, in order: `server/discover` (version 2026-07-28), and on a 404, `initialize` (2025-11-25), `notifications/initialized`, `GET /mcp` (405 was fine) and `tools/list`. It sent no `Origin`, and answers in plain JSON were enough.

## Goals / Non-Goals

**Goals:** an agent with only the box's address can do what the advanced page does; one set of rules and refusals for both; the box's player is no more likely to stop.

**Non-Goals:** removing the advanced page (the next change); a sign-in; reaching the box from outside the home; streams, progress, prompts, resources or sessions; the 2026-07-28 protocol's own way in, while agents fall back to `initialize`; tools for changing a sign's coffees (the box knows nothing of what a page is for).

## Decisions

### Tools call the website's own commands
New `scheduler/mcp.js` exports `createMcp({ handle, log, hostname, pagesPort })` (`hostname` is `os.hostname()` when not given, as in `pages.js`) → `{ answer({ method, headers, body, tooLong }) }`, giving `{ status, body, headers }`. Each tool is a row in one table: name, description, arguments, marks, the addresses it uses, and a function that calls `ask(method, path, body)`, which runs `handle()` in the same process and turns `{ error }` into a tool result with `isError: true`. So a rule such as "no filter by that name" lives in one place, and the advanced page can go later without touching the tools. *Alternatives:* a separate program on another port (another service to install and keep running, and it could be up while the box is down); the official MCP package (the box uses no npm packages, and what's needed is about 60 lines); calling the inner functions directly (they aren't exported, and it would skip `handle()`'s own checks of a request).

The addresses in each row are what the test "every change the advanced page makes has a tool" compares with the advanced page's code: its `post(...)` calls, its `fetch(...)` calls with `method: 'POST'`, and its `x.open('POST', ...)`, which sends uploads. It must find at least 14, so a pattern that stops matching can't pass. It can't see inside a request, so the scenarios for TV settings and filters cover each part. That test goes when the page does.

### The protocol, as little as works
`initialize`, `ping`, `tools/list` and `tools/call`. A message with no `id`, or an answer (no `method`), gets 202 and runs nothing. `serverInfo` is the box's name and version `1`. After `initialize`, an `MCP-Protocol-Version` header that isn't known gets 400; a missing one is fine. `2025-03-26` isn't offered, since it requires taking lists of messages. A body over the limit is refused in JSON-RPC form too. Any other method is -32601: with status 404 for `server/discover`, checked before the version header, so newer agents fall back as seen in the trial, and 200 for the rest. No session id is given and one sent is ignored, so a restart of the box never breaks a connected agent. `GET` and `DELETE` on `/mcp` answer 405.

`instructions` say in a few sentences what the box is, to look first and check after with `see_tv`, to ask before deleting, and that others may be using it. They stay well under the 2,000 characters some agents cut at. Claude Code allows 4,096.

### Where it sits in the website
In `startWebsite`, after the two address checks, `/mcp` goes to the MCP server in place of `handle()`. So the rule that stops another website from changing the box covers it, and meets the specification's demand that `Origin` be checked. The body limit for `/mcp` is 200,000 characters, as for filters. An unexpected failure inside a tool is logged like the website's others and answered as a tool result marked an error, `Something went wrong on the box.`, which the agent sees; it is never thrown.

### Arguments are checked before the box is asked
A small check in `mcp.js` reads each tool's own argument list: every required one is there, and each is of the kind said. Its messages are `<tool> needs <argument>.` and `<tool>: <argument> must be <kind>.` An argument the tool doesn't have is refused too (`<tool> has no <argument>.`). The same check goes down into a filter: its entries, times and websites. `tidyFilter()` drops what it doesn't know, so today an entry with `days` for `weekdays` is saved as every day of the year, and `weekdays: null` throws. The allowed parts are those `tidyFilter()` keeps, with `github`, `edited`, and the old single `website`. Everything else about values stays with `handle()`.

### One filter at a time
`handle()` only replaces the whole list. `save_filter` reads `GET /api/filters`, checks `version` against it, puts the filter in, and posts the whole list with that version. An agent that changes one filter can't drop another by leaving it out. The two steps run without waiting on anything else in between, but the version is still sent, so `handle()`'s own check stands.

- An existing name (any case) is replaced where it is. A new one goes to the top, or above `above`. `above` with an existing name is refused, pointing to `move_filter`. `above`, `replaces` or a name to move that isn't on the box is refused.
- `replaces` takes the old filter's place under the new name. A shared filter can't be renamed; `handle()` refuses that.
- `move_filter` is a tool of its own, so that moving a filter doesn't mean sending all of it again.
- `use_github` sends GitHub's own filter from `GET /api/filters`, which `handle()` saves as a marker. Asking a model to copy it exactly would be fragile.
- When the existing filter has `github`, the new one gets it too.
- The website's 409 message talks about reloading a page. For an agent it becomes `The filters have changed since then. Call get_filters again, and make the change to what it gives now.`
- `remove_filter` refuses a filter with `github`.
- `get_filters` adds every tag in use, from `GET /api/items`: `/api/choices` leaves out the tags GitHub's filters name.

### The TV settings
| Setting | What it takes | Sent to |
|---|---|---|
| `orientation` | `"portrait"` or `"landscape"` | `/api/screen` |
| `upside_down` | `{ on, orientation? }`; the way the TV faces now when not given | `/api/flip` |
| `tilt_switch` | `{ on?, wrong_way_round? }`; `on` as it is when not given, `closed` is landscape when the wrong way round | `/api/tilt` |
| `follow_device` | `{ on?, threshold? }` | `/api/power` |
| `show_address` | `{ on?, when_dark? }` | `/api/address-code` |
| `time_and_weather` | `{ on?, place? }`; an empty place clears it | `/api/overlay` |

`get_tv_settings` gives the same names and parts, with `follow_device.reading` and `above_threshold`, `show_address.url`, and `upside_down` for both ways.

### Words for an agent
Four of the box's messages name buttons: `...until you choose Back to schedule.`, `...watch Recent activity below.`, `...when picked under Play.` and `Tap Portrait or Landscape...`. The tools say these in their own words, and pass every other message on. The website's own stay, since the page is still there. The next change can drop them.

### Several uploads, all or none
`remove_uploads` takes off a leading `photos/`, drops repeats, checks every name against `GET /api/items`, then calls `/api/uploads/remove` for each. If the box fails partway the result says which went.

### Addresses the agent can use
Addresses to open or send to are built from the `Host` the agent itself used, with the pages port for pages. Whatever name reached `/mcp` reaches the rest.

A page's address **for a filter** is the one `pages.list()` gives, on `<box>.local`. The player swaps in the box's address when it opens it, and sees by that name that the page is its own. One saved by number would break when the router gives the box another, and with a name such as `tvbox.lan` the TV wouldn't follow the page's changes. `list_pages` and `make_page` give both, as `address` and `address_for_a_filter`, and `save_filter`'s description says which to use.

### The picture
`see_tv` sends the JPEG as `image` content in base64, with the turn in words, as `GET /api/tv` gives it. The player makes one picture for each call, as **See the TV** does. A phone-sized JPEG is far under Claude Code's 16 MB limit for an answer.

### The easy page's button
It posts to `/api/schedule`, which exists. Its message comes from the page, since the box's own (`Override cancelled. Following the schedule.`) isn't plain. It shows in a status line of its own by the button (`role="status"`), since `#message` is inside the card above. The button is styled as the lesser one, and is off while pictures are being sent. The function goes in the page's second script, with `sendVisit`, so the test can run it with a fake box. The **Advanced** link stays for now.

### How each scenario is tested
- `agent-tools`: a new `mcp.test.js` posts real messages to a real website from `withBox` in `hosted_page.js`. That helper gains optional `snapshot`, `now` (a test can move it, for versions and pages removed yesterday), `log`, `readTail`, `startSync`, `geocode`, `powerReading`, `writeText` and starting files, all with today's behaviour as the default. Requests with another `Host` use `http.request`, since `fetch` won't set it. The tests' pages server takes any free port, so page addresses are checked against `config.box.pagesPort` as the MCP server was given it.
- `visitor-page`: `website.test.js`, running the page's second script as the `sendVisit` tests do.
- `agent-guide`: `agents.test.js`. Tool names in the `Connect` part are its words in backticks that are lowercase letters and `_` only. The guide has about 110 words to spare under its limit of 1,500, so `Connect` stays short and leaves the tools to describe themselves.

**Rehearsal:** the change touches `setup.sh` and `website.js`. The existing checks that setup installs every file and that the website answers cover a missing file. `inside.sh` gains: `mcp.js` is installed; `initialize` and `tools/list` answer on the real OS; `play` then `back_to_schedule` change the status line; and another site's `Origin` is refused at `/mcp`.

## Risks / Trade-offs

- **[Anyone on the Wi‑Fi can use the tools]** → As with the website and the API today. The owner chose no keys. The README says so.
- **[An agent deletes something without asking]** → The marks and descriptions tell it to ask, and many agents ask before a destructive tool. A page can be brought back. An upload can't, as now.
- **[Agents stop falling back to `initialize`]** → The box would need the newer way in. It is another entry in the same file, and the `curl` guide still works meanwhile.
- **[A bug in `mcp.js` stops the player]** → It runs in the player's process. Everything it does is inside one guarded call, and setup's rehearsal starts the real player with it.
- **[Most of a guide's readers can't use it]** → Phone apps can't reach a box at home. The easy page and a sign's own phone app are for phones.
- **[Two people's agents at once]** → Filters are guarded by their version. For anything else the last one wins, as on the website.

## Getting it onto the box

1. On the cafe's box first: with the owner's OK, give the Mochi Cafe filter a schedule of all day, every day, at the top of its list, and end the pick that shows it now. **Back to the schedule** then leads to it. Check that the TV still shows it. This can be done before the new software.
2. Setup is run again on each box, since files under `scheduler/` change: `cd ~/tvBox && git pull && sudo bash scheduler/setup.sh`. The owner types the password.
3. Check the status line on the website, and that `~/video-scheduler/scheduler.log` starts as before with no error.
4. On the owner's computer: `claude mcp add --scope user --transport http tvbox http://<the box's address>/mcp`, and again with another name for the second box. Ask "what's on the TV?" and compare the picture with the TV.

To go back: `git checkout` the commit before, and run setup again. Nothing is stored in a new form.

Only the real boxes can show that the picture matches the TV, and that a real agent on the home Wi‑Fi finds and uses the tools well.

## Design review

An independent read-only reviewer checked the proposal, specs and design against the code on December 23, 2026. All of it was settled in the text above.

| Finding | Settled |
|---|---|
| BLOCKING: the TV settings had no defined values and lost parts of the page's controls | The table under "The TV settings", and scenarios for each part |
| BLOCKING: page addresses built from `Host` break in a filter | Two addresses, with a scenario |
| No way to put back GitHub's version of a filter | `use_github` |
| Moving and renaming filters unclear | `move_filter` and `replaces` |
| Misspelled parts inside a filter were dropped, and some wrong kinds threw | Checked and refused; other failures become a tool error |
| Messages named buttons an agent doesn't have | The tools' own words for four messages |
| Upload names differed between tools | Either form is taken; repeats dropped |
| Tags that GitHub's filters use weren't given | `get_filters` gives every tag |
| The test for missing tools overlooked uploads | It reads `x.open` too, with a least number found |
| Unmarked tools count as destructive | Marked `false` in so many words |
| `2025-03-26` requires lists of messages | Not offered |
| Protocol details missing | Decided under "The protocol" |
| The guide says to ask before turning off a shared filter; the tool didn't | Its description, and `save_filter`'s, say so |
| Where `Connect` goes in the guide, and its room | After `Find the box`; kept short |
| Test helper gaps | Listed under "How each scenario is tested" |

Its seven suggestions were taken as well.

## Changed while building

- `play` takes at most a year of minutes. The rule is in the website's `show()`: a huge number was saved as a pick that never ended.
- `remove_uploads` says what went even when the box fails partway.
- The connect command has `--scope user`: without it Claude Code has the tools only in the folder it was run in.
- A trial agent was misled by some words, so the tools now say why `what_can_play` leaves out GitHub's tags, that a pick doesn't come back by itself, and what to do when the TV can't be seen.
