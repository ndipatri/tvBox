# Proposal

## Why

A website filter can only show pages hosted somewhere else. A page that should change from a phone, like a cafe sign, needs its own GitHub repo, GitHub Pages, and a GitHub key on the owner's phone. Setting that up is too much for most people, and a change takes a minute or more to reach the TV (Pages build, then the refresh). The box already runs a web server and has plenty of room, so it can host such pages itself: no repo, no copy of anyone's code, and the TV can follow a change within seconds.

## What Changes

- The box hosts web pages: each page is a named folder of files, served by the box on port 8090, at `http://<box>.local:8090/<page>/` and at the box's IP address (which every phone can open, as for the box's address code). Nothing in tvBox knows what a page is for.
- A page can save its own files. A write (`PUT`) or delete to a page's address needs that page's key. Anyone on the Wi‑Fi can view a page, but only someone with the key can change it.
- The box's website refuses changes sent by a hosted page's script, so a page can't change filters, the TV or uploads.
- A page is created on the box's website API with a name. The box makes the page's key, gives it back once, and keeps only a hash of it. Getting a new key or removing the page needs the key too, since anyone on the Wi‑Fi can open the box's website. A lost key is replaced with a command on the box.
- A page's files are written over the network. This is how a skill (such as Espresso Station) puts a page on a box, and how the page saves its own data from a phone.
- The box's website gets a **Pages** list: each page's address, its size, **New key**, and **Remove**.
- A filter's website can be a hosted page. The website editor offers the box's pages to pick from, alongside typing an address.
- When a hosted page's files change, the box takes a new picture of it within seconds instead of waiting for its refresh.
- Writes stay within the card's room: one file is at most 20 MB, and a write that would leave less than 2 GB free is refused, as for uploads.

Out of scope here:
- The Espresso Station sign and phone editor. Moving those onto a box is a follow-up in the espresso-station repo: its skill writes the cafe page to a box, and its phone page saves to the box instead of GitHub.
- Backing up a page. A page lives on the box's SD card only.
- Reaching a page from outside the box's Wi‑Fi.

## Capabilities

### New Capabilities
- `hosted-pages`: the box serves named pages of files, creates each with a key, lets key holders write and delete the page's files, lists and removes pages on its website, and keeps writes within the card's room.

### Modified Capabilities
- `website-filters`: a filter's website can be picked from the box's hosted pages, the box can load its own pages, and a change to a hosted page refreshes its picture within seconds.

## Impact

- `scheduler/website.js`: a second server on port 8090 for pages; the `/api/pages` routes; the Pages list and the pick list in the website editor.
- A new `scheduler/pages.js`: names, paths, keys, writes, room checks. Pages are stored in `~/video-scheduler/pages/`.
- `scheduler/player.js`: the box opens its own pages by its current IP.
- `scheduler/tests/e2e/emulate.sh`: the emulator is named `tvbox` and publishes port 8090.
- `scheduler/player.js`: a changed page makes its website due at once.
- `scheduler/config.js`: `box.pagesPort` (8090) and `pages` limits.
- `scheduler/setup.sh`: copies `pages.js` to the box; nothing new to install.
- README (a short plain paragraph) and the tvbox-schedule skill (the page API, for skills that write pages).
