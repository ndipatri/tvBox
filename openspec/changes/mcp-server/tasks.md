# Tasks

## 1. Tests first

- [x] 1.1 Give `withBox` in `scheduler/tests/hosted_page.js` the optional parts design.md lists, today's behaviour being the default. Verify the tests that use it (`agents`, `espresso`, `page-copy`) still pass unchanged.
- [x] 1.2 Write one test per scenario, named exactly as it is, in the file given. `mcp.test.js` is new and posts real messages to a real website; the list "every change the advanced page makes has a tool" reads the page's code.

  `agent-tools`, in `mcp.test.js`:
  - an agent connects to the box
  - an agent asking for an unknown version is offered one the box knows
  - a newer agent is told to use the older way in
  - the box opens no stream for an agent
  - a call that wants no answer runs nothing
  - a version the box doesn't know is refused after connecting
  - a message that isn't JSON is refused
  - a list of messages is refused
  - a message that is too long is refused
  - a tool the box doesn't have is refused
  - another site can't use the box's tools
  - the box lists its tools
  - every change the advanced page makes has a tool
  - tools that delete are marked
  - a tool's refusal says why
  - a tool called without what it needs says what is missing
  - an argument a tool doesn't have is refused
  - a failure on the box reaches the agent
  - an agent's change is logged
  - an agent sees what is on the TV
  - an agent is told when the TV can't be seen
  - an agent plays a filter for an hour
  - an agent must say how long to play
  - an agent can't pick black and a filter together
  - an agent isn't told of buttons it doesn't have
  - an agent goes back to the schedule
  - an agent reads the filters with every tag in use
  - an agent's new filter goes to the top
  - an agent puts a filter above another
  - an agent changes a filter in place
  - an agent renames a filter
  - a filter that isn't there can't be a place to put one
  - an agent's change to old filters is refused
  - an agent removes one of the box's filters
  - an agent can't remove a shared filter
  - an agent moves a filter above another
  - an agent moves a filter to the end
  - a filter can't be moved above itself
  - a misspelled part of a filter is refused
  - a part of a filter of the wrong kind is refused
  - a shared filter an agent changes stays tied to GitHub
  - an agent puts a shared filter back to GitHub's
  - an agent turns a shared filter off
  - an agent learns how to send a photo
  - an agent tags an upload
  - an agent removes the uploads it names
  - a wrong name removes no uploads
  - removing no uploads is refused
  - an agent reads the TV settings
  - an agent changes each TV setting
  - an agent changes one part of a TV setting
  - the picture is turned over for the way the TV faces
  - two TV settings at once are refused
  - a TV setting must be named
  - an agent lists the pages and how to change them
  - a page's address for a filter lasts when the box's address changes
  - an agent makes, removes and brings back a page
  - an agent reads the log
  - an agent checks for new videos

  `visitor-page`, in `website.test.js`:
  - the easy page has a way back to the schedule
  - a visitor's pictures are stopped from the easy page
  - the way back waits while pictures are being sent
  - the easy page says when it couldn't go back

  `agent-guide`, in `agents.test.js`:
  - the guide says how to connect
  - the guide names only tools the box has

- [x] 1.3 Add to `setup.test.js` that `mcp.js` is copied to `/opt/tvbox`. Run the new tests: verify each fails on an assertion, not a crash, and `node openspec/check-scenarios.js mcp-server` finds none missing.

## 2. Connecting

- [x] 2.1 Write `scheduler/mcp.js` with the protocol only (connecting, listing, refusals, versions, sizes), and send `/mcp` to it from `startWebsite`, after the address checks. Add it to `setup.sh`'s list. Verify the scenarios under "An agent connects at /mcp", "Messages the box can't use are refused" and "Only the box's own address reaches the tools" pass, and the `setup` test.
- [x] 2.2 Add the check of arguments, the marks, the log line, and the guard around each tool. Verify the scenarios under "Tools that delete say so", "A refusal reaches the agent in words" and "What an agent changes is in the log" pass once group 3 has the tools they use.

## 3. The tools

- [x] 3.1 `see_tv`, `what_can_play`, `play`, `back_to_schedule`, `read_log`, `get_new_videos`, with the tools' own words for the four messages. Verify their scenarios pass.
- [x] 3.2 `get_filters`, `save_filter`, `move_filter`, `remove_filter`, `switch_shared_filter`, with the check inside a filter. Verify their scenarios pass.
- [x] 3.3 `list_uploads`, `tag_upload`, `remove_uploads`. Verify their scenarios pass.
- [x] 3.4 `get_tv_settings`, `set_tv_setting`, following the table in design.md. Verify their scenarios pass, with no request to a real weather service.
- [x] 3.5 `list_pages`, `make_page`, `remove_page`, `restore_page`, with both addresses. Verify their scenarios pass, and "every change the advanced page makes has a tool".
- [x] 3.6 Document it in the `tvbox-schedule` skill: what `mcp.js` is, how to add a tool, and how to try one with `curl`. Verify the `curl` line works as written against the emulator.

## 4. The easy page

- [x] 4.1 Add **Back to the schedule** to the easy page as design.md says. Verify its four scenarios pass, and on the emulator at phone size: send a picture, tap the button, and the TV goes back.

## 5. The guides

- [x] 5.1 Add `Connect` to the `tvbox-use` guide and the address to `AGENTS.md`. Verify the `agents` tests pass, the 1,500-word limit included.
- [x] 5.2 README, in plain words: under "Ask an AI assistant to do it", the one command that connects an assistant, that it has to run on a computer on the same Wi‑Fi, and that no key is needed; under "Let a visitor add their pictures", the new button. Verify every step by following it on the emulator.

## 6. Verification

- [x] 6.1 Run every test file, in Docker and side by side, and `node --check` on every changed `.js` file. Verify all pass.
- [x] 6.2 Run `node openspec/check-scenarios.js mcp-server` and `openspec validate mcp-server --strict`. Verify both are clean.
- [x] 6.3 Disable check: put the old code back, keep the tests, and run only those this change added or changed. Verify each fails, then restore the code. List any that pass either way, and why.
- [x] 6.4 Add a table here of each scenario and its test file, once it has passed 6.3.
- [x] 6.5 `inside.sh`: the checks design.md lists. Run the rehearsal in the background. Verify 0 failed, and record the result here.
- [x] 6.6 A real agent on the emulator, given only the address and ordinary requests: what's on the TV; play Christmas for an hour; a new filter for Fridays; put it back as it was; add a photo and show it; remove it. Verify it does each, checks with `see_tv`, and asks before it deletes. Fix what trips it up, and try again with a fresh one.
- [x] 6.7 Implementation review with the review-orchestrator skill on the whole diff. Fix every BLOCKING finding, and repeat until none remain. Record each round here.

## Results

- **6.3:** with the website, setup and guides as they were, all 65 new tests fail, each on an assertion, and so does the changed one in `setup.test.js`. None pass either way.
- **6.5:** the rehearsal on the final code: 183 passed, 0 failed.
- **6.6:** Claude Code 2.1.318 connects with the README's command (`claude mcp list`: Connected). Two fresh agents used the tools over plain HTTP, given only the address. Both did all six requests and asked before each deletion. The first was misled by some words, which were changed; the second had no refusals. Then Claude Code itself said what was on, put a photo on for ten minutes, and asked before deleting it. None could see a picture: the emulator can't take one, so that waits for a real box.
- **6.7:** one independent reviewer covered all four areas in one pass. No BLOCKING; 3 WARNING, all fixed; 9 SUGGESTION, 6 fixed. Left: a part GitHub's filter has that the box doesn't use can't be sent back (none has one); an unreadable `filters.json` is replaced by the next save (older than this change, and the website does the same); removing many uploads is slow (one at a time, as on the website).

| Scenario | Test file |
|---|---|
| an agent connects to the box | `mcp.test.js` |
| an agent asking for an unknown version is offered one the box knows | `mcp.test.js` |
| a newer agent is told to use the older way in | `mcp.test.js` |
| the box opens no stream for an agent | `mcp.test.js` |
| a call that wants no answer runs nothing | `mcp.test.js` |
| a version the box doesn't know is refused after connecting | `mcp.test.js` |
| a message that isn't JSON is refused | `mcp.test.js` |
| a list of messages is refused | `mcp.test.js` |
| a message that is too long is refused | `mcp.test.js` |
| a tool the box doesn't have is refused | `mcp.test.js` |
| another site can't use the box's tools | `mcp.test.js` |
| the box lists its tools | `mcp.test.js` |
| every change the advanced page makes has a tool | `mcp.test.js` |
| tools that delete are marked | `mcp.test.js` |
| a tool's refusal says why | `mcp.test.js` |
| a tool called without what it needs says what is missing | `mcp.test.js` |
| an argument a tool doesn't have is refused | `mcp.test.js` |
| a failure on the box reaches the agent | `mcp.test.js` |
| an agent's change is logged | `mcp.test.js` |
| an agent sees what is on the TV | `mcp.test.js` |
| an agent is told when the TV can't be seen | `mcp.test.js` |
| an agent plays a filter for an hour | `mcp.test.js` |
| an agent must say how long to play | `mcp.test.js` |
| an agent can't pick black and a filter together | `mcp.test.js` |
| an agent isn't told of buttons it doesn't have | `mcp.test.js` |
| an agent goes back to the schedule | `mcp.test.js` |
| an agent reads the filters with every tag in use | `mcp.test.js` |
| an agent's new filter goes to the top | `mcp.test.js` |
| an agent puts a filter above another | `mcp.test.js` |
| an agent changes a filter in place | `mcp.test.js` |
| an agent renames a filter | `mcp.test.js` |
| a filter that isn't there can't be a place to put one | `mcp.test.js` |
| an agent's change to old filters is refused | `mcp.test.js` |
| an agent removes one of the box's filters | `mcp.test.js` |
| an agent can't remove a shared filter | `mcp.test.js` |
| an agent moves a filter above another | `mcp.test.js` |
| an agent moves a filter to the end | `mcp.test.js` |
| a filter can't be moved above itself | `mcp.test.js` |
| a misspelled part of a filter is refused | `mcp.test.js` |
| a part of a filter of the wrong kind is refused | `mcp.test.js` |
| a shared filter an agent changes stays tied to GitHub | `mcp.test.js` |
| an agent puts a shared filter back to GitHub's | `mcp.test.js` |
| an agent turns a shared filter off | `mcp.test.js` |
| an agent learns how to send a photo | `mcp.test.js` |
| an agent tags an upload | `mcp.test.js` |
| an agent removes the uploads it names | `mcp.test.js` |
| a wrong name removes no uploads | `mcp.test.js` |
| removing no uploads is refused | `mcp.test.js` |
| an agent reads the TV settings | `mcp.test.js` |
| an agent changes each TV setting | `mcp.test.js` |
| an agent changes one part of a TV setting | `mcp.test.js` |
| the picture is turned over for the way the TV faces | `mcp.test.js` |
| two TV settings at once are refused | `mcp.test.js` |
| a TV setting must be named | `mcp.test.js` |
| an agent lists the pages and how to change them | `mcp.test.js` |
| a page's address for a filter lasts when the box's address changes | `mcp.test.js` |
| an agent makes, removes and brings back a page | `mcp.test.js` |
| an agent reads the log | `mcp.test.js` |
| an agent checks for new videos | `mcp.test.js` |
| the easy page has a way back to the schedule | `website.test.js` |
| a visitor's pictures are stopped from the easy page | `website.test.js` |
| the way back waits while pictures are being sent | `website.test.js` |
| the easy page says when it couldn't go back | `website.test.js` |
| the guide says how to connect | `agents.test.js` |
| the guide names only tools the box has | `agents.test.js` |

## Workflow follow-up

- Open a PR. Merge only on the owner's OK.
- On tvbox, with the owner's OK and before setup: give Mochi Cafe a schedule of all day, every day, at the top, and end the pick that shows it now.
- The owner runs setup on both boxes. Check the status line and the log on each.
- Connect Claude Code on the owner's Mac to both boxes. Compare `see_tv` with the real TV.
- The owner runs the boxes by agent for a while, and notes anything they still open the advanced page for.
- Then archive this change, and write `remove-advanced-page`.
