---
name: tvbox-use
description: Use a tvBox (the Raspberry Pi that runs a TV) over the home Wi-Fi - see what is on the TV, play something else for a while, change its schedule and playlists, add photos or videos, or change a page it hosts such as a sign, and undo a mistake. Use when someone wants something on their TV, sign or box changed, or asks what it is showing. Needs only curl, not a copy of the repo.
---

# Using a tvBox

Everything is plain HTTP on the same Wi‑Fi, with no password. Others may use it: look, change one thing, check.

## Find the box

Use the address the person gives. Otherwise try the usual name:

```bash
BOX=tvbox.local
curl -sS --max-time 5 http://$BOX/api/status
```

No answer? Ask the person for the address, such as `10.0.0.25`: the QR code in the TV's corner opens it on a phone (none while it's black), or it's in their router's list. Still nothing: it's off, or on another Wi‑Fi. More than one box? Ask which.

## Connect

To use MCP tools, the person runs this once in Claude Code and starts a new session:

```bash
claude mcp add --scope user --transport http tvbox http://10.0.0.25/mcp   # the box's own address
```

Then use its tools: `see_tv` first and after every change. Ask first, as below. The curl commands are for without them.

## See what's on

- `GET /api/status`: what is on now and why, in words. `black (nothing scheduled …)` is normal outside the schedule.
- `GET /api/tv`: a JPEG of what the box sends the TV. The `X-Turned` header says by how many degrees the picture is turned, so it may look sideways. 503 means no picture: with `black`, `error` says why the TV is dark; without, go by the status and log, and say so.
- `GET /api/choices`: the playlists to play. `GET /api/everything`: every video and photo. Look there before saying one isn't here.
- `GET /api/log`: the last lines of the box's log. Also `?lines=200` or `?containing=sync:`.
- `GET /api/box`: free space, last GitHub check, whether it needs an update.

```bash
curl -sS -o tv.jpg http://$BOX/api/tv
```

If the box follows a device's power, `status` says so when that device is off: the TV is then off on purpose.

## Play something now

```bash
curl -sS -X POST -d '{"filters":["Christmas"],"until":60}' http://$BOX/api/show   # 60 minutes
curl -sS -X POST -d '{}' http://$BOX/api/schedule                                 # back to the schedule
```

`filters` are playlists' names as `/api/choices` gives them, `items` single photos and videos from `/api/everything`; give either or both. `until` is minutes, `"schedule"` (until the schedule next changes) or `"cleared"` (until someone goes back to the schedule). `{"target":"black","until":60}` shows nothing. Give an end unless they want it to stay.

If something was already picked (`override` in the status), say you're replacing it. When yours ends the box goes back to the **schedule**, not to that pick. A pick hides the schedule until it ends: say so.

## Change the schedule

A **playlist** says what plays and when (`schedule`). It holds `items` (paths) and `websites`; what is in GitHub's `folders` and uploads after number `uploads_after` join by themselves, except `leave_out`. Where two overlap, the one higher in the list wins. Outside them all, the TV is black.

`GET /api/filters` answers `{ filters, github, off, version }`. To change it, send the whole `filters` list back with its `version`, changing only what was asked:

```bash
curl -sS http://$BOX/api/filters > filters.json      # keep this: it is also your undo
# edit "filters", then write { "filters": [...], "version": "..." } to new.json
curl -sS -X POST --data-binary @new.json http://$BOX/api/filters
```

- One of the box's own, on Fridays in December: `{"name":"Family","items":["photos/00001-beach.jpg"],"schedule":[{"from":"12-01","to":"12-31","weekdays":["fri"],"times":[{"start":"17:00","stop":"21:00"}]}]}`. No `times` is all day; an empty `schedule` plays only when picked. Put it **above** any playlist on at the same time, or it never shows.
- A web page: `"websites":[{"url":"https://example.com/","refreshMinutes":60,"showSeconds":30}]`, with or without `items`. It runs, silent, `showSeconds` (10 to 3600) each turn.
- Leave `github` and `edited` as they came on playlists that have them: those come from the shared repo.
- 409: someone else changed them: read again, redo.
- `POST /api/github-filters` with `{"name":"Christmas","on":false}` turns any playlist's schedule off on this box; `true` turns it on. Leave `off` and `was` as they came.

## TV settings

`GET` gives each. To change one, send only what changes:

- `POST /api/screen` `{"orientation":"landscape"}` or `portrait`
- `POST /api/flip` `{"orientation":"portrait","flipped":true}`, always both: an upside-down picture
- `POST /api/overlay` `{"show":true,"place":"Portland, OR"}`: time and weather
- `POST /api/address-code` `{"show":true,"onDark":false}`: the QR code
- `POST /api/tilt` `{"on":true,"closed":"portrait"}`, always with `on`: a tilt switch (`landscape` if it turns the wrong way)
- `POST /api/power` `{"on":true,"threshold":300}`: the TV follows a device; `GET` has its reading

## Photos and videos

```bash
curl -sS -X POST -H 'Content-Type: application/octet-stream' --data-binary @beach.jpg "http://$BOX/api/uploads?name=beach.jpg"
```

JPEG, PNG, MP4, MOV or M4V, up to 1 GB. For a big one, use `-T beach.mp4` in place of `--data-binary`. `GET /api/items` lists uploads. Put some in a playlist:

```bash
curl -sS -X POST -d '{"name":"Family","add":["photos/00001-beach.jpg"]}' http://$BOX/api/filters/items
```

`"remove"` takes them out. `POST /api/orientations` with `{"names":[…],"orientation":"portrait"}` (or `landscape`, `automatic`) sets which way the TV must face. An upload goes for good with `POST /api/uploads/remove` and `{"name":"00001-beach.jpg"}`.

## Pages

The box can host web pages, such as a sign, at `http://$BOX:8090/<page>/`. `GET /api/pages` lists them with their addresses and what each is `about`.

```bash
curl -sS http://$BOX:8090/menu/.files                                                   # what's on the page
curl -sS -D- http://$BOX:8090/menu/index.html -o index.html                             # read first: note its ETag
curl -sS -X PUT -H 'If-Match: "…"' --data-binary @index.html http://$BOX:8090/menu/index.html  # save: 412 if it changed
curl -sS -X DELETE http://$BOX:8090/menu/photos/old.jpg                                 # remove a file
curl -sS -X POST -d '{"name":"menu"}' http://$BOX/api/pages                             # make a new, empty page
curl -sS -X POST -d '{"name":"menu"}' http://$BOX/api/pages/remove                      # remove a page: ask first
```

- File names: letters, digits, `-`, `_` and `.`, in at most 5 folders, 20 MB each.
- Make a page fit the TV, often upright, 1080 × 1920. It runs on the TV, silent.
- Say what it is about near the top of `index.html`: `<meta name="description" content="…">`. Agents are told on connecting.
- A new page gets a playlist, `filter` in the answer: all day, first in the list, and off. Turn it on to show the page. Removing a page leaves its playlist: ask whether that goes too.
- **A page with `beans.json` is an espresso sign:** see the `espresso-station` guide, and any named after the page. To make one: `"design":"espresso-station"`.
- `POST /api/pages/video` `{"name":"menu","file":"photos/top.mp4","video":"christmas/village.mp4"}` puts a silent copy on a page; `GET` says how far it is.
- `GET /api/pages/look?name=menu`: a JPEG of a page, without the TV.
- **A word or number in JSON** has an easier way. If any `was` is wrong, nothing changes; without `now` it only checks:

```bash
curl -sS -X POST -d '{"name":"sign","file":"beans.json","changes":[{"at":["decaf","grind"],"was":6.5,"now":7},{"at":["decaf","name"],"was":"Colombian"}]}' http://$BOX/api/pages/change
```

- Anyone on the Wi‑Fi can see and change a page. Put nothing private on one, nor a page from someone the person doesn't trust: its script could change the others.

## Ask first

Tell the person exactly what would go, and wait for a yes, before you:

- remove a page, or most of the files on one;
- remove an upload;
- remove a playlist, or replace one that isn't yours to change;
- turn off a playlist from GitHub.

Do what they asked and no more. Say so if something is unexpected.

## Undo

**A page:** save the files you're about to change first. Putting those back is the surest undo, and the only one if the page had already changed in the five minutes before.

The box also keeps the page as it was before each change, the last ten times. Changes less than five minutes apart count as one, so a version can also undo what someone else did just before you: check its time.

```bash
curl -sS "http://$BOX/api/pages/versions?name=menu"      # newest first
curl -sS -X POST -d '{"name":"menu","version":"2026-12-22-11-01-17"}' http://$BOX/api/pages/restore
```

Each version is the page **as it was before** the change made at that time, so the newest undoes the last. Putting one back can be undone too. A page made in the last few minutes has none: only your saved copy can undo that.

A page removed in the last 30 days is in `GET /api/pages/removed`: put its version back in the same way.

**The schedule:** send the `filters` you saved before the change, with the `version` it has now. **What's playing:** `/api/schedule`. **An upload:** can't be undone.

## When it's refused

The answer is JSON with an `error` that says why, in words. Tell the person, and don't work around it.

- `Open the box by its own address to change it.`: use its number address or `<name>.local`, and send no `Origin` header.
- `Not enough room …`: ask what can go.
- `Not found.`: the page, version or address isn't there. If `/api/pages/versions` itself isn't, the box's software is older than this guide: its owner can update it (see the repo's README).
