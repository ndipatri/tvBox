# Proposal: pages without keys

## Why

The owner wants people to change a tvBox by asking their own AI agent, pointed at this repo, rather than through settings pages. The key each hosted page has gets in the way: it sits in a file on one person's computer, so nobody else's agent can change the sign, and moving a 43-character key to a phone is the hardest step of setting up a sign. Everything else on the box can already be changed by anyone on the Wi‑Fi without a key.

## What Changes

- **BREAKING: hosted pages have no keys.** Anyone on the box's Wi‑Fi can make, change and remove a page, as they already can filters, schedules and what's playing. New key, on the website and by command, is gone. The keys on boxes today are deleted and stop meaning anything; pages and their files stay as they are.
- **Mistakes can be undone.** The box keeps the last ten versions of each page, and a removed page for 30 days, unless the card runs short of room. The website, or an agent, puts one back.
- **Only the box's own address can change the box.** Today a site someone happens to visit on plain `http://` can send changes to the box's website, because only the port it came from is checked. A page's key was the last thing in its way for pages. The box now takes a change only when it was asked for by the box's own address, for the website and for hosted pages.
- **The espresso sign's phone app opens ready to use:** no one-time setup, and nothing to forget. It forgets a key it kept before.
- **`page-copy.js put` needs no key,** and a new command, `scheduler/sign.js`, changes a coffee or the cafe's name by the phone app's own rules, for agents.
- **An agent has a front door:** `AGENTS.md` at the top of the repo says which guide to read for which job, and a new short guide, `tvbox-use`, tells any agent on the Wi‑Fi how to find a box, what to ask it, how to check a change worked, how to undo one, and what to ask the person first. The long `tvbox-schedule` guide stays the one for changing tvBox itself.

## Capabilities

### New Capabilities
- `agent-guide`: what the repo gives an outside agent, so that it can use a box without anything else.

### Modified Capabilities
- `hosted-pages`: no keys; earlier versions; putting one back.
- `override-website`: changes are taken only by the box's own address.
- `espresso-sign`: the phone app has no key.
- `page-copies`: putting a folder on a page needs no key.
- `website-filters`: wording only ("someone saves", not "a key holder saves").

`hosted-pages`, `espresso-sign` and `page-copies`, and the parts of `website-filters` changed here, come from two finished changes that aren't archived yet (`box-hosted-pages`, `espresso-station-on-the-box`). They are archived first, in this change's first task.

## Impact

- **Code:** `scheduler/pages.js`, `scheduler/website.js`, `scheduler/page-copy.js`, `scheduler/config.js`, `pages/espresso-station/store.js` and `grind.html`, their tests, and the rehearsal.
- **Docs:** `AGENTS.md`, `.claude/skills/tvbox-use/`, the `espresso-station`, `mochi-cafe` and `tvbox-schedule` skills, README.
- **On the boxes:** setup is run once more on each. On tvbox, the newer sign is then put on the page `mochi-cafe`; its coffees, name and pictures aren't touched.
- **Who can change a sign:** any guest on the Wi‑Fi. In a cafe or shop the box belongs on a private network, not the customers' Wi‑Fi. That is already true of what's on the TV, and the README will say so plainly.
- **What an agent needs:** to run on the same Wi‑Fi and be able to run commands there. A chat app that can't reach the home network can't change a box.

## Decided by the owner

- No page keys.
- People use their own agent, pointed at this repo. The box runs no agent, and needs no AI account.
- Two things stay for people without an agent: setting the grind, and uploading photos for a filter.

## Assumed product decisions

- **The phone app stays whole**, with photos, words and the cafe's name as well as the grind. Rejected: cutting it down to − and + now. With no key it costs nothing to keep, and it's the fallback while the agent way is new.
- **Ten versions, and 30 days for a removed page.** Changes less than five minutes apart make one version, so a photo and its words are undone together. Rejected: a version for every file saved, which would fill the list with half-made changes.
- **Putting back is itself undoable.** The page as it was just before is kept as a version.
- **One Remove tap asks "are you sure"**, instead of asking for the key.
- **A page made again under a removed page's name starts empty**, and the old one can still be put back.
- **Every kind of change on the website follows the own-address rule**, not only pages. Rejected: pages only, which would leave filters and uploads open to any `http://` site.
- **Earlier versions go before a save or upload is refused for room,** oldest first. Rejected: refusing, which would leave a full box with no way to free it.
- **A page is never removed or put back if it can't be kept first.** A plain save still goes ahead.
