## MODIFIED Requirements

### Requirement: Shrinks photos too big for the box's graphics
The box SHALL have mpv shrink a photo more than 4096 pixels wide or high (as measured, after its EXIF orientation) as it loads, to fit within 4096 × 4096 with its shape and orientation kept, since the Pi's graphics can't show a bigger picture. Photos up to 4096 on both sides, and videos, SHALL be loaded without this. The shrink and any flip SHALL go to mpv as one filter graph, length-quoted (`vf=%N%lavfi=[…]`) so its commas are kept.

#### Scenario: a photo too big for the box's graphics is shrunk as it loads
- **GIVEN** the TV portrait and the uploads `00001-huge.jpg` (4284 × 5712), `00002-a.jpg` (a small portrait photo) and `00003-b.mp4`
- **WHEN** the box plays Ours, which takes all uploads
- **THEN** mpv is given the huge photo with `vf=%60%lavfi=[scale=4096:4096:force_original_aspect_ratio=decrease]` after its `panscan`
- **AND** the small photo and the video without it

### Requirement: Flips back photos stored mirrored
The box SHALL show a JPEG stored mirrored (EXIF orientation 2, 4, 5 or 7) the way its orientation says, as the phone shows it. Since mpv takes only the turn from such a photo and drops the mirror, the box SHALL have mpv flip it top to bottom as it loads, before mpv's own turn. Photos with any other orientation SHALL be loaded without a flip.

#### Scenario: a photo stored mirrored is marked to be corrected
- **GIVEN** JPEG headers 160 × 96 with each EXIF orientation 1 to 8
- **WHEN** the box measures them
- **THEN** 2, 4, 5 and 7 are marked mirrored, and 1, 3, 6 and 8 are not
- **AND** 5 to 8 measure 96 × 160, the rest 160 × 96

#### Scenario: a photo stored mirrored is corrected as it loads
- **GIVEN** the TV portrait and the uploads `00001-mirrored.jpg` (portrait, stored mirrored) and `00002-a.jpg` (portrait)
- **WHEN** the box plays Ours, which takes all uploads
- **THEN** mpv is given the mirrored photo with `vf=%13%lavfi=[vflip]` after its `panscan`
- **AND** the other photo without it

## ADDED Requirements

### Requirement: Only what fits the TV plays
Of the items picked to play, the box SHALL play only those the TV's shape (portrait while the TV is portrait, landscape while it is landscape); square items SHALL play either way. An item's shape SHALL be the orientation set for it, or else the one measured, after its rotation. A set orientation SHALL NOT change how it is fitted.

#### Scenario: only items the TV's shape play
- **GIVEN** the uploads `00001-tall.jpg`, `00002-tall.mp4` (portrait), `00003-wide.jpg` and `00004-wide.mp4` (landscape)
- **WHEN** the box plays Ours, which takes all uploads, with the TV portrait
- **THEN** only the tall photo and video are queued
- **AND** with the TV landscape, only the wide photo and video

#### Scenario: a set orientation decides which way an item plays
- **GIVEN** the uploads `00001-tall.jpg`, `00002-wide.mp4` and `00003-wide.png`, the last two set to portrait, and `00004-wide.jpg`
- **WHEN** the box plays Ours with the TV portrait
- **THEN** the first three are queued, the tall photo to fill the screen and the wide ones shown whole
- **AND** with the TV landscape, only the last

### Requirement: Each photo shows for a set time
The box SHALL keep each photo on screen for the seconds set as `photoSeconds` (10 as shipped), with black behind transparent parts, then move on. A photo the shape of the screen, judged as it is shown, SHALL fill it, its edges cropped evenly; any other that plays (square, or set to an orientation it doesn't have) SHALL be shown whole with black around it. Videos SHALL be fitted whole.

#### Scenario: the box shows each photo for 10 seconds
- **GIVEN** the shipped configuration
- **WHEN** the box starts mpv
- **THEN** mpv is told to show each photo for 10 seconds
- **AND** mpv is told to fit the picture to the screen, not crop it, on a black background, unless an item says otherwise

#### Scenario: each photo fills the screen and each video is fitted whole
- **GIVEN** the TV portrait and the uploads `00001-a.jpg` (portrait), `00002-b.mp4` and `00003-c.png` (portrait)
- **WHEN** the box plays Ours, which takes all uploads
- **THEN** mpv is given each photo to fill the screen (`panscan=1.0` for that item)
- **AND** the video with no such option, so it is fitted whole

#### Scenario: a square photo plays either way, shown whole
- **GIVEN** the TV portrait and the uploads `00001-square.png` (square), `00002-broken.jpg` (not measurable), `00003-wide.jpg` (landscape) and `00004-tall.jpg` (portrait)
- **WHEN** the box plays Ours, which takes all uploads
- **THEN** square (with no `panscan`, shown whole) and tall are queued, and not broken or wide
- **AND** the box logs once that it is leaving broken out: `WARNING: Leaving out 00002-broken.jpg in Ours: it can't be measured. Set its orientation to play it.`
- **AND** with the TV landscape, square and wide are queued, and not broken

#### Scenario: a photo stored on its side is measured the way it is shown
- **GIVEN** JPEGs stored 160 wide and 96 high with EXIF orientation 6 or 8, and one with orientation 1
- **WHEN** the box measures them
- **THEN** the ones with orientation 6 and 8 are 96 wide and 160 high (portrait), and the other 160 wide and 96 high
- **AND** a PNG is measured from its header, and a file that isn't a JPEG or PNG has no size

#### Scenario: a video's shape is measured the way it is shown
- **GIVEN** MP4s 1920 wide and 1080 high, one with a 90° rotation matrix, one with its `moov` after its `mdat`, and one with an audio track before the video
- **WHEN** the box measures them
- **THEN** the turned one is 1080 wide and 1920 high, and the others 1920 wide and 1080 high
- **AND** a file that isn't an MP4 has no size

### Requirement: A lone photo is held
When the only item to play is one photo, the box SHALL queue it once and hold it on screen, rather than reloading it (which flashes black), and SHALL let it give way, without going black, as soon as something else is to play.

#### Scenario: a lone photo is held on screen, not reloaded
- **GIVEN** the TV portrait and the one upload `00001-a.jpg` (portrait)
- **WHEN** the box plays Ours, which takes all uploads and keeps running
- **THEN** mpv is given the photo once, to fill the screen and stay (`panscan=1.0,image-display-duration=inf`)
- **AND** it is never queued again while it is the only item

#### Scenario: a held photo gives way when something else is to play
- **GIVEN** the box holding the lone upload `00001-a.jpg`
- **WHEN** `00002-b.jpg` is uploaded
- **THEN** b plays next, straight away
- **AND** the queue is b, a, b, each shown for the usual time

### Requirement: Items that can't be measured need an orientation
An item whose shape can't be measured SHALL NOT play until its orientation is set, and leaving it out SHALL be logged once.

#### Scenario: an item that can't be measured plays once its orientation is set
- **GIVEN** the TV portrait and the upload `00001-broken.jpg` (not measurable), in Ours
- **WHEN** the box plays Ours twice
- **THEN** nothing is queued, and the box logs once `WARNING: Leaving out 00001-broken.jpg in Ours: it can't be measured. Set its orientation to play it.`
- **AND** once it is set to portrait, it is queued

## REMOVED Requirements

### Requirement: Items that can't be measured need a shape tag
**Reason**: Tags are gone.
**Migration**: Items that can't be measured need an orientation.

### Requirement: Shows each photo for a set time
**Reason**: Some of its scenarios are about tags, which are gone.
**Migration**: Each photo shows for a set time.

### Requirement: Plays only what fits the TV
**Reason**: Some of its scenarios are about tags, which are gone.
**Migration**: Only what fits the TV plays.
