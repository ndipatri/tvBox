# Page data changes

## Why

Asked to change one grind setting, an agent read the sign's `beans.json`, wrote the whole file again and saved it. A change someone saved from the phone app in between would have been lost without a word. The phone app and `sign.js` check for that. An agent with only the box's tools can't.

## What Changes

- The website takes `POST /api/pages/change`: values to change in a page's JSON file, each with what it was. The box checks them all and saves in one step, or changes nothing.
- Agents get it as the tool `change_page_data`, and `list_pages` points to it.
- The guides say when to use it: words and numbers. A new photo still goes through the phone app or `sign.js`.

Nothing in it knows about coffee: it works for any page's JSON.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `hosted-pages`: a value in a page's data file is changed in one step.
- `agent-tools`: the tool, and what `list_pages` says.

## Impact

`scheduler/pages.js`, `website.js` and `mcp.js`, their tests, the rehearsal, and the guides `tvbox-use`, `tvbox-schedule`, `espresso-station` and `mochi-cafe`. Pages, the phone app and `sign.js` are unchanged.
