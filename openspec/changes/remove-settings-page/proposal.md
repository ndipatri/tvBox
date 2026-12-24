# Remove the settings page

## Why

The box is run by an agent now. Its tools do everything the settings page (`/advanced`) does, checked action by action on throwaway boxes and on a real one. While the page is there, an agent that can open web pages could still use it instead of the tools, whose descriptions say what to ask first and whose calls are logged. The owner wants no chance of that.

## What Changes

- **BREAKING** `/advanced` is gone, with no redirect. The visitor page at `/` is the box's only page: add pictures, and **Back to the schedule**. It loses its **Advanced** link.
- **BREAKING** `POST /api/uploads/remove-all` is gone. Only the page's **Delete all** used it.
- The box's answers no longer name the page's buttons ("until you choose Back to schedule"), so the tools no longer reword them.
- The log no longer says `(from the website)` after each change: it said so for an agent's changes too. An agent's change still has its `Agent:` line first.
- The README and guides say what to ask an assistant, instead of what to tap.

Every other address the website answers stays: the tools, the visitor page and the `tvbox-use` guide use them.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `override-website`, `photo-uploads`, `hosted-pages`, `website-filters`, `filters`: what the page showed goes; what the box does stays.
- `visitor-page`: the only page.
- `agent-tools`: tools are checked against every change the box takes, not against the page.
- `tags`, `box-player`: wording.

## Impact

`website.js` loses about 1,100 lines; `mcp.js`, `webshot.js`, their tests, the rehearsal, the README and the guides change. Without an agent, a person can add pictures and go back to the schedule from a phone; anything else needs an agent or `curl`.
