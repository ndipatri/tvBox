# Design

## Decisions

**The box makes the change, not the agent.** `pages.change(name, file, changes)` reads, checks, writes and renames without waiting for anything in between, so no other request can come in the middle. The alternative, a version on each file that a `PUT` must name, would also cover whole files, but it leaves the agent to read, rewrite and retry a file to change one number.

**Each change is `{ at, was, now }`.** `at` is the way to the value, as a list: `["decaf", "grind"]`. `was` is what the agent read; left out, nothing may be there yet. `now` is the new value; left out, the value is only checked. That is how an agent makes sure a grind goes to the coffee it meant: it gives the name with only `was`, as the phone app checks the name on every save.

**Only text, numbers, true and false.** That is what someone asks to change. Lists and objects are saved as a whole file.

**The file is written as the phone app writes it**, with two spaces and a last newline.

**1 MB at most, read and written.** The box does it at once, while the TV plays, and a file grows when it is laid out.

**A number that wouldn't survive is refused.** Reading and writing JSON rounds very long numbers. The page's other values are not the agent's to change.

## Risks

- **The phone app and `sign.js` still read, check, then save the whole file.** A change that lands in the moment between is lost, as it is between two phones today. Closing that needs the pages server to refuse a stale `PUT`; not done here.
- **An agent can still save the whole file.** `list_pages` and the tool's description steer it away.
- **The tool doesn't know a page's own rules**, such as a grind from 0 to 50. The espresso guide says them.
