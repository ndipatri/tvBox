# Design

## Decisions

**The box makes the change, not the agent.** `pages.change(name, file, changes)` reads, checks, writes and renames without waiting for anything in between, so no other request can come in the middle. A save that names the version it read (below) covers this too, but leaves the agent to read, rewrite and retry a whole file to change one number.

**Any other file: `ETag` and `If-Match`,** as HTTP has them, so text in an `index.html` is as safe as a number in JSON, on any page. The `ETag` comes from the file's number, size and time, so nothing is read to make it. It is checked when a save starts and again as it takes its place. It is optional: a page's own script, an older phone app and `curl` go on as they are.

**The phone app and `sign.js` send it too,** so the guard is the same between phones, computers and agents. When beaten, a save starts again from what the box has, by the same comparison as before, at most five times.

**Each change is `{ at, was, now }`.** `at` is the way to the value, as a list: `["decaf", "grind"]`. `was` is what the agent read; left out, nothing may be there yet. `now` is the new value; left out, the value is only checked. That is how an agent makes sure a grind goes to the coffee it meant: it gives the name with only `was`, as the phone app checks the name on every save.

**Only text, numbers, true and false.** That is what someone asks to change. Lists and objects are saved as a whole file.

**The file is written as the phone app writes it**, with two spaces and a last newline.

**1 MB at most, read and written.** The box does it at once, while the TV plays, and a file grows when it is laid out.

**A number that wouldn't survive is refused.** Reading and writing JSON rounds very long numbers. The page's other values are not the agent's to change.

## Risks

- **A sign put on a box earlier has the older phone app**, with the moment between its check and its save, until its files are put again. On an older box the new app gets no `ETag` and works as before.
- **An agent can still save a file without `If-Match`.** `list_pages` and the guides tell it to.
- **The tool doesn't know a page's own rules**, such as a grind from 0 to 50. The espresso guide says them.
