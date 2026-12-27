## ADDED Requirements

### Requirement: A form can take photos and videos
A form SHALL be able to have a field for photos and videos from the phone, several at once. The AI SHALL be given a name for each and whether it is a photo or a video, and not the files. The page SHALL redraw a photo, at most 1920 pixels on a side, before it is sent, so nothing hidden in the phone's file goes along, and SHALL send a video as it is.

#### Scenario: photos and videos picked in a form go to the AI by name
- **GIVEN** a form with a field for photos and videos
- **WHEN** two photos and a video are picked and **Save** is tapped
- **THEN** the AI is given three names, each said to be a photo or a video, and none of their bytes

#### Scenario: a picked photo is sent at the TV's size
- **WHEN** a photo of 4000 by 3000 is picked in a field for photos and videos
- **THEN** what is sent is a new JPEG of 1920 by 1440

#### Scenario: the page says which files won't show
- **GIVEN** a TV that faces portrait
- **WHEN** a landscape photo and a portrait one are picked
- **THEN** the page says beside the first that it won't show while the TV is that way, and nothing beside the second

#### Scenario: a picked file can be taken out
- **GIVEN** two photos picked in a form
- **WHEN** the first is taken out and **Save** is tapped
- **THEN** the AI is given only the second, and the first is gone from the box

#### Scenario: picked files are still there after a reload
- **GIVEN** two photos picked in a form
- **WHEN** the phone loads the page again
- **THEN** both are listed, and **Save** sends both

#### Scenario: picked files are listed when the phone forgot them
- **GIVEN** two photos picked in a form
- **WHEN** the phone closes the page for good, and opens the chat again
- **THEN** both are listed, and can be taken out

### Requirement: Files from the chat have limits
The box SHALL refuse, before reading it, a video over 200 MB, a photo over 20 MB, a file that isn't one it can show, a file past the 20th in a form, and one that would leave less than 2 GB free. The page SHALL say that a video is too big without sending any of it. A file that stops partway SHALL leave nothing.

#### Scenario: a video over 200 MB is refused
- **WHEN** a video of 200 MB and one byte is picked, and when a phone sends one anyway
- **THEN** the page says `Too big: a video here can be at most 200 MB.` and sends nothing, and the box refuses with the same words and keeps nothing

#### Scenario: a file the chat can't take is refused
- **WHEN** a phone sends a text file, a photo that isn't one, a file for a closed form, a file with no pass, a 21st file, or one the card has no room for
- **THEN** each is refused with the reason, and nothing is kept

#### Scenario: a file that stops partway leaves nothing
- **WHEN** a phone stops halfway through a video
- **THEN** nothing of it is on the box, and its place in the form is free

### Requirement: Files wait only as long as their form
A picked file SHALL be kept where nothing serves it, and SHALL be deleted when its form is closed, when its conversation ends, when a button that doesn't send it is tapped, and when the box starts. One that can't be deleted SHALL be logged, and the TV SHALL go on. A conversation SHALL NOT end for being idle while a file is on its way.

#### Scenario: picked files go with their form
- **GIVEN** a video picked in a form
- **WHEN** **Not now** is tapped, or the conversation is started again, or an hour passes
- **THEN** the video is gone from the box, and `add_uploads` with its name is refused

#### Scenario: a file taken out as it arrives is let go
- **WHEN** a file is taken out after the box has it, but before the phone is told so
- **THEN** it is gone from the box

#### Scenario: a file that can't be deleted doesn't stop the box
- **GIVEN** a file left in the folder for picked files, which the card won't delete
- **WHEN** the box starts
- **THEN** it starts, and the log says what couldn't be deleted

#### Scenario: a long video can be given up
- **WHEN** **Not now** is tapped while a video is on its way
- **THEN** the form closes, the phone stops sending, and nothing of it is on the box

#### Scenario: picked files are cleared when the box starts
- **GIVEN** a file left from before the power went
- **WHEN** the box starts
- **THEN** it is gone

#### Scenario: a long video doesn't end its conversation
- **WHEN** a video takes over an hour to arrive, and another phone uses the chat meanwhile
- **THEN** the form is still open when it has arrived
