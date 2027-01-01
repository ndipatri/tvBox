# Spec Delta

## Purpose
How a video gets on a page the box hosts, how the box serves it, and how a page stays on the TV until its video has played.

## ADDED Requirements

### Requirement: A video is put on a page
The box's website SHALL put a video on a page it hosts: one on the box, from GitHub or uploaded, or one picked from a phone in the chat. It SHALL NOT replace a file. A video on the box SHALL stay as it was, and one from a phone SHALL NOT be kept or join any playlist.

#### Scenario: a video on the box is put on a page
- **GIVEN** the page `harbor`, and the video `christmas/santa.mp4` from GitHub, with sound
- **WHEN** it is put on `harbor` as `photos/cafe-1.mp4`
- **THEN** the page has it there, as long as it was, without sound, and `christmas/santa.mp4` is as it was

#### Scenario: a video never replaces a file
- **GIVEN** `harbor` with `photos/cafe-1.mp4`
- **WHEN** another video is put there
- **THEN** it answers 409 with a reason, and the file is as it was

#### Scenario: a new video doesn't disturb the page on the TV
- **GIVEN** `harbor` on the TV, playing its video
- **WHEN** another video is put on it, which none of its files names yet
- **THEN** the page isn't loaded again, and its video plays on

### Requirement: The box makes its own copy of a page's video
What it saves SHALL be a copy the box made: H.264 in an `.mp4`, upright, in its own shape, at most 1080 pixels on its short side and 1920 on its long one, at most 30 frames a second and 60 MB. It SHALL have no sound, and none of the notes in the file it came from, such as where it was filmed.

#### Scenario: a phone's video is put on a page without its notes
- **GIVEN** the page `harbor`, and a 4K video from a phone, filmed on its side, that says where it was filmed
- **WHEN** it is picked in the chat and put on `harbor`
- **THEN** the page has it upright, 1080 by 1920, and nothing in it says where it was filmed
- **AND** the box has no other copy, and no playlist or upload is added

### Requirement: What can't be a page's video is refused in words
The box SHALL refuse a video longer than 2 minutes, a file that isn't a video, one that isn't on the box, a page that isn't there, a name that doesn't end in `.mp4` or is out of the page's folder, and one there is no room for. It SHALL say why, and leave nothing behind.

#### Scenario: a video that is too long is refused
- **WHEN** a video of 2 minutes and 10 seconds is to be put on a page
- **THEN** it is refused with `That video is 2:10 long. Use one of 2 minutes at most.`, and nothing is saved

#### Scenario: only a video is put on a page as one
- **WHEN** a photo, a text file that names other files, or a video the box doesn't have is given
- **THEN** each is refused with a reason, and nothing is saved

#### Scenario: a video there is no room for is refused
- **GIVEN** a box that would have under 2 GB free with the video on it
- **WHEN** the video is to be put on a page
- **THEN** it is refused before it is made, saying there isn't enough room, and nothing is left behind

### Requirement: Making a page's video never holds up the TV
The box SHALL make one video at a time, on at most half of its processor, and only with time the TV doesn't want. It SHALL answer at once that it has begun, and then tell whoever asks how far it is, and how it ended. It SHALL go on when the phone goes away. One that takes over 10 minutes, or that the box is restarted during, SHALL be given up with nothing left behind.

#### Scenario: a video is made while the box goes on
- **GIVEN** a video being made for `harbor`
- **WHEN** the box is asked how far it is, and then asked for its status
- **THEN** it answers both at once, the first with a part from 0 to 1
- **AND** once it is done, it says the name of the file on the page

#### Scenario: a video being made leaves the TV its time
- **GIVEN** something that draws 60 times a second, as the TV's player and browser do, and a 4K video being made for a page
- **WHEN** both go on at once
- **THEN** it has no more late pictures than without the video, but for a few

#### Scenario: a video that takes too long is given up
- **GIVEN** a page's form saved with a video that still isn't made after 10 minutes
- **WHEN** the 10 minutes are over
- **THEN** the making is stopped and nothing of it is left, the page is as it was, and the conversation says `That video took the box too long. Try a shorter one.`

#### Scenario: a second video waits its turn
- **GIVEN** a video being made
- **WHEN** another is asked for
- **THEN** it is refused with `The box is making another video. Try again in a minute.`, and the first goes on

#### Scenario: a video being made when the box stops is cleared away
- **GIVEN** a video half made
- **WHEN** the box is restarted
- **THEN** nothing of it is left, and another can be made

### Requirement: A page's video is served in parts
The pages server SHALL give `.mp4` and `.webm` files their type, and SHALL answer a request for part of any page's file with that part, so that a browser can go to any point of a video.

#### Scenario: part of a page's video is served
- **GIVEN** the page `harbor` with a video of 1000 bytes
- **WHEN** it is asked for with `Range: bytes=200-299`, and then with `Range: bytes=2000-`
- **THEN** the first answer is 206 with those 100 bytes as `video/mp4`, and the second is 416

### Requirement: A page can stay on the TV until its video ends
A website in a playlist MAY have `wholeVideo: true`. Each of its turns SHALL then last as long as the longest video in view on the page, and never less than the turn it would have without it. A video that takes over 10 minutes, or has no end, SHALL NOT count. A website that plays by itself SHALL stay up whatever it has.

#### Scenario: a page stays until its video has played
- **GIVEN** Morning: the photo a, and the website S1 with `wholeVideo`, whose page has a video of 25.5 seconds
- **WHEN** it plays two rounds
- **THEN** S1 has 25.5 seconds each time, or up to a second more, and the whole video is seen

#### Scenario: a video shorter than the page's time doesn't cut it short
- **GIVEN** S1 with `wholeVideo` and `showSeconds` 40, whose page has a video of 15 seconds
- **WHEN** it has its turn
- **THEN** the turn lasts 40 seconds

#### Scenario: a video with no end doesn't hold the TV
- **GIVEN** S1 with `wholeVideo`, whose page shows a live broadcast
- **WHEN** it has its turn
- **THEN** the turn lasts 10 seconds

#### Scenario: a changed video changes the turn
- **GIVEN** S1 with `wholeVideo`, whose video of 25 seconds is changed for one of 15
- **WHEN** the page has been loaded again
- **THEN** S1 has 15 seconds from its second turn after that at the latest

### Requirement: A page without a known video keeps its own turn
A page with no video, or that hasn't loaded since the box started, SHALL have the turn it would have without `wholeVideo`; one that stopped SHALL keep its last length until it has loaded again.

#### Scenario: a page with no video keeps its own time
- **GIVEN** S1 with `wholeVideo`, and S2 with `wholeVideo` and `showSeconds` 40, and no video on either page
- **WHEN** they have their turns
- **THEN** S1 has 10 seconds and S2 has 40

#### Scenario: a page that stopped keeps its last length
- **GIVEN** S1 with `wholeVideo`, whose page had a video of 25 seconds, and has stopped
- **WHEN** its next turn comes before it has loaded again
- **THEN** its picture is shown for as long as the video was

### Requirement: A page's whole video starts from its beginning
The videos in view on a website with `wholeVideo` SHALL go back to their beginning when its turn ends, and play at the next, one that had ended too. One the page itself has paused SHALL stay paused. Those of other websites SHALL go on from where they were.

#### Scenario: a whole video starts again at each turn
- **GIVEN** S1 with `wholeVideo` and S2 without, each with a video of 25 seconds, in turns with a photo
- **WHEN** each has had a turn, and its next one starts
- **THEN** S1's video is at its beginning, and S2's goes on from where it was

#### Scenario: a video that had ended plays again
- **GIVEN** S1 with `wholeVideo`, whose video of 5 seconds plays once and ends, in turns with a photo
- **WHEN** S1 has its second turn
- **THEN** the video plays again from its beginning

### Requirement: A wholeVideo that isn't true is refused
Anything but `true` SHALL make the playlist unusable, as a wrong `showSeconds` does.

#### Scenario: a wrong wholeVideo is refused
- **WHEN** a playlist is saved with a website's `wholeVideo` as `"yes"`
- **THEN** the website refuses it and says why, and a file that has it makes the box skip that playlist
