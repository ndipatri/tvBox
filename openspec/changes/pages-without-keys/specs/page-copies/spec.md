# Spec Delta

## ADDED Requirements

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

## REMOVED Requirements

### Requirement: A folder is put on a page
**Reason**: Pages have no keys: anyone on the box's Wi‑Fi can change one, as with the rest of the box.
**Migration**: "A folder's files are put on a page".
