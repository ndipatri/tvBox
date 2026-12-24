# Design: remove the settings page

## Context

`website.js` serves two pages from two long strings. `PAGE` (the settings page) only calls addresses that the MCP tools and the visitor page also call.

## Goals / Non-Goals

**Goals:** no settings page to find or use; nothing else the box does changes.

**Non-Goals:** closing the plain HTTP addresses. The tools work by asking them, the visitor page needs some, and the `tvbox-use` guide is written for an agent without MCP. Passwords: still none.

## Decisions

- **404, not a redirect.** A redirect would send a bookmark, or an agent, to a page that can't do what it came for. "Not found." is plain.
- **Say it in the box's own words, once.** Answers named the page's buttons and `mcp.js` swapped them for an agent. With no buttons, the answers are worded for anyone and the swapping goes.
- **Drop `(from the website)` rather than name who asked.** The tools ask the same `handle()` as anyone else, so it can't tell. The `Agent:` line before a change does.
- **The tools' test reads the box's `POST` addresses.** It used to read the page's code for them. The new one is stricter: a change added without a tool fails even if no page uses it.
- **`remove-all` goes.** It deletes everything in one request, and the tools leave it out on purpose.

## Risks / Trade-offs

- With no agent at hand, only a few things can be done. The visitor page's **Back to the schedule** ends anything picked by hand, and unplugging still works. Accepted by the owner.
- A phone can now add pictures only through the visitor page, which plays them at once and replaces the ones added before under the same name. The README says so. An agent can add one without either.
- A new box has to be connected to an agent to turn its picture the right way. The README's setup says how.

## Getting it onto the box

Merge, then setup on each box. Settings, filters, tags and photos aren't touched. Undo: the version before, and setup again.

## Design review

An independent review of the design and the code found nothing blocking. It led to:

- The README says how to get an assistant, and how to find the box's address when the TV is black and shows no QR code.
- The tvbox-use guide gives the whole request for each TV setting.
- The log no longer says to add a filter "on the website"; a few guides named the page still.
- Two rules that had no test have one: a GitHub filter GitHub no longer has is left out, and a list of filters over 200,000 characters is refused.

Kept on purpose: `GET /api/uploads`. No page or tool reads it now, but it is part of the plain HTTP that agents without tools can use.
