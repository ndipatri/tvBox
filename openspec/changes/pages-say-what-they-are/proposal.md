# Pages say what they are

## Why

Asked to "set decaf grind to 6.5", an agent connected to the box looked for a coffee grinder and changed nothing. Nothing it is given on connecting says that a page on the box is a cafe sign with the coffees on it. Asked about "the cafe sign on the TV", it did it at once.

## What Changes

- A page can say in one line what it is about, in the usual place for a web page: `<meta name="description">` in its `index.html`.
- The box lists that line with the page, and adds the pages and their lines to what it tells an agent on connecting.
- The espresso sign has such a line.

Nothing in the box knows about coffee: it works for any page. The tools stay as they are.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `hosted-pages`: a page's line is read from its `index.html` and listed with it.
- `agent-tools`: an agent is told of the pages when it connects, and by `list_pages`.
- `espresso-sign`: the sign says what it is.

## Impact

`scheduler/pages.js` and `mcp.js`, their tests, the rehearsal, `pages/espresso-station/index.html`, and the guides. A sign already on a box says what it is once its files are put again.
