# hosted-pages Specification

## Purpose
Lets the box host small web pages of its own, each a named folder of files that anyone on the Wi‑Fi can view and change, so a page can keep its own data on the box, with earlier versions kept so a mistake can be undone.

## Requirements

### Requirement: The box serves a page's files
The box SHALL serve each page's files on port 8090 at `/<page>/<path>`, with `index.html` for `/<page>/` (and `/<page>` sent there), a type from the file's extension, and no caching. Anyone on the Wi‑Fi SHALL be able to read them. The pages server SHALL serve nothing else, and SHALL let no other site write to it: no `Access-Control-` headers, and 405 for `OPTIONS`.

#### Scenario: a page's files are served
- **GIVEN** the page `cafe` with `index.html` and `photos/beans.jpg`
- **WHEN** the pages server is asked for `/cafe/` and then `/cafe/photos/beans.jpg`
- **THEN** it answers 200 with `index.html` as `text/html`, then the picture as `image/jpeg`, both with `Cache-Control: no-store`

#### Scenario: a page's address without its last slash is sent to it
- **GIVEN** the page `cafe` with `index.html`
- **WHEN** the pages server is asked for `/cafe`
- **THEN** it answers 301 to `/cafe/`

#### Scenario: no other site may write to a page
- **GIVEN** the page `cafe`
- **WHEN** the pages server is sent `OPTIONS /cafe/cafe.json` with `Origin: http://example.com`
- **THEN** it answers 405, with no `Access-Control-` header

#### Scenario: a file a page doesn't have is not found
- **GIVEN** the page `cafe` with only `index.html`
- **WHEN** the pages server is asked for `/cafe/menu.html`, and then for `/bakery/`
- **THEN** it answers 404 with `Not found.` both times

#### Scenario: the pages server doesn't answer for the box
- **WHEN** the pages server is asked for `/api/status`
- **THEN** it answers 404 with `Not found.`

### Requirement: A page's files stay inside the page
A save or removal's path SHALL be refused with 400 `Bad file name.`, before any body is read, when any part of it is empty, starts with a dot, or holds a backslash or a character outside letters, digits, `-`, `_` and `.`, or when it is deeper than 5 folders or longer than 200 characters.

#### Scenario: a path out of the page is refused
- **GIVEN** the page `cafe`
- **WHEN** the pages server is sent `PUT` with the raw request paths `/cafe/../filters.json`, `/cafe/%2E%2E/filters.json`, `/cafe/.hidden`, `/cafe/a//b.txt` and `/cafe/a%5Cb.txt`
- **THEN** each answers 400 with `Bad file name.`
- **AND** no file is added or changed anywhere under `~/video-scheduler/`

### Requirement: A page lists its files
`GET /<page>/.files` on the pages server SHALL answer, with no key, the page's files as a list of `{ path, bytes }` in path order, so a page can see what it holds.

#### Scenario: a page's files are listed
- **GIVEN** the page `cafe` with `index.html` (300 bytes) and `photos/beans.jpg` (1,000 bytes)
- **WHEN** the pages server is asked for `/cafe/.files`
- **THEN** it answers `[{ "path": "index.html", "bytes": 300 }, { "path": "photos/beans.jpg", "bytes": 1000 }]`

### Requirement: A page's files stay within the card's room
A save SHALL be refused, before its body is read, when the file is over 20 MB, or when it would leave less than 2 GB free on the SD card.

#### Scenario: a file over 20 MB is refused
- **GIVEN** the page `cafe` and 20 GB free
- **WHEN** the pages server is sent `PUT /cafe/big.jpg` of 20 MB and one byte
- **THEN** it answers 413 with `Too big: one file on a page can be at most 20 MB.`
- **AND** nothing is added to the page

#### Scenario: a save that would leave under 2 GB free is refused
- **GIVEN** the page `cafe` and 2 GB and 1 MB free
- **WHEN** the pages server is sent `PUT /cafe/beans.jpg` of 5 MB
- **THEN** it answers 507 with `Not enough room on the box for beans.jpg: 2 GB must stay free.`
- **AND** nothing is added to the page

### Requirement: A hosted page can't show the box's website in itself
The box's website SHALL send its page with `X-Frame-Options: DENY`, so a hosted page can't put it in a frame and have someone tap a button on the box without knowing.

#### Scenario: the box's website can't be framed
- **WHEN** the website is asked for `/`
- **THEN** the answer carries `X-Frame-Options: DENY`

### Requirement: A hosted page can't change the box
The box's website SHALL refuse, with 403 `Pages on the box can't change the box.`, any request other than `GET` or `HEAD` that carries an `Origin` header whose port is not the website's own, `null` included, uploads included. A request with no `Origin` (curl, an agent) SHALL NOT be refused for this.

#### Scenario: a hosted page's request to the box is refused
- **GIVEN** a box named `tvbox`
- **WHEN** the website is sent `POST /api/filters` with `Origin: http://tvbox.local:8090`, then with `Origin: http://10.0.0.25:8090`, then with `Origin: null`
- **THEN** it answers 403 with `Pages on the box can't change the box.` each time, and the playlists are unchanged

#### Scenario: a hosted page's upload is refused
- **GIVEN** the box's website listening
- **WHEN** it is sent `POST /api/uploads?name=a.jpg` with `Origin: http://10.0.0.25:8090`
- **THEN** it answers 403 with `Pages on the box can't change the box.`, and nothing is added to `photos/`

#### Scenario: the box's own page and curl still change the box
- **GIVEN** a box named `tvbox`
- **WHEN** the website is sent `POST /api/schedule` with `Host: tvbox.local`, once with `Origin: http://tvbox.local` and once with no `Origin`
- **THEN** it answers 200 both times

### Requirement: The website lists pages and removes them
`GET /api/pages` SHALL list each page's name, address by name, address by the box's current IP (none when it has no IP), and total bytes, in name order. `POST /api/pages/remove` with `{ name }` SHALL remove the page, and the log SHALL say `Pages: removed <name>`. A request with no name SHALL be answered 400 `Bad request.`

#### Scenario: the website lists the box's pages
- **GIVEN** a box named `tvbox` at `10.0.0.25`, with the pages `cafe` (1,300 bytes) and `bakery` (empty)
- **WHEN** the website is asked for `GET /api/pages`
- **THEN** it answers `bakery` (`http://tvbox.local:8090/bakery/`, `http://10.0.0.25:8090/bakery/`, 0 bytes), then `cafe` (`http://tvbox.local:8090/cafe/`, `http://10.0.0.25:8090/cafe/`, 1,300 bytes)

#### Scenario: the website removes a page
- **GIVEN** the page `cafe` with files
- **WHEN** the website is sent `POST /api/pages/remove` with `{ "name": "cafe" }`
- **THEN** `~/video-scheduler/pages/cafe/` is gone, cafe isn't listed, and the log says `Pages: removed cafe`
- **AND** a save to it is refused with 404 `Not found.`

#### Scenario: a removal that names no page is refused
- **WHEN** the website is sent `POST /api/pages/remove` and `POST /api/pages/restore` with `{}`
- **THEN** it answers 400 with `Bad request.` both times

### Requirement: A page is made with a name
`POST /api/pages` with `{ name }` SHALL make an empty page of that name and answer with its name, its address by name, its address by the box's current IP, and as `filter` the name of the playlist that shows it. A name SHALL be 1 to 40 lowercase letters, digits and dashes, starting with a letter or digit. The log SHALL say `Pages: made <name>`.

#### Scenario: making a page gives its addresses
- **GIVEN** a box named `tvbox` at `10.0.0.25`, with no pages
- **WHEN** the website is sent `POST /api/pages` with `{ "name": "cafe" }`
- **THEN** it answers 201 with exactly the name `cafe`, the address `http://tvbox.local:8090/cafe/`, the IP address `http://10.0.0.25:8090/cafe/` and the playlist `Cafe`
- **AND** `~/video-scheduler/pages/cafe/` exists and is empty, and the log says `Pages: made cafe`

#### Scenario: a page name already in use is refused
- **GIVEN** the page `cafe` with `index.html`
- **WHEN** the website is sent `POST /api/pages` with `{ "name": "cafe" }`
- **THEN** it answers 409 with `There's already a page called cafe.`
- **AND** cafe's files are unchanged

#### Scenario: a bad page name is refused
- **WHEN** the website is sent `POST /api/pages` with `{ "name": "Cafe Sign!" }`
- **THEN** it answers 400 with `A page name is 1 to 40 lowercase letters, digits and dashes.`
- **AND** nothing is added to `~/video-scheduler/pages/`

### Requirement: Anyone on the Wi‑Fi writes a page's files
`PUT /<page>/<path>` on the pages server SHALL save the body as that file, making folders as needed and replacing any file there whole, never leaving half a file.

#### Scenario: a file is saved to a page
- **GIVEN** the page `cafe`
- **WHEN** the pages server is sent `PUT /cafe/photos/beans.jpg` with 1,000 bytes and nothing else to say who sent it
- **THEN** it answers 200, and `~/video-scheduler/pages/cafe/photos/beans.jpg` holds exactly those bytes

#### Scenario: a save that stops partway leaves the old file
- **GIVEN** the page `cafe` with `cafe.json` holding `{"title":"Mochi"}`
- **WHEN** a `PUT /cafe/cafe.json` of 500 bytes stops after 200
- **THEN** `cafe.json` still holds `{"title":"Mochi"}` and no other file is left in the page

### Requirement: Anyone on the Wi‑Fi removes a page's files
`DELETE /<page>/<path>` on the pages server SHALL remove that file, and any folder inside the page it leaves empty, never the page's own folder.

#### Scenario: a file is removed from a page
- **GIVEN** the page `cafe` with `photos/beans.jpg` as its only file
- **WHEN** the pages server is sent `DELETE /cafe/photos/beans.jpg`
- **THEN** it answers 200, and neither the file nor the `photos` folder is left
- **AND** `~/video-scheduler/pages/cafe/` is still there

### Requirement: Only the box's own address changes a page
The pages server SHALL refuse a `PUT` or `DELETE`, with 403 `Open the box by its own address to change it.` and nothing changed, unless its `Host` is one of the box's own kinds of address, and its `Origin`, when it has one, is that same host and port. The box's own kinds of address are an IP address, `localhost`, a name with no dot, and a name ending in `.local`, `.lan`, `.localdomain`, `.home`, `.home.arpa` or `.internal`.

#### Scenario: a site made to look like the box can't change a page
- **GIVEN** the page `cafe` with `cafe.json`
- **WHEN** the pages server is sent `PUT /cafe/cafe.json` with `Host: evil.example.com:8090` and `Origin: http://evil.example.com:8090`
- **THEN** it answers 403 with `Open the box by its own address to change it.`, and `cafe.json` is unchanged

#### Scenario: another site can't change a page
- **GIVEN** the page `cafe` with `cafe.json`
- **WHEN** the pages server is sent `DELETE /cafe/cafe.json` with `Host: 10.0.0.25:8090`, once with `Origin: http://example.com` and once with `Origin: null`
- **THEN** it answers 403 with `Open the box by its own address to change it.` both times, and `cafe.json` is still there

#### Scenario: a page and an agent change a page by the box's address
- **GIVEN** the page `cafe`
- **WHEN** the pages server is sent `PUT /cafe/cafe.json` with `Host: 10.0.0.25:8090` and `Origin: http://10.0.0.25:8090`, then with `Host: tvbox.local:8090` and no `Origin`
- **THEN** it answers 200 both times

### Requirement: The box keeps a page's earlier versions
Before the first change to a page after five minutes without one, the box SHALL keep the page as it is, named by the box's time then (`2026-12-22-11-01-17`, with `-2` and so on so that each comes after the last). A page with no files SHALL NOT be kept. It SHALL keep each page's ten newest, and one just made or put back, and SHALL NOT serve them as pages. When one can't be kept, the log SHALL say so and the save or file removal SHALL go ahead.

#### Scenario: a page is kept before it changes
- **GIVEN** the page `cafe`, unchanged for an hour, with `cafe.json` holding `{"title":"Mochi"}`
- **WHEN** `cafe.json` is saved as `{"title":"Harbor"}` at 11:01:17 AM on December 22, 2026
- **THEN** cafe has one version, `2026-12-22-11-01-17`, whose `cafe.json` holds `{"title":"Mochi"}`

#### Scenario: changes close together make one version
- **GIVEN** the page `cafe`, unchanged for an hour
- **WHEN** a photo is saved at 11:01 AM, `beans.json` at 11:04 AM and an old photo removed at 11:08 AM
- **THEN** cafe has one version, the page as it was before 11:01 AM

#### Scenario: a change after five quiet minutes makes another version
- **GIVEN** the page `cafe`, last changed at 11:01 AM
- **WHEN** `cafe.json` is saved at 11:07 AM
- **THEN** cafe has a version named for 11:07 AM, holding the page as it was after 11:01 AM

#### Scenario: only the ten newest versions are kept
- **GIVEN** the page `cafe` with ten versions, unchanged for an hour
- **WHEN** `cafe.json` is saved
- **THEN** cafe has ten versions, and its oldest is gone

#### Scenario: a version made after the clock goes back is still the newest
- **GIVEN** the page `cafe` with the version `2026-11-01-01-50-00` and unchanged since
- **WHEN** `cafe.json` is saved at 1:10 AM that night, after the clocks went back
- **THEN** cafe's newest version is `2026-11-01-01-50-00-2`, the page as it was before that save

#### Scenario: a page's versions can't be opened as a page
- **GIVEN** the page `cafe` with a version
- **WHEN** the pages server is asked for `/.versions/cafe/` and for `/cafe/.versions/`
- **THEN** it answers 404 with `Not found.` both times, and `/cafe/.files` lists no file of the version

#### Scenario: a page that can't be kept is still changed
- **GIVEN** the page `cafe`, unchanged for an hour, and a card that won't take a version
- **WHEN** `cafe.json` is saved
- **THEN** it answers 200, the file is saved, and the log has a line starting `WARNING: Pages: couldn't keep the earlier cafe: `

### Requirement: A page's earlier versions are listed
`GET /api/pages/versions?name=<page>` SHALL list a page's versions, newest first, as `{ version, bytes }`, and an empty list for a page without any. With no name it SHALL answer 400 `Bad request.`

#### Scenario: a page's versions are listed newest first
- **GIVEN** the page `cafe` with the versions `2026-12-20-09-30-00` (300 bytes) and `2026-12-22-11-01-17` (1,300 bytes), and the page `bakery` with none
- **WHEN** the website is asked for the versions of `cafe`, then of `bakery`
- **THEN** it answers `2026-12-22-11-01-17` with 1,300 bytes, then `2026-12-20-09-30-00` with 300, and then an empty list for `bakery`

### Requirement: An earlier version of a page is put back
`POST /api/pages/restore` with `{ name, version }` SHALL make the page exactly that version, first keeping the page as it is as a version, and answer `Put <name> back to <version>.` The log SHALL say `Pages: put <name> back to <version>`. A version it doesn't have SHALL be answered 404 `Not found.`, and a request with no name or version 400 `Bad request.`, changing nothing.

#### Scenario: an earlier version is put back
- **GIVEN** the page `cafe` whose version `2026-12-22-11-01-17` has `cafe.json` holding `{"title":"Mochi"}`, and which now has `cafe.json` holding `{"title":"Harbor"}` and a new `photos/bag.jpg`
- **WHEN** the website is sent `POST /api/pages/restore` with `{ "name": "cafe", "version": "2026-12-22-11-01-17" }`
- **THEN** cafe has only `cafe.json`, holding `{"title":"Mochi"}`, and any website showing the page is due a new picture as after a save
- **AND** the version just put back is still listed

#### Scenario: putting a version back can be undone
- **GIVEN** the page `cafe`, changed a minute ago and then put back to an earlier version
- **WHEN** its versions are listed and the newest is put back
- **THEN** cafe is exactly as it was before the first was put back

#### Scenario: changing a page put back leaves its version as it was
- **GIVEN** the page `cafe` put back to a version whose `cafe.json` holds `{"title":"Mochi"}`
- **WHEN** `cafe.json` is saved as `{"title":"Harbor"}`
- **THEN** that version's `cafe.json` still holds `{"title":"Mochi"}`

#### Scenario: a version that isn't there is refused
- **GIVEN** the page `cafe` with one version
- **WHEN** the website is sent `POST /api/pages/restore` for `cafe` with the version `2020-01-01-00-00-00`, and then `../bakery`
- **THEN** it answers 404 with `Not found.` both times, and cafe is unchanged

### Requirement: A page is never lost by removing it or putting one back
When the page as it is can't be kept first, or the version can't be put in its place, the box SHALL answer a removal or a putting back with 500 `The box couldn't keep <name> as it is, so nothing was changed.`, log why, and leave the page as it was.

#### Scenario: a page that can't be kept isn't removed
- **GIVEN** the page `cafe` with `index.html`, and a card that won't take a version
- **WHEN** the website is sent `POST /api/pages/remove` with `{ "name": "cafe" }`
- **THEN** it answers 500 with `The box couldn't keep cafe as it is, so nothing was changed.`, and `index.html` is still there

#### Scenario: a page is left as it was when a version can't take its place
- **GIVEN** the page `cafe` with a version, and a card that fails when that version is moved into place
- **WHEN** the website is sent `POST /api/pages/restore` for that version
- **THEN** it answers 500, and cafe has exactly the files it had

### Requirement: Earlier versions make way when the card is short of room
When a page's file or an upload arrives and would be refused only for want of room, and deleting earlier versions would make enough, the box SHALL delete the oldest, whichever page's they are, until there is, and log which pages they were from. It SHALL leave versions that would free nothing, and take a removed page's newest only after the rest. When it wouldn't be enough, it SHALL delete none and refuse as before.

#### Scenario: an old version makes way for a new file
- **GIVEN** two versions of 5 MB each that nothing else uses, and 2 GB and 1 MB free
- **WHEN** `PUT /cafe/beans.jpg` of 4 MB is sent
- **THEN** it answers 200, the older version is gone and the newer is still there

#### Scenario: a removed page is the last to make way
- **GIVEN** the page `bakery` removed on December 20 with 5 MB, and a version of `cafe` from December 21 holding 5 MB nothing else uses, and 2 GB and 1 MB free
- **WHEN** `PUT /cafe/beans.jpg` of 4 MB is sent
- **THEN** it answers 200, cafe's version is gone, and bakery can still be brought back

#### Scenario: asking whether uploads fit removes nothing
- **GIVEN** a version of 5 MB that nothing else uses, and 2 GB and 1 MB free
- **WHEN** the website is asked whether an upload of 4 MB fits, with `POST /api/uploads/check`
- **THEN** it answers `Ready to add 1 file.`, and the version is still there

#### Scenario: no version is lost to a file that won't fit anyway
- **GIVEN** a version of 5 MB that nothing else uses, and 2 GB and 1 MB free
- **WHEN** `PUT /cafe/beans.jpg` of 15 MB is sent
- **THEN** it answers 507 with `Not enough room on the box for beans.jpg: 2 GB must stay free.`, and the version is still there

### Requirement: Another site can't show a page in itself
The pages server SHALL send every page's files with `X-Frame-Options: SAMEORIGIN`, so another site can't put a page in a frame and have someone tap Save in it without knowing.

#### Scenario: a page can't be framed by another site
- **GIVEN** the page `cafe` with `index.html`
- **WHEN** the pages server is asked for `/cafe/`
- **THEN** the answer carries `X-Frame-Options: SAMEORIGIN`

### Requirement: A removed page can be brought back
Removing a page SHALL keep it as a version, and `GET /api/pages/removed` SHALL list the pages removed in the last 30 days that aren't on the box now, as `{ name, version }` with the newest version of each. Putting that version back SHALL bring the page back. A page removed more than 30 days ago SHALL lose its versions, checked when the player starts and once a day.

#### Scenario: a removed page is brought back
- **GIVEN** the page `cafe` with `index.html` and `photos/beans.jpg`
- **WHEN** it is removed, then the version `GET /api/pages/removed` gives for `cafe` is put back
- **THEN** cafe is listed again with both files, byte for byte, and is no longer among the removed

#### Scenario: a removed page is gone after 30 days
- **GIVEN** the page `cafe` removed on December 22, 2026 at noon, and the page `bakery` with a version just as old
- **WHEN** the box checks on January 20, 2027 at noon, and again on January 22, 2027 at noon
- **THEN** cafe can still be brought back after the first check, and not after the second
- **AND** bakery's version is still there

#### Scenario: a page made again under a removed name starts empty
- **GIVEN** the page `cafe`, removed today
- **WHEN** a page `cafe` is made
- **THEN** it has no files, it isn't among the removed, and its versions list still has the removed one

### Requirement: Keys kept before are deleted
When the player starts, the box SHALL delete the keys that earlier software kept for its pages, and leave every page's files as they are.

#### Scenario: an updated box forgets its pages' keys
- **GIVEN** `~/video-scheduler/pages/` with the page `cafe` and a `.keys.json` holding its key's hash
- **WHEN** the website starts, as it does with the player
- **THEN** `.keys.json` is gone, cafe's files are unchanged, and a save to it is taken

### Requirement: Making a page makes its playlist, off
Making a page SHALL add a playlist of the box's own that shows it by its address by name, refreshed every 60 minutes, all day from 01-01 to 12-31. It SHALL be first in the list and turned off. With `hideAddressCode` true, the playlist SHALL hide the box's QR code while the page shows. The log SHALL say `Pages: made the playlist <playlist> for <page>, off.` The rest of the list SHALL stay as it was.

#### Scenario: making a page makes its playlist, turned off
- **GIVEN** a box named `tvbox` with the playlist Late, and Christmas from GitHub
- **WHEN** the page `mochi-cafe` is made
- **THEN** the playlists are Mochi Cafe, Late, Christmas, and Mochi Cafe is off
- **AND** it shows `http://tvbox.local:8090/mochi-cafe/`, refreshed every 60 minutes, from 01-01 to 12-31 with no times
- **AND** the log says `Pages: made the playlist Mochi Cafe for mochi-cafe, off.`

#### Scenario: a new page's playlist turned on plays all day
- **GIVEN** the page `mochi-cafe` just made, and Christmas from GitHub, on every December evening
- **WHEN** Mochi Cafe is turned on
- **THEN** it is what is scheduled at 3 AM on February 29, 2028, and at 8 PM on December 25, 2026
- **AND** before it was turned on, nothing was scheduled at the first and Christmas was at the second

#### Scenario: a page made to hide the box's QR code
- **WHEN** a page is made with `{ "name": "cafe", "hideAddressCode": true }`
- **THEN** its playlist hides the box's QR code while the page shows
- **AND** with `"hideAddressCode": "yes"` it answers 400 and makes no page and no playlist

### Requirement: A page's playlist gets a name that is free
The playlist's name SHALL be the page's with a capital on each word and spaces for the dashes, cut to fit 30 characters. When a playlist has that name, or it is one the box keeps for itself, it SHALL have ` page` after it, then ` page 2` and up.

#### Scenario: a page's playlist takes a name that is free
- **GIVEN** the box's own playlist `Cafe`, and Christmas from GitHub
- **WHEN** the pages `cafe`, `christmas`, `black` and one of 40 letters are made
- **THEN** their playlists are `Cafe page`, `Christmas page`, `Black page` and one of 30 characters or fewer, and all are usable

### Requirement: A page with a playlist gets no second one
When a playlist the box can use already shows the page, making it SHALL add none, change none, and answer with that playlist's name.

#### Scenario: a page made again keeps the playlist it had
- **GIVEN** the page `cafe`, whose playlist was renamed `Coffee` and given hours, then removed
- **WHEN** the page `cafe` is made again
- **THEN** the playlists are as they were, and the answer's `filter` is `Coffee`

### Requirement: A page is made even when its playlist can't be
When `filters.json` is there but can't be read as a list of playlists, or the playlist can't be saved, the page SHALL still be made. The answer SHALL have no `filter`, the log SHALL say why, and `filters.json` SHALL be left as it is. A playlist in the list that the box can't use SHALL NOT stop a new one being added, and SHALL be left as it is.

#### Scenario: a page is made while the playlists can't be read
- **GIVEN** a `filters.json` that isn't JSON
- **WHEN** the page `cafe` is made
- **THEN** it answers 201 with no `filter`, `filters.json` is unchanged, and the log has a warning naming `cafe`

#### Scenario: a playlist the box can't use doesn't stop a page's playlist
- **GIVEN** `filters.json` with a playlist that has a bad time, then Late
- **WHEN** the page `cafe` is made
- **THEN** `filters.json` has Cafe, then the two others exactly as they were

### Requirement: A save can be only to the file as it was read
A page's file SHALL be served with an `ETag` that is different after every save. A `PUT` or `DELETE` with `If-Match` SHALL be done only when the file still has that `ETag`, and a `PUT` with `If-None-Match: *` only when there is no such file. Otherwise the pages server SHALL answer 412 and change nothing. Without either, a save SHALL go on as before.

#### Scenario: a save is refused when the file changed since it was read
- **GIVEN** the page `menu`, whose `index.html` was read and has been saved by someone else since
- **WHEN** it is saved, or removed, with `If-Match` and the `ETag` that was read
- **THEN** it answers 412 with `index.html changed since you read it. Nothing was done: read it again.`, and the file is as the other person saved it

#### Scenario: a new file is not saved over one somebody just made
- **WHEN** `a.html` is saved twice with `If-None-Match: *`
- **THEN** the first is saved, and the second answers 412

#### Scenario: a change while a save is arriving is not lost
- **GIVEN** a save with `If-Match` that has only partly arrived
- **WHEN** someone else saves the file, then the rest arrives
- **THEN** the first answers 412, the file is as the other person saved it, and nothing else is left in the page

### Requirement: A value in a page's data file is changed in one step
`POST /api/pages/change` on the website SHALL take a page's `name`, a JSON `file` on it and `changes`, each with `at` (the names on the way to a value), `was` (what is there, or left out when nothing is) and `now` (its new value, or left out to only check `was`). When every value is what `was` says, the box SHALL save them all with nothing else in the file changed, keeping the page's earlier version as for any save. Otherwise it SHALL answer 409, say what is there now, and change nothing.

#### Scenario: a value in a page's data is changed
- **GIVEN** the page `sign` with `beans.json` holding the decaf "Colombian" with grind 6.5 and a regular
- **WHEN** `decaf.grind` is changed from 6.5 to 7
- **THEN** it answers `Changed decaf.grind to 7 in beans.json.`, only that value is different, and the version kept has 6.5

#### Scenario: a value someone else changed is left alone
- **GIVEN** `decaf.grind` is 8 by now
- **WHEN** it is changed from 6.5 to 7, along with `decaf.notes`
- **THEN** it answers 409 saying `decaf.grind` is 8 now, not 6.5, and `beans.json` is as it was

#### Scenario: a change can't land on another thing that took its place
- **GIVEN** the decaf is now "Sumatra", with grind 6.5
- **WHEN** `decaf.grind` is changed from 6.5 to 7 with `decaf.name` checked to be "Colombian"
- **THEN** it answers 409, and nothing is changed

#### Scenario: a value that wasn't there is added
- **GIVEN** a decaf with no `notes`
- **WHEN** `decaf.notes` is changed to "berry" with no `was`
- **THEN** it is added; and the same again answers 409

#### Scenario: nothing else in the file is changed
- **GIVEN** JSON files with a number too long or too large to be read and written the same, and one that would be over 1 MB once saved
- **WHEN** another value in each is changed
- **THEN** each is refused, and the file is as it was

### Requirement: A page's data takes only plain values in a file it can read
`POST /api/pages/change` SHALL take only text, numbers, true and false as values (and null for `was`), each value once, and SHALL refuse a file that isn't JSON or is over 1 MB.

#### Scenario: a change that makes no sense is refused
- **WHEN** a change names a missing page or file, a file that isn't JSON or is over 1 MB, a path out of the page, a way with `__proto__` or through a value that isn't there, a value that is a list, or nothing to change
- **THEN** each is refused with a reason, and nothing is changed

### Requirement: A page says what it is about
`GET /api/pages` SHALL give, as `about`, the `<meta name="description">` in the first 16 KB of a page's `index.html`: on one line, without control characters, and cut at 160 characters. A page without one, or with an empty one, SHALL have no `about`.

#### Scenario: a page's description is listed with it
- **GIVEN** the page `menu`, whose `index.html` has `<meta name="description" content="Today's soups &amp; prices.">`
- **WHEN** the pages are listed
- **THEN** its `about` is `Today's soups & prices.`

#### Scenario: a description is found however it is written
- **WHEN** the attributes are in the other order, in capitals, in single quotes, or on several lines
- **THEN** the description is the same
- **AND** one inside an HTML comment, a script or a template, or for another `name`, isn't used

#### Scenario: a long description is cut
- **WHEN** a description has several lines, control characters and over 160 characters
- **THEN** `about` is one line of 160 characters ending in `…`

#### Scenario: the log says when the pages can't be listed
- **GIVEN** the pages' folder can't be read
- **WHEN** the pages are listed
- **THEN** there are none, and the log says why

#### Scenario: a page that says nothing has no description
- **WHEN** a page has no `index.html`, or one with no description or an empty one
- **THEN** it is listed without `about`

### Requirement: The website gives a page's text files
`GET /api/pages/read?name=<page>` SHALL answer the page's files as `{ files: [{ path, bytes }] }`, and with `&file=<path>` one file's text, unchanged, as `{ path, text }`. It SHALL refuse a page or file that isn't there, a bad file name, a file over 48 KB, and one that isn't text.

#### Scenario: the website lists a page's files and reads one
- **GIVEN** the page `menu` with `index.html` and `data/soup.json`
- **WHEN** the website is asked to read `menu`, then `data/soup.json` on it
- **THEN** it gives both paths with their sizes, then the exact text of that file

#### Scenario: a file that can't be read as text is refused
- **GIVEN** the page `menu` with a photo and a file just over 48 KB
- **WHEN** the website is asked for each, for a file that isn't there, for `../filters.json`, and for a page that isn't there
- **THEN** each is refused, saying why, and nothing outside the page is given

### Requirement: A page can start from a design
`POST /api/pages` SHALL also take `design`, one of those in `pages/designs.json`. The page SHALL then have the design's files, and its data files with every value empty, before anyone can open it. The playlist made for it SHALL take the box's QR code down when the design has a code of its own. Changing the design later SHALL NOT change a page made from it.

#### Scenario: a page starts from a design
- **GIVEN** a box with the design `espresso-station` and no pages
- **WHEN** the website is sent `POST /api/pages` with the name `harbor` and that design
- **THEN** `harbor` has the design's 8 files, a `beans.json` and a `cafe.json` with every part there and empty, and its playlist Harbor is off and takes the box's QR code down

#### Scenario: a design the box doesn't have is refused
- **WHEN** a page is made with the design `menu-board`
- **THEN** it answers 400 with `The box has no design called menu-board.`, and no page is made

#### Scenario: a page that can't be filled isn't left half made
- **GIVEN** a card with too little room for the design's files
- **WHEN** a page is made from it
- **THEN** it is refused, and there is no such page and no playlist for it

#### Scenario: a sign made from the design looks like a new one
- **GIVEN** `harbor`, just made from `espresso-station`
- **WHEN** the sign reads its two files
- **THEN** it shows the same stand-ins as a sign with neither file, and no error

### Requirement: A picture is put on a page
`POST /api/pages/picture` SHALL save a picture on a page: one sent to the chat, or a photo among the uploads. What it saves SHALL be a JPEG the box made itself, of at most 1600 pixels on its long side and no bigger than it was, with none of the notes in the file it came from, such as where it was taken. It SHALL NOT replace a file.

#### Scenario: an uploaded photo is put on a page
- **GIVEN** the page `harbor`, and the upload `photos/00001-bag.jpg`
- **WHEN** it is put on `harbor` as `photos/decaf-1.jpg`
- **THEN** the page has it there, made afresh at 1600 pixels at most, and the upload is as it was

#### Scenario: a picture never replaces a file
- **GIVEN** `harbor` with `photos/decaf-1.jpg`
- **WHEN** another picture is put there
- **THEN** it answers 409 with `There's already a photos/decaf-1.jpg on harbor. Give the picture a new name.`, and the file is as it was

#### Scenario: only a picture is put on a page
- **WHEN** a video among the uploads, a picture the box doesn't have, a file name that doesn't end in `.jpg`, or one out of the page's folder is given
- **THEN** each is refused with a reason, and nothing is saved

### Requirement: A page can be seen without the TV
`GET /api/pages/look` SHALL give a picture of a page the box hosts, at the TV's size and way up, without changing what the TV shows. It SHALL take only the name of a page, and one such picture at a time, apart from the ones for the TV. When the page doesn't load it SHALL say why, and give no picture.

#### Scenario: a page is pictured without the TV
- **GIVEN** the page `harbor`, a TV set to portrait, and Christmas playing
- **WHEN** a picture of `harbor` is asked for
- **THEN** the box pictures `harbor`'s own address at 1080 by 1920, answers with it, and Christmas goes on playing

#### Scenario: only the box's own pages are pictured
- **WHEN** a picture is asked of `https://example.com/`, or of a page the box doesn't have
- **THEN** it answers 404, and nothing is opened

#### Scenario: a page with nothing on it isn't pictured
- **GIVEN** the page `menu` with no `index.html`
- **WHEN** a picture of it is asked for
- **THEN** it answers 502 with why, and no picture, and nothing is left in the box's folder for them

#### Scenario: a second picture of a page waits its turn
- **GIVEN** a picture of a page being taken
- **WHEN** another is asked for
- **THEN** it answers 503 with `The box is busy with another picture of a page. Try again in a minute.`
