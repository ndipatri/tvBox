# Spec Delta

## ADDED Requirements

### Requirement: The top of the sign can be a video
When `cafe.json` names an `.mp4` or `.webm` as its `picture`, the sign and its phone app SHALL play it where the picture goes: filling the space, without sound, round and round, and moved by `position` as a picture is. If it can't be played, the sign SHALL show its plain green there, as with a picture that can't be read.

#### Scenario: a sign plays its video
- **GIVEN** a sign whose `cafe.json` names `cafe-1.mp4`, with `position` 20
- **WHEN** the sign is opened, and then its phone app
- **THEN** each plays the video where the picture goes, without sound, with the same part of it in view

#### Scenario: a sign whose video is missing stays whole
- **GIVEN** a sign whose `cafe.json` names a video that isn't there
- **WHEN** the sign is opened
- **THEN** the top is plain green with the board on it, and the coffees show

### Requirement: The owner chooses the sign's video from the phone app
The phone app SHALL have a button, **Choose a video**, beside **New picture**. It SHALL open the box's page for choosing a page's video, at the address the app was opened by. Changes that aren't saved would be lost, so until they are saved the app SHALL say `Save your changes first.` instead. When the owner comes back with a video, the app SHALL show it on the sign's picture, and change the sign only on **Save**. It SHALL take only the name of a video in its own page's `photos/`.

#### Scenario: the phone app opens the page for choosing a video
- **GIVEN** the phone app opened at `http://10.0.0.25:8090/mochi-cafe/grind.html`, with nothing changed
- **WHEN** **Choose a video** is tapped
- **THEN** it goes to the page for choosing a video on `http://10.0.0.25`, for `mochi-cafe`, to come back to `grind.html`

#### Scenario: a change that isn't saved isn't lost
- **GIVEN** the phone app with a new grind that isn't saved
- **WHEN** **Choose a video** is tapped
- **THEN** the app stays, and says `Save your changes first.`

#### Scenario: a chosen video is saved by the owner
- **GIVEN** a sign with the picture `cafe-1.jpg`, and the phone app come back to with `cafe-2.mp4`
- **WHEN** nothing is tapped, and then **Save**
- **THEN** the sign has `cafe-1.jpg` until **Save**, and `cafe-2.mp4` after, and `cafe-1.jpg` is removed as any picture a save replaces

#### Scenario: an address can't put something else on the sign
- **WHEN** the phone app is opened by an address that names `../beans.json`, `https://example.com/a.mp4` or a video that isn't on the page
- **THEN** it shows the sign as it is, with nothing to save
