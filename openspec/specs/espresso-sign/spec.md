# espresso-sign Specification

## Purpose
An espresso station's "Now Serving" sign and its phone app, as a page the box hosts: what the phone app saves to the box, what it removes, and what it says when a save can't happen.

## Requirements

### Requirement: The sign ships with nothing of anyone's own
`pages/espresso-station/` SHALL hold the sign, its phone app, their icons and manifest, `qr.js` with its MIT notice, and `store.js`, and no `cafe.json`, `beans.json` or `photos/`. So putting it on a page again, to update the sign, never changes the owner's coffees, name or pictures.

#### Scenario: the sign's template has no cafe's own names or pictures
- **GIVEN** the repo's `pages/espresso-station/` folder
- **WHEN** its files are listed
- **THEN** there is `index.html`, `grind.html`, `grind.webmanifest`, `qr.js`, `store.js` and the three icons, and no `cafe.json`, `beans.json` or anything under `photos/`
- **AND** `qr.js` starts with Project Nayuki's MIT notice

#### Scenario: the phone app saves the first coffee on a new sign
- **GIVEN** the page `harbor` with only the template's files
- **WHEN** the owner saves the regular as "Fast Forward" with grind 11.5
- **THEN** the page has a `beans.json` naming the regular "Fast Forward" with grind 11.5, and no decaf

### Requirement: A new sign shows its stand-ins, not an error
The sign SHALL treat a missing `cafe.json` or `beans.json` as empty: it shows its stand-in name, coffees and bags, with no error. Any other failure to read one SHALL still be shown on the sign as `Couldn't read <file>`.

#### Scenario: a new sign shows its stand-ins, not an error
- **GIVEN** the page `harbor` with only the template's files
- **WHEN** the sign reads its two files
- **THEN** both read as empty, and the sign has no error to show

#### Scenario: a sign whose coffees can't be read says so
- **GIVEN** the page `harbor` whose `beans.json` holds `{"regular": ` (cut off)
- **WHEN** the sign reads its two files
- **THEN** `cafe.json` reads as empty, and the error to show begins `Couldn't read beans.json`

### Requirement: The phone app talks only to its own box
The phone app SHALL read and save files only at its own page's address on the box, and SHALL name no other host. Its content security policy SHALL allow connections and scripts from its own origin only (plus its inline script).

#### Scenario: the phone app names no other host
- **WHEN** `pages/espresso-station/grind.html` and `store.js` are read
- **THEN** neither contains `github.com` or `github.io`, and the page's content security policy has `connect-src 'self'` and `script-src 'self' 'unsafe-inline'`

### Requirement: A save never undoes another phone's change
Before saving, the phone app SHALL compare what the box has now with what it read when it opened. If a coffee it is changing was switched, or a field it is changing was changed, meanwhile, it SHALL save nothing and say so. The same goes for the cafe's name and picture.

#### Scenario: a save after another phone switched the coffee is refused
- **GIVEN** the phone app opened when the regular was "Fast Forward"
- **WHEN** another phone saves the regular as "Hologram", and then the owner saves a new grind for the regular
- **THEN** nothing is saved, the regular is still "Hologram", and the app says `The coffees changed since this page opened. Check them and make your change again.`

#### Scenario: a save after another phone changed the same grind is refused
- **GIVEN** the phone app opened when the regular's grind was 11.5
- **WHEN** another phone saves the regular's grind as 12, and then the owner saves the regular's grind as 11
- **THEN** nothing is saved, the regular's grind is still 12, and the app says `The coffees changed since this page opened. Check them and make your change again.`

#### Scenario: a save keeps another phone's change to the other coffee
- **GIVEN** the phone app opened when the decaf's grind was 6.5
- **WHEN** another phone saves the decaf's grind as 7, and then the owner saves the regular's grind as 12
- **THEN** `beans.json` has the regular's grind 12 and the decaf's grind 7

#### Scenario: a change saved while a photo is on its way is kept
- **GIVEN** the phone app saving a new photo for the decaf, with the photo still on its way to the box
- **WHEN** another phone saves the regular's grind as 12, and then the photo arrives
- **THEN** `beans.json` has the regular's grind 12 and the decaf's new photo

### Requirement: The picture a save replaces is removed
After a save that changes a coffee's photo or the cafe's picture, the phone app SHALL delete the picture it replaced, unless `cafe.json` or `beans.json` still names it. It SHALL delete no other file, and a failure to delete SHALL leave the save as it is.

#### Scenario: the photo a save replaces is removed from the box
- **GIVEN** the page `mochi-cafe` with `photos/regular-2026-12-07.jpg` named only by the regular
- **WHEN** the owner saves the regular with a new photo
- **THEN** `photos/regular-2026-12-07.jpg` is gone from the page, and the new photo is there

#### Scenario: a photo still named elsewhere is kept
- **GIVEN** the page `mochi-cafe` with `photos/bag.jpg` named by both the regular and the decaf
- **WHEN** the owner saves the regular with a new photo
- **THEN** `photos/bag.jpg` is still on the page

#### Scenario: another phone's new photo is never removed
- **GIVEN** the page `mochi-cafe`, and another phone that has saved `photos/decaf-2026-12-21-09-00-00.jpg` but not yet `beans.json`
- **WHEN** the owner saves the regular with a new photo
- **THEN** `photos/decaf-2026-12-21-09-00-00.jpg` is still on the page

### Requirement: The sign's code opens its phone app where the sign was opened
The QR code on the sign SHALL open `grind.html` beside the sign, at the address the sign was opened by, so on the TV (opened by the box's IP) it works on any phone on the Wi‑Fi.

#### Scenario: the sign's code opens the phone app at the box's IP
- **GIVEN** the sign opened at `http://10.0.0.25:8090/mochi-cafe/`
- **WHEN** it works out the address for its code
- **THEN** the address is `http://10.0.0.25:8090/mochi-cafe/grind.html`

### Requirement: An agent changes the sign by command
`node scheduler/sign.js <page address> <regular|decaf|cafe> <changes> [photo]`, run from a copy of the repo, SHALL save the changed fields (as JSON) and the photo by the phone app's own rules, print what the sign now has, and exit 0. When nothing was saved it SHALL print the reason the phone app would give and exit 1.

#### Scenario: a command changes a coffee
- **GIVEN** the page `mochi-cafe` with the regular "Fast Forward", grind 11.5, and the decaf "CO2 Decaf Colombian"
- **WHEN** `sign.js http://<box>:8090/mochi-cafe/ regular '{"grind":12}'` runs
- **THEN** `beans.json` has the regular "Fast Forward" with grind 12 and the decaf unchanged, and it prints them and exits 0

#### Scenario: a command that saves nothing says why
- **GIVEN** no box answering at the page's address
- **WHEN** `sign.js` runs with a new grind for the regular
- **THEN** it prints `Couldn't reach the box. Is this computer on the same Wi‑Fi?` and exits 1

### Requirement: The phone app says why nothing was saved
A save that can't reach the box SHALL say `Couldn't reach the box. Is this phone on the same Wi‑Fi?`, and change no file. Any other refusal SHALL be shown with the reason the box gives, and never as saved.

#### Scenario: the phone app says when it can't reach the box
- **GIVEN** the phone app open, and the box no longer answering
- **WHEN** the owner saves a new grind for the regular
- **THEN** it says `Couldn't reach the box. Is this phone on the same Wi‑Fi?`

#### Scenario: the phone app says why the box refused a save
- **GIVEN** the phone app open, and a box with no room left
- **WHEN** the owner saves a new grind for the regular
- **THEN** the app says `Not enough room on the box for beans.json: 2 GB must stay free.`

### Requirement: The phone app opens ready to use
The phone app SHALL let anyone on the box's Wi‑Fi save as soon as it has read the sign, asking for nothing first. It SHALL delete a key an earlier version of it kept on the phone for its page.

#### Scenario: the phone app saves with nothing set up
- **GIVEN** the page `mochi-cafe`, and a phone that has never opened its phone app
- **WHEN** the phone app is opened and the regular's grind is set to 12 and saved
- **THEN** `beans.json` has the regular's grind 12, and the app asked for no key

#### Scenario: the phone app forgets the key it kept
- **GIVEN** a phone holding the keys an earlier version kept for the pages `mochi-cafe` and `bakery`
- **WHEN** the phone app of `mochi-cafe` is opened
- **THEN** the `mochi-cafe` key is gone from the phone, and the `bakery` key is still there

### Requirement: The phone app saves the coffees to the box
A save SHALL read `beans.json` from the box afresh, change only the slots and fields the owner changed, and write it back to the same page. A new photo SHALL be saved as `photos/<slot>-<yyyy-mm-dd-hh-mm-ss>.jpg`, at the phone's time, before `beans.json` names it.

#### Scenario: the phone app saves a new regular coffee
- **GIVEN** the page `mochi-cafe` with `beans.json` naming the regular "Fast Forward" with `photos/regular-2026-12-07.jpg`, and the decaf "CO2 Decaf Colombian"
- **WHEN** the owner saves the regular as "Hologram" by Counter Culture, notes "berry · chocolate", grind 12, with a new photo, at 2:03:22 PM on December 21, 2026
- **THEN** the page has `photos/regular-2026-12-21-14-03-22.jpg`, saved before `beans.json`, and `beans.json` names that photo and the regular "Hologram", with grind 12
- **AND** the decaf in `beans.json` is unchanged

#### Scenario: the phone app saves the cafe's name and picture
- **GIVEN** the page `mochi-cafe` with `cafe.json` holding top "MOCHI", bottom "CAFE" and the picture `mochi-ride.gif`
- **WHEN** the owner saves the top as "HARBOR" with a new picture
- **THEN** the page has the new picture under `photos/`, and `cafe.json` holds top "HARBOR", bottom "CAFE", and that picture's name

### Requirement: A save at the same moment as another loses neither
The phone app and `sign.js` SHALL save the coffees, or the cafe's name and picture, only if the box still has them as they were just read. When somebody else's save gets there in between, it SHALL look again: keep their change and make its own if the two don't touch the same thing, and otherwise save nothing and say what it says for any earlier change.

#### Scenario: a change made at the very moment of a save is not lost
- **GIVEN** the phone app about to save the decaf's grind as 7, having just read the coffees
- **WHEN** an agent saves the regular's grind as 12 first, and then the app's save arrives
- **THEN** `beans.json` has the regular's grind 12 and the decaf's grind 7
- **AND** had both changed the same grind, the agent's would stay and the app would say the coffees changed

### Requirement: The sign says what it is
The sign's `index.html` SHALL have a description naming what can be asked of it: the regular and decaf coffees, their roaster, notes and grind setting. It SHALL name no cafe.

#### Scenario: a sign on the box says what it is
- **WHEN** the sign's files are on a page of the box
- **THEN** the page's `about` mentions a cafe sign, decaf and the grind setting

### Requirement: The phone app links to the box's chat
The phone app SHALL have a link, **Ask the box**, to `/chat` on the box it was opened from, by the same name or number and on the website's own port.

#### Scenario: the phone app opens the chat on its own box
- **GIVEN** the phone app opened at `http://10.0.0.25:8090/mochi-cafe/grind.html`
- **WHEN** its link **Ask the box** is read
- **THEN** it goes to `http://10.0.0.25/chat`
