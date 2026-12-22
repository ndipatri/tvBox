# hosted-pages Specification

## Purpose
Lets the box host small web pages of its own, each a named folder of files that anyone on the Wi‑Fi can view and change, so a page can keep its own data on the box, with earlier versions kept so a mistake can be undone.

## Requirements

### Requirement: A page is made with a name and a key
`POST /api/pages` with `{ name }` SHALL make an empty page of that name and answer with its address by name, its address by the box's current IP, and a new random key, given only this once. The box SHALL keep only a hash of the key. A name SHALL be 1 to 40 lowercase letters, digits and dashes, starting with a letter or digit. The log SHALL say `Pages: made <name>`.

#### Scenario: making a page gives its key once
- **GIVEN** a box named `tvbox` at `10.0.0.25`, with no pages
- **WHEN** the website is sent `POST /api/pages` with `{ "name": "cafe" }`
- **THEN** it answers 201 with name `cafe`, address `http://tvbox.local:8090/cafe/`, IP address `http://10.0.0.25:8090/cafe/`, and a key of at least 32 characters
- **AND** `~/video-scheduler/pages/cafe/` exists and is empty, no file under `~/video-scheduler/pages/` contains the key, and the log says `Pages: made cafe`

#### Scenario: a page name already in use is refused
- **GIVEN** the page `cafe`
- **WHEN** the website is sent `POST /api/pages` with `{ "name": "cafe" }`
- **THEN** it answers 409 with `There's already a page called cafe.`
- **AND** cafe's key and files are unchanged

#### Scenario: a bad page name is refused
- **WHEN** the website is sent `POST /api/pages` with `{ "name": "Cafe Sign!" }`
- **THEN** it answers 400 with `A page name is 1 to 40 lowercase letters, digits and dashes.`
- **AND** nothing is added to `~/video-scheduler/pages/`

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

### Requirement: A key holder writes a page's files
`PUT /<page>/<path>` on the pages server, with the page's key in `X-Page-Key`, SHALL save the body as that file, making folders as needed and replacing any file there whole, never leaving half a file. A missing or wrong key SHALL be refused with 403 and nothing changed.

#### Scenario: a key holder saves a file to a page
- **GIVEN** the page `cafe` and its key
- **WHEN** the pages server is sent `PUT /cafe/photos/beans.jpg` with that key and 1,000 bytes
- **THEN** it answers 200, and `~/video-scheduler/pages/cafe/photos/beans.jpg` holds exactly those bytes

#### Scenario: a save without the page's key is refused
- **GIVEN** the page `cafe` with `cafe.json` holding `{"title":"Mochi"}`
- **WHEN** the pages server is sent `PUT /cafe/cafe.json` with a wrong key, and then with none
- **THEN** it answers 403 with `That key can't change the page cafe.` both times
- **AND** `cafe.json` still holds `{"title":"Mochi"}`

#### Scenario: a save that stops partway leaves the old file
- **GIVEN** the page `cafe` with `cafe.json` holding `{"title":"Mochi"}`
- **WHEN** a key holder's `PUT /cafe/cafe.json` of 500 bytes stops after 200
- **THEN** `cafe.json` still holds `{"title":"Mochi"}` and no other file is left in the page

### Requirement: A page's files stay inside the page
A save or removal's path SHALL be refused with 400 `Bad file name.`, before any body is read, when any part of it is empty, starts with a dot, or holds a backslash or a character outside letters, digits, `-`, `_` and `.`, or when it is deeper than 5 folders or longer than 200 characters.

#### Scenario: a path out of the page is refused
- **GIVEN** the page `cafe` and its key
- **WHEN** a key holder sends `PUT` with the raw request paths `/cafe/../filters.json`, `/cafe/%2E%2E/filters.json`, `/cafe/.hidden`, `/cafe/a//b.txt` and `/cafe/a%5Cb.txt`
- **THEN** each answers 400 with `Bad file name.`
- **AND** no file is added or changed anywhere under `~/video-scheduler/`

### Requirement: A key holder removes a page's files
`DELETE /<page>/<path>` on the pages server, with the page's key, SHALL remove that file, and any folder inside the page it leaves empty, never the page's own folder. A missing or wrong key SHALL be refused as for a save.

#### Scenario: a key holder removes a file from a page
- **GIVEN** the page `cafe` with `photos/beans.jpg` as its only file, and its key
- **WHEN** the pages server is sent `DELETE /cafe/photos/beans.jpg` with that key
- **THEN** it answers 200, and neither the file nor the `photos` folder is left
- **AND** `~/video-scheduler/pages/cafe/` is still there, and the key still works

#### Scenario: a removal without the page's key is refused
- **GIVEN** the page `cafe` with `photos/beans.jpg`
- **WHEN** the pages server is sent `DELETE /cafe/photos/beans.jpg` with a wrong key
- **THEN** it answers 403 with `That key can't change the page cafe.`, and the file is still there

### Requirement: A page lists its files
`GET /<page>/.files` on the pages server SHALL answer, with no key, the page's files as a list of `{ path, bytes }` in path order, so a page can see what it holds.

#### Scenario: a page's files are listed
- **GIVEN** the page `cafe` with `index.html` (300 bytes) and `photos/beans.jpg` (1,000 bytes)
- **WHEN** the pages server is asked for `/cafe/.files`
- **THEN** it answers `[{ "path": "index.html", "bytes": 300 }, { "path": "photos/beans.jpg", "bytes": 1000 }]`

### Requirement: A page's files stay within the card's room
A save SHALL be refused, before its body is read, when the file is over 20 MB, or when it would leave less than 2 GB free on the SD card.

#### Scenario: a file over 20 MB is refused
- **GIVEN** the page `cafe`, its key, and 20 GB free
- **WHEN** a key holder sends `PUT /cafe/big.jpg` of 20 MB and one byte
- **THEN** it answers 413 with `Too big: one file on a page can be at most 20 MB.`
- **AND** nothing is added to the page

#### Scenario: a save that would leave under 2 GB free is refused
- **GIVEN** the page `cafe`, its key, and 2 GB and 1 MB free
- **WHEN** a key holder sends `PUT /cafe/beans.jpg` of 5 MB
- **THEN** it answers 507 with `Not enough room on the box for beans.jpg: 2 GB must stay free.`
- **AND** nothing is added to the page

### Requirement: A page's key can be replaced
`POST /api/pages/new-key` with `{ name, key }` SHALL give the page a new key, answered once, in exchange for its key now, which SHALL stop working, for a save already under way too. A wrong or missing key SHALL be refused with 403. The page's files SHALL be unchanged, and the log SHALL say `Pages: new key for <name>`.

#### Scenario: a new key replaces the old one
- **GIVEN** the page `cafe` with `cafe.json`, and its key
- **WHEN** the website is sent `POST /api/pages/new-key` with `{ "name": "cafe" }` and that key
- **THEN** it answers with a new key, `cafe.json` is unchanged, and the log says `Pages: new key for cafe`
- **AND** a save with the old key is refused with 403, and a save with the new key is taken

#### Scenario: a new key is refused without the page's key
- **GIVEN** the page `cafe` and its key
- **WHEN** the website is sent `POST /api/pages/new-key` with `{ "name": "cafe" }` and no key, and then a wrong one
- **THEN** it answers 403 with `That key can't change the page cafe.` both times, and the page's key still works

#### Scenario: a save under way when the key is replaced is refused
- **GIVEN** the page `cafe` with `cafe.json` holding `{"title":"Mochi"}`, and a save of `cafe.json` partly arrived
- **WHEN** the page is given a new key, and then the rest of the save arrives
- **THEN** the save answers 403, and `cafe.json` still holds `{"title":"Mochi"}`

### Requirement: A lost key is replaced on the box
Running `node /opt/tvbox/pages.js new-key <page>` on the box, as its user, SHALL give the page a new key without the old one, printing it once.

#### Scenario: a lost key is replaced on the box
- **GIVEN** the page `cafe`, whose key is lost
- **WHEN** `node pages.js new-key cafe` is run on the box
- **THEN** it prints `New key for cafe: ` and a key that saves to the page, and the old key no longer does

### Requirement: The website lists and removes pages
`GET /api/pages` SHALL list each page's name, address by name, address by the box's current IP (none when it has no IP), and total bytes, in name order. `POST /api/pages/remove` with `{ name, key }` SHALL remove the page's files and key, refusing a wrong or missing key with 403, and the log SHALL say `Pages: removed <name>`.

#### Scenario: the website lists the box's pages
- **GIVEN** a box named `tvbox` at `10.0.0.25`, with the pages `cafe` (1,300 bytes) and `bakery` (empty)
- **WHEN** the website is asked for `GET /api/pages`
- **THEN** it answers `bakery` (`http://tvbox.local:8090/bakery/`, `http://10.0.0.25:8090/bakery/`, 0 bytes), then `cafe` (`http://tvbox.local:8090/cafe/`, `http://10.0.0.25:8090/cafe/`, 1,300 bytes)

#### Scenario: the website removes a page
- **GIVEN** the page `cafe` with files, and its key
- **WHEN** the website is sent `POST /api/pages/remove` with `{ "name": "cafe" }` and that key
- **THEN** `~/video-scheduler/pages/cafe/` and its key are gone, and the log says `Pages: removed cafe`
- **AND** a save with the old key is refused with 404 `Not found.`

#### Scenario: a page isn't removed without its key
- **GIVEN** the page `cafe` with `index.html`
- **WHEN** the website is sent `POST /api/pages/remove` with `{ "name": "cafe" }` and no key, and then a wrong one
- **THEN** it answers 403 with `That key can't change the page cafe.` both times, and `index.html` is still there

### Requirement: The box's page shows its pages
The box's website page SHALL have a **Pages** section listing each page's IP address as a link (its name address when there's no IP) and its size (whole KB under 1 MB, rounded, at least 1 KB; else MB to one decimal), with **New key** (showing the new key once) and **Remove** for each, both asking for the page's key first, and `No pages on this box.` when there are none.

#### Scenario: the box's page lists its pages
- **GIVEN** the page `cafe` of 1,300 bytes on a box named `tvbox` at `10.0.0.25`
- **WHEN** the box's page loads its Pages section
- **THEN** it shows a link to `http://10.0.0.25:8090/cafe/`, `1 KB`, and the buttons New key and Remove

#### Scenario: the box's page says when there are no pages
- **GIVEN** no pages
- **WHEN** the box's page loads its Pages section
- **THEN** it shows `No pages on this box.`

### Requirement: A hosted page can't show the box's website in itself
The box's website SHALL send its pages with `X-Frame-Options: DENY`, so a hosted page can't put them in a frame and have someone tap a button on the box without knowing.

#### Scenario: the box's website can't be framed
- **WHEN** the website is asked for `/` and for `/advanced`
- **THEN** both answers carry `X-Frame-Options: DENY`

### Requirement: A hosted page can't change the box
The box's website SHALL refuse, with 403 `Pages on the box can't change the box.`, any request other than `GET` or `HEAD` that carries an `Origin` header whose port is not the website's own, `null` included, uploads included. A request with no `Origin` (curl, a skill) SHALL be taken as today.

#### Scenario: a hosted page's request to the box is refused
- **GIVEN** a box named `tvbox`
- **WHEN** the website is sent `POST /api/filters` with `Origin: http://tvbox.local:8090`, then with `Origin: http://10.0.0.25:8090`, then with `Origin: null`
- **THEN** it answers 403 with `Pages on the box can't change the box.` each time, and the filters are unchanged

#### Scenario: a hosted page's upload is refused
- **GIVEN** the box's website listening
- **WHEN** it is sent `POST /api/uploads?name=a.jpg` with `Origin: http://10.0.0.25:8090`
- **THEN** it answers 403 with `Pages on the box can't change the box.`, and nothing is added to `photos/`

#### Scenario: the box's own page and curl still change the box
- **GIVEN** a box named `tvbox`
- **WHEN** the website is sent `POST /api/schedule` with `Origin: http://tvbox.local`, and then with no `Origin`
- **THEN** it answers 200 both times
