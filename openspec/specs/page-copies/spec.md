# page-copies Specification

## Purpose
Copying a page the box hosts into a folder on another computer, as a backup, and putting a folder's files on a page, to restore one or to put a new page's files on a box.

## Requirements

### Requirement: A page is copied into a folder
`node scheduler/page-copy.js save <page address> <folder>` SHALL copy every file the page lists in `.files` into the folder, keeping their paths, and print `Copied N files from <page> to <folder>.` (`1 file` for one). It SHALL need no key. It SHALL write into a new folder only once every file has arrived, and SHALL refuse a folder that already exists, so a backup is never half-written or mixed with an older one.

#### Scenario: copying a page takes every file
- **GIVEN** the page `mochi-cafe` with `index.html`, `beans.json` and `photos/regular-2026-12-07.jpg`
- **WHEN** `page-copy.js save http://<box>:8090/mochi-cafe/ backup` runs with no key
- **THEN** `backup/` holds those three files, byte for byte, and it prints `Copied 3 files from mochi-cafe to backup.` and exits 0

#### Scenario: copying a page that isn't there says so
- **GIVEN** a box with no page `harbor`
- **WHEN** `page-copy.js save http://<box>:8090/harbor/ backup` runs
- **THEN** it prints `There's no page harbor on that box.`, exits 1, and makes no `backup` folder

#### Scenario: copying into a folder that exists is refused
- **GIVEN** a folder `backup` that already exists
- **WHEN** `page-copy.js save http://<box>:8090/mochi-cafe/ backup` runs
- **THEN** it prints `backup already exists: give a new folder.`, exits 1, and changes nothing in `backup`

#### Scenario: a copy that can't reach the box says so
- **GIVEN** no box answering at the page's address
- **WHEN** `page-copy.js save` runs
- **THEN** it prints `Couldn't reach <page address>.`, exits 1, and makes no folder

#### Scenario: a copy that stops partway leaves nothing
- **GIVEN** a page listing two files, and a box that stops answering, or answers 500, for the second
- **WHEN** `page-copy.js save` runs
- **THEN** it says what went wrong, exits 1, and leaves no folder, whole or partial

#### Scenario: a file listed outside the page is never written
- **GIVEN** a box whose list names `../out.txt`, `/out.txt`, `a//b` or `a\b`
- **WHEN** `page-copy.js save` runs
- **THEN** it exits 1 and writes nothing

### Requirement: A folder's files are put on a page
`node scheduler/page-copy.js put <folder> <page address>` SHALL save every file in the folder to the page at the same path, and print `Put N files on <page>.`. Files and folders whose names start with a dot SHALL be left out. Files already on the page and not in the folder SHALL be left as they are. It SHALL stop at the first file the box refuses, and say which, why, and how many went before it.

#### Scenario: putting a folder on a page saves every file
- **GIVEN** the empty page `mochi-cafe`, and a folder with `index.html`, `cafe.json` and `photos/mochi-ride.gif`
- **WHEN** `page-copy.js put <folder> http://<box>:8090/mochi-cafe/` runs
- **THEN** the page has those three files, byte for byte, and it prints `Put 3 files on mochi-cafe.` and exits 0

#### Scenario: files starting with a dot are left out
- **GIVEN** a folder with `index.html` and `.DS_Store`
- **WHEN** it is put on the page `mochi-cafe`
- **THEN** the page has `index.html` and no `.DS_Store`

#### Scenario: a file the box refuses stops the put and is named
- **GIVEN** a folder with `a.txt` and `b c.txt`
- **WHEN** it is put on the page
- **THEN** it prints `Couldn't put b c.txt: Bad file name. The 1 file before it went on the page.` and exits 1
