# Agents read pages

## Why

An agent with only the box's tools could change a value on a page but not read one. Asked to set a grind, it had to give the old value, which it couldn't look up. It guessed `?`, was told in the refusal that it was 6.5, and tried again. Asked what the grind is, it has no honest way to say. Agents that can also open web addresses never showed the gap.

## What Changes

- A tool, `read_page`: given a page, the files on it; given a file too, what is in it.
- The website takes `GET /api/pages/read`, which the tool asks.
- `list_pages`, `change_page_data` and what an agent is told on connecting name the tool.

It works for any text file of any page, not only a sign's.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `agent-tools`: the tool, and what points to it.
- `hosted-pages`: the website gives a page's files and the text of one.

## Impact

`scheduler/pages.js`, `website.js` and `mcp.js`, their tests, the rehearsal, and the guides `tvbox-schedule`, `espresso-station` and `mochi-cafe`. Saving a whole file or a photo still needs an agent that can send files.
