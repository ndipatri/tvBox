## Why

Today a filter shows either tagged items or one website, never both, and a website filter has to play alone. The person wants one filter, for example a morning filter, to show their photos and videos and several websites (news, weather) taking turns on the TV.

## What Changes

- A filter can have "any of" tags (with "except" tags), a list of websites, or both. Each website has an address and its own refresh (1–1440 minutes, 1 when left out). A filter has at most 10 websites, with no address twice.
- **BREAKING (file format):** filters are saved with `websites: [{url, refreshMinutes}, …]`. The old `website: {url, refreshMinutes}` is still read as a list of one site, so tvbox's CNN filter keeps working until it is saved again. A filter can't have both `website` and `websites`.
- The player treats each site as one more item in the filter's round. Items keep their name order, and the sites are spaced evenly through it in the order they are listed. Each site stays up for as long as a photo does (10 seconds), and the log says `<filter>: showing <url>` when it comes up.
- In the background the box keeps a picture of each site at the TV's shape, taking one picture at a time. Each site is refreshed on its own refreshMinutes, and at once for a new address or a turned TV. A site with no picture yet for the TV's shape is left out of the round until it has one. Failures and refusals (the note) work as today, per site.
- A filter that is a single website and nothing else still holds that page on screen and swaps in each refresh with no black between, as today.
- Under Play, website filters mix like any other pick: the rule "A website filter plays on its own" goes. The page no longer unpicks the other choices when a website filter is picked.
- The filter editor drops the "Shows: tags / a website" choice. It always shows the tag ticks, plus a Websites list where you can add or remove sites, each with an address and a refresh. A filter's row lists its tags and then its websites.
- Archives `refused-sites`, which is done and on both boxes.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `website-filters`: a filter's websites become a list next to its tags. The sites take turns with the items, the Play-alone rule goes, and the editor changes.

## Impact

- `scheduler/logic.js`: filter checks and compiling (`websites`, reading the old `website`); the round (`playlistItems` and `keepPlaying` take site entries); `sitesOf(playlist)` replaces `websiteOf`.
- `scheduler/player.js`: per-site pictures in place of one page per filter; site pictures are fed to the round, and replaced pictures are deleted once mpv is past them.
- `scheduler/website.js`: `tidyFilter`, `show()`, `choices()`, and the editor, row text and Play picking on the page.
- Tests: `scheduler.test.js`, `player.test.js`, `website.test.js`. Rehearsal: the website section of `inside.sh`.
- README and the tvbox-schedule skill.
- No new packages. Setup has to be rerun on both boxes.
