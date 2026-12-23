# Proposal

## Why

The box's advanced page has grown to dozens of controls, more than a person wants to learn, and an agent already does those jobs better from a sentence. The owner wants people to use the website only for the simple things (scan the code and add pictures, or change a sign from its phone app) and to leave everything else to an agent on the same Wi‑Fi. Today an agent has to be pointed at this repo and follow a written guide of `curl` commands. An MCP server on the box gives it the tools directly.

## What Changes

- The box answers agents at `http://<box>/mcp` (MCP, over plain HTTP on the home Wi‑Fi). There is nothing more to install and no key. Someone adds that address to their agent once.
- It offers 20 tools that together do what the advanced page does: see the TV, play something or go back to the schedule, read, change and reorder filters, tag and remove uploads, change the TV settings, make, remove and put back pages, read the log, and check GitHub for new videos.
- Tools that delete something are marked so, and say to ask the person first.
- What an agent changes is named in the box's log.
- Photo, video and page **files** still go to the box over HTTP as now. The tools give the address.
- The easy page (the one the TV's QR code opens) gets a **Back to the schedule** button, so a visitor's pictures can be stopped from a phone.
- The guides and the README say how to connect an agent.

**Not in this change:** the advanced page stays exactly as it is. Removing it, and its link on the easy page, is a second change, `remove-advanced-page`, written once the owner has run both boxes by agent for a while. Anything they still opened the page for in that time is dealt with there first.

## Capabilities

### New Capabilities
- `agent-tools`: the box's MCP server: how an agent connects, the tools it gets, what they answer and refuse, and who may use it.

### Modified Capabilities
- `visitor-page`: the easy page gets **Back to the schedule**.
- `agent-guide`: the guide says how to connect to the box's tools.

## Assumed product decisions

- **A new filter goes to the top of the list** unless the agent says what to put it above, so what the person just asked for shows. Rejected: the bottom, where Christmas or another season would hide it.
- **Back to the schedule is on the easy page all the time**, for anyone. Rejected: only after sending pictures, since the owner may need it on another phone.
- **It goes to the schedule, not to what was picked before.** On the cafe's box, Mochi Cafe is a pick that lasts until cleared, so the button would end it, as adding pictures already does. Before the software goes on that box, Mochi Cafe is given a schedule of its own, so the button leads back to it. Rejected: remembering earlier picks, which adds a second kind of "back".
- **No tool deletes every upload at once.** `remove_uploads` takes a list of names, so the agent has to say which.
- **No sign-in**, as for the rest of the box. The MCP specification recommends one.

## Impact

- **Code:** new `scheduler/mcp.js`; `scheduler/website.js` (the `/mcp` address, and the easy page's button); `scheduler/setup.sh` (one more file to install).
- **Tests:** new `scheduler/tests/mcp.test.js`; `website`, `agents` and `setup` tests; `hosted_page.js`; the rehearsal's `inside.sh`.
- **Docs:** `AGENTS.md`, `README.md`, and the `tvbox-use` and `tvbox-schedule` skills.
- **Dependencies:** none; Node's built-in modules only.
- **Who can use it:** an agent on a computer on the same Wi‑Fi, such as Claude Code. Connectors in the Claude phone app and on claude.ai connect from Anthropic's servers, so they can't reach a box at home.
