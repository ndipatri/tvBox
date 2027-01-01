# Spec Delta

## ADDED Requirements

### Requirement: The top of the sign can be a video
When `cafe.json` names an `.mp4` or `.webm` as its `picture`, the sign SHALL play it where the picture goes: filling the space, without sound, round and round, and moved by `position` as a picture is. If it can't be played, the sign SHALL show its plain green there, as with a picture that can't be read.

#### Scenario: a sign plays its video
- **GIVEN** a sign whose `cafe.json` names `cafe-1.mp4`, with `position` 20
- **WHEN** the sign is opened
- **THEN** it plays the video where the picture goes, without sound, with the part of it in view that a picture with `position` 20 has

#### Scenario: a sign whose video is missing stays whole
- **GIVEN** a sign whose `cafe.json` names a video that isn't there
- **WHEN** the sign is opened
- **THEN** the top is plain green with the board on it, and the coffees show

### Requirement: The sign's form has all there is to change
The sign's design SHALL have a form with a section for the regular, the decaf and the cafe: each coffee's name, roaster, notes, grind (0 to 50, or empty) and photo, and the cafe's big picture or video, where it is moved to, the two lines of its name and the small line.

#### Scenario: a whole coffee is changed in the sign's form
- **GIVEN** a new sign with nothing filled in
- **WHEN** its form is saved with the regular as "Hologram" by Counter Culture, notes "berry · chocolate", grind 12 and a photo from the phone
- **THEN** the sign shows all of these for the regular, and its stand-ins for the decaf and the cafe

#### Scenario: a grind can be taken off the sign
- **GIVEN** a sign whose decaf has the grind 7
- **WHEN** its form is saved with that field empty
- **THEN** the sign shows no grind for the decaf

### Requirement: The sign's code opens its form in the chat
The QR code on the sign, and the link in its place on a phone, SHALL open `/chat#edit=<the page>` on the box the sign was opened from, by the same name or number and on the website's own port.

#### Scenario: the sign's code opens its form at the box's IP
- **GIVEN** the sign opened at `http://10.0.0.25:8090/mochi-cafe/`
- **WHEN** it works out the address for its code
- **THEN** the address is `http://10.0.0.25/chat#edit=mochi-cafe`

### Requirement: The sign's files are only the sign
`pages/espresso-station/` SHALL hold the sign, `qr.js` with its MIT notice, and `store.js`, and no `cafe.json`, `beans.json` or `photos/`. So putting it on a page again, to update the sign, never changes the owner's coffees, name or pictures. It SHALL have no page for changing the sign.

#### Scenario: the sign's template has no cafe's own names or pictures
- **GIVEN** the repo's `pages/espresso-station/` folder
- **WHEN** its files are listed
- **THEN** there is `index.html`, `qr.js` and `store.js`, and no `cafe.json`, `beans.json` or anything under `photos/`
- **AND** `qr.js` starts with Project Nayuki's MIT notice

## REMOVED Requirements

### Requirement: The sign ships with nothing of anyone's own
**Reason**: It counted the phone page's files, and one of its scenarios was a save by that page.
**Migration**: See The sign's files are only the sign, and `page-forms`, a page's form fills a page with no data.

### Requirement: The phone app talks only to its own box
**Reason**: The sign's phone page is gone.
**Migration**: Use the sign's form in the chat (`page-forms`).

### Requirement: A save never undoes another phone's change
**Reason**: The sign's phone page is gone. The box saves, with the same care for other changes.
**Migration**: See `page-forms`, A page's form never undoes another change.

### Requirement: The picture a save replaces is removed
**Reason**: The sign's phone page is gone. The box removes it.
**Migration**: See `page-forms`, The picture a page's form replaces is removed.

### Requirement: The sign's code opens its phone app where the sign was opened
**Reason**: The sign's phone page is gone.
**Migration**: See The sign's code opens its form in the chat.

### Requirement: An agent changes the sign by command
**Reason**: The command saved by the phone page's rules, which are gone with it.
**Migration**: An agent uses `change_page_data`, `put_picture` and `put_video`.

### Requirement: The phone app says why nothing was saved
**Reason**: The sign's phone page is gone.
**Migration**: Use the sign's form in the chat (`page-forms`).

### Requirement: The phone app opens ready to use
**Reason**: The sign's phone page is gone. The chat asks for its PIN once.
**Migration**: Use the sign's form in the chat (`page-forms`).

### Requirement: The phone app saves the coffees to the box
**Reason**: The sign's phone page is gone.
**Migration**: Use the sign's form in the chat (`page-forms`).

### Requirement: A save at the same moment as another loses neither
**Reason**: The sign's phone page is gone. The box changes a page's data in one step.
**Migration**: Use the sign's form in the chat (`page-forms`).

### Requirement: The phone app links to the box's chat
**Reason**: The sign's phone page is gone.
**Migration**: The sign's code opens the chat itself.
