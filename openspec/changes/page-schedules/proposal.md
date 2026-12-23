# Proposal

## Why

Putting a page the box hosts on the TV takes a filter made by hand: its address, its days and times, its place in the list. The Mochi Cafe page is on the cafe box, but nobody made its schedule, so only a pick keeps it on. The owner wants the all-day schedule there already, only to be turned on.

## What Changes

- **Making a page makes its filter too.** It shows the page all day, every day (January 1 to December 31, midnight to midnight), is at the top of the list, and is **off**. It is named after the page: `mochi-cafe` gets Mochi Cafe. None is made when a filter already shows that page.
- **Any filter can be turned off and on**, not only the ones from GitHub. It is the same switch, **Plays on its schedule on this box**, and still takes effect at once.
- **Agents get it too.** `make_page` says which filter it made. The tool `switch_shared_filter` becomes `switch_filter` and works on every filter. No box has the old name yet.
- **The espresso guide gets shorter:** set the hours if all day isn't wanted, then turn the filter on.
- On the cafe box, once: the Mochi Cafe filter that is there gets the all-day schedule, since its page was made before this.

Nothing here is about a cafe: it is the same for any page.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `hosted-pages`: making a page makes its filter, off.
- `filters`: the box's own filters can be off, and saving the list keeps the switches.
- `override-website`: the switch is on every filter that has days and times.
- `agent-tools`: `switch_filter`, and what `make_page` answers. This capability arrives with `mcp-server`, which is archived first.

## Impact

- `scheduler/logic.js`, `scheduler/website.js`, `scheduler/mcp.js`, their tests and the rehearsal.
- `README.md`, and the skills `espresso-station`, `mochi-cafe`, `tvbox-use` and `tvbox-schedule`.
- Setup is rerun on both boxes: the same run that brings the agent tools, if this is merged first.
- Pages and filters already on a box aren't touched.

## Assumed product decisions

- **Off until turned on**, as the owner said. Rejected: on at once, which would put an empty page on the TV.
- **All day**, as the owner said. The espresso guide still advises hours, since a still picture all day and night can mark some screens.
- **At the top of the list**, so turning it on is all it takes. While Mochi Cafe is on, Christmas doesn't play on that TV. Turning it off brings Christmas back.
- **Removing a page leaves its filter**, as now. Rejected: removing the filter too, which could take the person's own changes, and bringing the page back would need it again.
- **Pages made before this get no filter by themselves.** Rejected: adding them at the update, which would change a list nobody asked to change.
- **A pick still goes first.** Turning a filter on while something is picked shows it only after **Back to the schedule**.
