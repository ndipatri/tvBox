# Spec Delta

## ADDED Requirements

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

## MODIFIED Requirements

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

## REMOVED Requirements

### Requirement: The phone app keeps one key per page
**Reason**: Pages have no keys: anyone on the box's Wi‑Fi can change one, as with the rest of the box.
**Migration**: "The phone app opens ready to use".

### Requirement: The phone app saves the coffees with the page's key
**Reason**: Pages have no keys: anyone on the box's Wi‑Fi can change one, as with the rest of the box.
**Migration**: "The phone app saves the coffees to the box".

### Requirement: The phone app says why a save didn't happen
**Reason**: Pages have no keys: anyone on the box's Wi‑Fi can change one, as with the rest of the box.
**Migration**: "The phone app says why nothing was saved".
