# Design

## Where the line is

| Changes | Stays |
| --- | --- |
| Tool names, what they take and give, their descriptions | Files on the boxes and on GitHub, and the keys inside them |
| Every sentence the box says, on a page, in the chat or in the log | The box's own addresses between its parts, such as `/api/filters` |
| The README, the guides, the specs' wording | Names in the code, and the folders of the specs |

`mcp.js` is where the two meet: it turns `playlist` from an agent into the `filter` the rest of the box uses, and back.

## The word already means something in the code

In `logic.js` and `player.js`, a "playlist" is the queue of what plays now, and mpv has one of its own. So the code goes on saying filter for the thing with a schedule and playlist for the queue. The top of `logic.js` and the `tvbox-schedule` guide say so in one line each. Renaming both in the code would touch far more, for something nobody sees.

## Old names

`mcp.js` puts playlist for filter in a name it doesn't know, and looks again. A call to one of the five old tools is refused: `save_filter is called save_playlist now. List the tools again.` The same goes for `filters` given to `play`: `filters is called playlists now.` Nothing is done. They aren't in the list of tools.

The log's `Agent:` lines show the names that were used, so an old log still reads as it did.

## Changing the wording safely

About 1,000 lines change, mostly in tests and specs, so the change goes in as two commits:

1. **The words.** Done by a script with a list of what stays (file names, addresses, code, JavaScript's own `.filter`). To check it, the script turned around must give back exactly the old files, and every line that still says filter is listed and read.
2. **What behaves differently:** the old names' refusals and the chat's rule, with their tests.

The 99 scenarios with the word in their name are renamed along with their tests. A test's expected words change; nothing else in it may.

## Risks

- **A sentence is missed.** A test looks through every sentence in the box's code (the tools' descriptions and answers, the chat's rules and pages, the messages), the README and the guides for people's use for the word filter, and through all the code and guides for the old tool names.
- **"Playlist" sounds hand-picked.** `get_playlists` and the README say it fills itself from tags.
- **The README's links** to a heading that is renamed, `#change-what-plays-when-filters`, are changed with it.
- **A connected agent keeps the old list** until it connects again. The refusal tells it the new name.
