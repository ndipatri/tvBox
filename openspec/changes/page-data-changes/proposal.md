# Page data changes

## Why

Asked to change one grind setting, an agent read the sign's `beans.json`, wrote the whole file again and saved it. A change someone saved from the phone app in between would have been lost without a word. The phone app and `sign.js` check for that. An agent with only the box's tools can't.

## What Changes

- The website takes `POST /api/pages/change`: values to change in a page's JSON file, each with what it was. The box checks them all and saves in one step, or changes nothing.
- Any other file, on any page, can be saved only if it is still as it was read: the pages server gives each an `ETag` and takes `If-Match`.
- Agents get the first as the tool `change_page_data`, and `list_pages` tells them of both.
- The espresso phone app and `sign.js` save with it, so a phone and an agent can't undo each other even in the same instant.
- The guides say when to use it: words and numbers. A new photo still goes through the phone app or `sign.js`.

Nothing in it knows about coffee: it works for any file of any page.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `hosted-pages`: a value in a page's data file is changed in one step, and a save can be only to the file as it was read.
- `agent-tools`: the tool, and what `list_pages` says.
- `espresso-sign`: a save at the same moment as another loses neither.

## Impact

`scheduler/pages.js`, `website.js` and `mcp.js`, their tests, the rehearsal, and the guides `tvbox-use`, `tvbox-schedule`, `espresso-station` and `mochi-cafe`. The espresso sign's `store.js` changes: a sign already on a box gets it when its files are put again.
