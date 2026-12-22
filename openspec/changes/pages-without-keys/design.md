# Design: pages without keys

## Context

See proposal.md for why. What matters here:

- `scheduler/pages.js` checks a page's key in five places: `route()` (PUT and DELETE), `receive()` (again once the body has arrived), `newKey()`, `remove()`, and by giving one in `make()`. Hashes are in `~/video-scheduler/pages/.keys.json`.
- Files are saved to a part file and renamed over the old one, never written in place, and removed with `unlink`. So a hard link to a page's file keeps its content whatever happens to the page. Nothing else writes into a page.
- `refusedOrigin()` in `website.js` compares only the `Origin`'s **port** with the website's (80 on the box). A site on `http://example.com` has port 80 too, so its cross-site `POST` (sent by a browser as `text/plain`, with no preflight) is taken. Nothing checks `Host`, so a name that is made to point at the box's IP (DNS rebinding) passes as well. `POST /api/pages/remove` was protected only by the key.
- On the pages server, `OPTIONS` answers 405, so a browser never sends another site's `PUT` or `DELETE`; but rebinding makes the request same-origin, and then only the key was in the way.
- The page is shown on the TV by its IP, and phones open it by IP or `<box>.local`.

## Goals / Non-Goals

**Goals:** any agent or phone on the Wi‑Fi can change a page with nothing but its address; no website in anyone's browser can; one tap or one request undoes a mistake.

**Non-Goals:** stopping a rebound site from *reading* (it can fetch what's on the box today, and nothing here changes that); telling people apart, or keeping some of them out (whoever is on the Wi‑Fi is trusted, as for the rest of the box); an agent on the box; versions of filters, tags or uploads; reaching the box from outside.

## Decisions

### No keys anywhere, and old ones deleted
`make()` returns no key; `newKey`, `resetKey`, `keyFits`, the key file and the command at the end of `pages.js` go. `X-Page-Key` is ignored, so a phone still running the old app can save during the changeover. `clearLeftovers()`, already run at each start, also deletes `.keys.json` and its temporary files. *Alternative:* an optional key per page. Rejected by the owner, and every guide would need both ways.

### One rule for who may change the box, in one place
A new function `fromOwnAddress(headers)` in `scheduler/pages.js`, which `website.js` already loads, so `setup.sh`'s list of files to install doesn't change (a new file left off it would stop the player from starting). It applies to every method but `GET` and `HEAD`:

1. `Host` must be present, and its name must be an IPv4 or bracketed IPv6 address, `localhost`, a name with no dot, or end in `.local`, `.lan`, `.localdomain`, `.home`, `.home.arpa` or `.internal` (case and a last dot ignored). None of these can be bought as a public name, so none can be pointed at the box by a stranger.
2. `Origin`, when present, must be `http://` plus exactly that `Host` (compared with the default port filled in).

The website keeps its check for hosted pages first, with its own message, since those have the box's own host and another port; then this rule. **Where it runs:** for the website, only in the listening server (`startWebsite`), before `handle()` or an upload; for pages, in `route()`, whose tests' helper gets a default `host`. `handle()` stays as it is, so the many tests that call it directly don't change. An agent's `curl` sends no `Origin` and passes on its `Host`. *Alternatives:* a token in each form (more code, and agents would have to fetch it); requiring `Content-Type: application/json` (stops the simple cross-site `POST`, not rebinding, and uploads aren't JSON); comparing `Host` with the box's own name and IP only (breaks a router's own names such as `tvbox.lan`, and the emulator).

A name server that gives the box a public-looking name, such as `tvbox.example.com`, stops working for changes. So do some routers' own names (`tvbox.attlocal.net`, `tvbox.fritz.box`). The README's troubleshooting table says to use the box's number address or `tvbox.local`.

Browsers send a matching `Origin` for the website's and the phone app's own requests. `grind.html`'s referrer policy changes from `no-referrer` to `same-origin`, since `no-referrer` can make a browser send `Origin: null`; it was there to protect the key.

Pages get `X-Frame-Options: SAMEORIGIN`: a framed phone app sends its own, matching `Origin`, so this rule alone wouldn't stop another site stealing a tap on Save. The TV opens pages on their own, not in a frame.

### Pages can change each other
All pages share the origin `<box>:8090`, so a script on one hosted page can now change another. Before, only its key stopped it. Everyone who can put a page on the box can already change every page, so this adds nobody. The guide tells agents not to put a page from someone they don't trust on a box.

### Versions are folders of hard links
`~/video-scheduler/pages/.versions/<page>/<yyyy-mm-dd-hh-mm-ss>/` holds the page's files as hard links, made in `.versions/.new-<random>/` and renamed into place. It costs no room until a file is replaced, then only that file's size. A page's name can't start with a dot, so nothing under `.versions` is ever a page, and `filePath()` refuses a part starting with a dot.

- **When:** `keep(name)` runs just before a page changes: in `receive()` right before the rename (so a save that fails or stops keeps nothing), and in `route()` before `unlinkSync`. It keeps the page when `now - lastChange > 5 minutes` (a `Map` in memory; after a restart the next change keeps the page, which is harmless). Part files are left out. The time comes from `options.now`, so tests set it.
- **How many:** after keeping, all but the ten newest go, never the one just made or being put back, so there can be eleven until the next. Names sort by their time, then their number as a number.
- **The clock:** a new version's name always comes after the page's newest: when the box's time doesn't, it takes the newest one's time and the next number. A gap below zero counts as over five minutes.
- **A new page's first files** make no version, since there was nothing to keep. The guide says so.
- **Room:** `makeRoom(bytes)` runs before a page's save or an upload would be refused. It adds up what the versions alone hold (files whose every hard link is under `.versions`), and only when that is enough deletes the oldest that hold some of it, a removed page's newest last, until `freeBytes()` allows it. `hasRoom()` answers the same without deleting, for the check before a batch of uploads.
- **A failure to keep** before a save or a file's removal is logged and the change goes ahead (removing or putting back a whole page is refused instead): a full card already refuses saves at 2 GB free, and a sign that can't be changed is worse than one that can't be undone.
- *Alternatives:* copying files (7 MB a time for the cafe's GIF); a git repo per page (git is on the box, but the first commit of each picture doubles it, and undo becomes a chain of commands); keeping single replaced files (a coffee and its photo would be undone separately).

### Putting back swaps folders
`restore(name, version)`: check `name` with `NAME` and `version` against the list read from the folder (never joined into a path from the request); hard-link the version into `.versions/.new-<random>/`; rename the page's folder to a new version (or remove it when empty); rename the new folder to the page. If that last rename fails, the version just made is renamed back. Then `lastChange` is set, `changed(name)` is called, and it is logged. If the box stops between the two renames the page is missing but its files are the newest version, so it shows under removed pages with Bring back.

A save under way while its page is put back or removed loses its part file with the old folder. `receive()` answers 500 `The box couldn't save <file>.` if the rename finds nothing, or 404 when the page is gone, as now; the phone app shows either. A part file left in the version isn't listed (`filesOf()` skips names starting with a dot) and goes at the next start, when `clearLeftovers()` walks every folder. `clearLeftovers()` also deletes every `.versions/.new-*` folder, which it doesn't today: it removes only files.

### Removing keeps the page
`remove(name)` renames the page's folder to a new version, whatever the five-minute rule says. The time of removal is kept as the modified time of `.versions/<page>/` (set with `utimes`, from `options.now`). `removed()` lists names under `.versions` that are page names, with at least one version, no page, and removed no more than 30 days ago. `forget()` deletes the versions of those removed longer ago. `startWebsite`, which makes the pages, passes them `now`, runs `forget()` after `clearLeftovers()` and then once a day on an `unref`'d timer it clears when it closes. An empty page leaves no version, so there's nothing to bring back.

### The website
The Pages section gets **Undo changes** (a list from `/api/pages/versions`; choosing one asks `Put cafe back to how it was before Tue, Dec 22, 11:01 AM?`), **Remove** (asks `Remove the page cafe? You can bring it back for 30 days.`), and removed pages with **Bring back**. The time is formatted from the version's name, not through a time zone.

### The espresso sign
`store.js` loses `loadKey`, `saveKey` and the `X-Page-Key` header, and gains `forgetKey(storage, page)`, called when the app opens. `grind.html` loses the One-time setup part, Forget the key, and the wrong-key message. Everything else, including the rules about two phones, stays.

A new page file on an old box would be refused for its key, so the box is updated first.

### Guides for agents
- `AGENTS.md`: under 60 lines. What tvBox is in two sentences, then a table of job → guide, the first being using a box; then the rules that always hold: only on the person's own Wi‑Fi, ask before removing, never put anyone's photos or address in the repo.
- `.claude/skills/tvbox-use/SKILL.md`: at most 1,500 words, plain `curl`. Finding the box (`tvbox.local`; else the address under the QR code on the TV; else ask), seeing what it's doing, playing something now and going back, filters and schedules (read with their `version`, change, send back), uploading a photo, pages (list, files, save, remove), `Ask first`, `Undo`, and what to do when refused. It works with no copy of the repo. Agents that load skills by themselves get it from its description; others through `AGENTS.md`.
- `tvbox-schedule` stays for changing tvBox, and points to `tvbox-use` for using one. `sign.js` and `page-copy.js` run from a copy of the repo and aren't installed on the box. The espresso skills lose every key step, and changing a coffee moves from a script pasted into the guide to `scheduler/sign.js`, a small command around `store.js` with the same arguments, so any agent with a copy of the repo keeps the two-phones rules.

## Testing

- `pages.test.js`: making, saving, removing, limits, versions, putting back, removed pages, keys deleted, the own-address rule on the pages server. `createPages` is loaded as now, with a new `now` option; the tests use real temporary folders, so hard links are real, and call `forget()` with the clock moved. A rename that fails is a fake `rename` passed in `options`. "A card that won't take a version" is a file where `.versions` should be.
- `website.test.js`: the own-address rule (through the listening server, as for `a hosted page's upload is refused`), the page routes, and the Pages section's HTML from the page's own functions. One test starts the real `startWebsite` and sees `.keys.json` go. `http.request` sets `Host`. The refresh scenarios keep their tests.
- `espresso.test.js`: the two phone-app scenarios run `grind.html`'s own script, as now. `page-copy.test.js`: without keys. `store.js` and `page-copy.js` stop treating every 403 as a wrong key, and show the box's reason.
- `agents.test.js` (new): reads `AGENTS.md` and the guide, and sends each `/api/` address named to a listening website on a temporary folder with `{}`, checking none is 404. That's why a missing name or version is 400.
- Tests of removed scenarios go with them.
- **Rehearsal:** the Pages and espresso sections of `inside.sh` lose their keys, and gain: a page put back shows its old file; another site's `Origin` is refused by the real website; `.keys.json` left by an older box is gone after setup.

## Risks / Trade-offs

- [Any guest on the Wi‑Fi can change or remove a sign] → versions and 30 days of removed pages; the README says to keep the box off a customers' network.
- [Someone changes a page eleven times to push out the good version] → they could as easily change what's on the TV; backups with `page-copy.js save` stay in the guide.
- [Hard links share a file between a page and its versions] → nothing writes in place; a test changes a page put back and checks the version.
- [An agent misreads the guide and changes the wrong thing] → `Ask first`, a look before each change, `Undo` for pages, and filters refused when their `version` is old.
- [The guide drifts from the box] → `agents.test.js` checks its addresses on every test run.
- [The box's clock is wrong until the network sets it] → a version made then may show an odd time, but keeps its place in the order.

- [The box was off for a month, starts with an old clock, and a page is removed before the network sets it] → that page may go at the next daily check. Accepted: it needs all three at once.

## Getting it onto the box

- Setup is run on each box (`ssh -t ndipatri@10.0.0.25 'cd ~/tvBox && git pull && sudo bash scheduler/setup.sh'`, the user types the password). Check the status line, that the log has no `Pages:` error, and that `~/video-scheduler/pages/.keys.json` is gone.
- **tvbox, after that:** save a backup, put `pages/espresso-station/` on the page `mochi-cafe`, change the grind from a real iPhone, in Safari and from the home screen, with nothing set up, see it on the TV, then put the earlier version back from the website.
- **On the user's Mac:** once that works, delete `~/tvbox-keys/`, after asking.
- **Going back:** the older software finds no keys, so it can show pages but not change them. `node /opt/tvbox/pages.js new-key <page>` there makes one.

## Design review

Reviewed once by an independent reviewer (read-only, against the code), before tasks. Settled:

- **BLOCKING, fixed:** a new file missing from `setup.sh`'s list would have stopped the player (the rule now lives in `pages.js`); the guide's test couldn't pass for addresses that need a name (now 400, and tested through the listening website).
- **WARNING, fixed:** framing the phone app; `no-referrer` and `Origin: null`; where the rule runs; two requirements at odds over a missing `Origin`; removing or putting back when the page can't be kept; `.new-*` folders left behind; who runs the daily check; clocks going back; when a page counts as removed; versions filling the card; the Purposes of two specs still naming keys (a task).
- **SUGGESTION, taken:** 403s show the box's reason, `.localdomain`, eleven versions stated, a new page's first files in the guide. **Not taken:** the same rule for reading (a non-goal, as today).
