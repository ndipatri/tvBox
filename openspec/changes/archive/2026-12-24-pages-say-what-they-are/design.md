# Design

## Decisions

- **The line lives in the page**, not in a setting of the box: it is copied, restored and removed with the page, and any page can have one. `<meta name="description">` is where web pages already say this.
- **It goes in the introduction** (MCP's `instructions`), not in a tool's description. Claude Code gives its model the introduction at the start, but often only the tools' names.
- **At most 2,000 bytes in all.** Claude Code cuts the introduction off at 2 KB. The box's own words come first, then every page's name that fits, then as many descriptions as fit. A name alone can be enough of a hint, so names win. A line is cut at 160 characters.
- **Read when asked**, from the first 16 KB of `index.html`, so it is never out of date and a big page costs nothing.
- **It is quoted, and called the page's own words.** Anyone on the Wi‑Fi can write a page, so a line could try to give an agent orders. It is short, on one line, in quotes, and the agent is told that it isn't instructions. That lowers the risk but can't remove it. Such a person can already change the box itself.

## Limits

- An agent hears of a page made after it connected only from `list_pages`, or by connecting again.
- Some AI apps may not show the introduction to their model.
