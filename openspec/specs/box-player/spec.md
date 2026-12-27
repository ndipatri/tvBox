# box-player Specification

## Purpose
Puts the right videos on the TV from the Raspberry Pi box through mpv, keeps the screen black when nothing should play, and reports what it shows, so the tvBox runs on its own.

## Requirements

### Requirement: Black until the clock is set
Until the box knows the time, it SHALL play only an override until cleared, and otherwise show black with the status `black (waiting for the clock to be set)`. It knows the time once the system says the network has set its clock, or 2 minutes after the box starts without that; it SHALL then go by its own clock, log `WARNING: No time from the network: going by the box's own clock, which may be behind.` once, and stay with a clock it knows.

#### Scenario: the box stays black until the clock is set
- **GIVEN** the starting playlists and a `halloween` folder with videos, at 6:00 PM on Oct 20, 2026, with the clock not yet set
- **WHEN** the box runs
- **THEN** mpv plays nothing
- **AND** the status is `black (waiting for the clock to be set)`

#### Scenario: the box starts playing once the clock is set
- **GIVEN** the box waiting for the clock at 6:00 PM on Oct 20, 2026, with the starting playlists and a `halloween` folder with videos
- **WHEN** the clock is set and the box runs again
- **THEN** mpv plays Halloween kid
- **AND** the status is `Halloween kid (scheduled until 7:30 PM)`

#### Scenario: a box with no network goes by its own clock after 2 minutes
- **GIVEN** a box started with no network, its own clock at 6:00 PM on Oct 20, 2026
- **WHEN** 2 minutes pass
- **THEN** Halloween kid plays, and the warning is logged once
- **AND** when the network sets the clock to 11:30 PM, the box goes black as scheduled and logs `The clock is set from the network.`

#### Scenario: a pick until cleared plays without waiting for the clock
- **GIVEN** a box started with no network, and `christmas` picked until cleared
- **WHEN** the box runs
- **THEN** its videos play straight away
- **AND** a pick with an end waits for the clock

### Requirement: Recovers when mpv stops
When mpv exits, the box SHALL log it and exit with an error, so the system service starts the box again with a fresh mpv.

#### Scenario: the box exits when mpv stops, so it is restarted
- **GIVEN** the box running with mpv
- **WHEN** mpv exits with code 1
- **THEN** `ERROR: mpv stopped (exit code 1). Exiting so the box restarts.` is logged
- **AND** the box exits with code 1

### Requirement: Shows each photo for a set time
The box SHALL have mpv keep each photo on screen for the number of seconds set as `photoSeconds` in the configuration (10 as shipped), with black behind any transparent parts, then move on to the next item. A photo the same shape as the screen (portrait on a portrait TV, landscape on a landscape TV, judged as the photo is shown, after its EXIF orientation) SHALL fill the screen (zoomed until there is no black around it, its edges cropped evenly); any other photo that plays (square, or tagged with a shape it isn't) SHALL be shown whole with black around it. Videos SHALL be fitted to the screen whole, with black around them. When the only item to play is one photo, the box SHALL queue it once and hold it on screen, rather than reloading it (which flashes black), and SHALL let it give way, without going black, as soon as something else is to play.

#### Scenario: the box shows each photo for 10 seconds
- **GIVEN** the shipped configuration
- **WHEN** the box starts mpv
- **THEN** mpv is told to show each photo for 10 seconds
- **AND** mpv is told to fit the picture to the screen, not crop it, on a black background, unless an item says otherwise

#### Scenario: each photo fills the screen and each video is fitted whole
- **GIVEN** the TV portrait and the uploads `00001-a.jpg` (portrait), `00002-b.mp4` and `00003-c.png` (portrait)
- **WHEN** the box plays the tag `upload`
- **THEN** mpv is given each photo to fill the screen (`panscan=1.0` for that item)
- **AND** the video with no such option, so it is fitted whole

#### Scenario: a lone photo is held on screen, not reloaded
- **GIVEN** the TV portrait and the one upload `00001-a.jpg` (portrait)
- **WHEN** the box plays the tag `upload` and keeps running
- **THEN** mpv is given the photo once, to fill the screen and stay (`panscan=1.0,image-display-duration=inf`)
- **AND** it is never queued again while it is the only item

#### Scenario: a held photo gives way when something else is to play
- **GIVEN** the box holding the lone upload `00001-a.jpg`
- **WHEN** `00002-b.jpg` is uploaded
- **THEN** b plays next, straight away
- **AND** the queue is b, a, b, each shown for the usual time

#### Scenario: a photo that isn't the screen's shape is shown whole
- **GIVEN** the TV portrait and the landscape uploads `00001-wide.jpg` and `00002-wide.png`, both tagged `portrait`
- **WHEN** the box plays the tag `upload`
- **THEN** mpv is given each of them with no `panscan`, so each is shown whole

#### Scenario: a square photo plays either way, shown whole
- **GIVEN** the TV portrait and the uploads `00001-square.png` (square), `00002-broken.jpg` (not measurable), `00003-wide.jpg` (landscape) and `00004-tall.jpg` (portrait)
- **WHEN** the box plays the tag `upload`
- **THEN** square (with no `panscan`, shown whole) and tall are queued, and not broken or wide
- **AND** the box logs once that it is leaving broken out: `WARNING: Leaving out 00002-broken.jpg in #upload: it can't be measured. Tag it portrait or landscape to play it.`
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

### Requirement: Decodes HEVC videos in hardware
The box SHALL have mpv decode HEVC videos, which phones record, with the Raspberry Pi's hardware decoder, and SHALL keep every other codec, H.264 included, on software decoding without trying hardware first.

#### Scenario: the box decodes HEVC in hardware and H.264 in software
- **GIVEN** the shipped configuration
- **WHEN** the box starts mpv
- **THEN** mpv is told to use the `drm` hardware decoder for HEVC only

### Requirement: Plays the playlists through mpv
While the clock is set, the box SHALL play what the playlists' schedules and any override choose, as queued items in mpv, and SHALL switch as soon as that choice changes.

#### Scenario: the box plays the scheduled playlist
- **GIVEN** the starting playlists, a `halloween` folder with `fuzzy.mp4` and `mochi.mp4`, and the clock set
- **WHEN** the box runs at 6:00 PM on Tuesday, Oct 20, 2026
- **THEN** mpv's playlist is `halloween/fuzzy.mp4`, `halloween/mochi.mp4`, `halloween/fuzzy.mp4`, and fuzzy is playing

#### Scenario: the box switches playlists when the schedule changes
- **GIVEN** the starting playlists, a `halloween` folder with `fuzzy.mp4` and a `halloween/grownup` folder with `jump.mp4`, and the clock set
- **WHEN** the box runs at 7:29 PM and then at 7:30 PM on Oct 20, 2026
- **THEN** at 7:30 PM mpv's playlist is replaced with Halloween grownup's items, starting with `halloween/fuzzy.mp4` then `halloween/grownup/jump.mp4`

#### Scenario: a playlist that comes back resumes at the item it was on
- **GIVEN** a `halloween` folder with `a.mp4`, `b.mp4` and `c.mp4`, and Halloween kid on `b.mp4` when an override to black starts
- **WHEN** the override ends and Halloween kid plays again
- **THEN** mpv's playlist starts with `halloween/b.mp4`

#### Scenario: an item added while playing is queued without a restart
- **GIVEN** Halloween kid playing from a `halloween` folder with only `a.mp4`
- **WHEN** `b.mp4` is added to the folder and the queue next needs topping up
- **THEN** `halloween/b.mp4` is queued after `halloween/a.mp4`

### Requirement: Keeps the next items queued
While a playlist plays, mpv's own queue SHALL hold the playing item and the next two, so each follows the last without a gap, and SHALL drop items once they have played.

#### Scenario: the box keeps the next items queued
- **GIVEN** Halloween kid playing from a `halloween` folder with `a.mp4`, `b.mp4` and `c.mp4`
- **WHEN** five items in a row finish
- **THEN** after each one, mpv's playlist holds exactly three items, the first of them playing

### Requirement: Black when nothing should play, with playlists
The box SHALL show black, with mpv stopped, when no playlist is scheduled and while an override chooses black.

#### Scenario: the box shows black when nothing is scheduled
- **GIVEN** the starting playlists, Halloween kid playing at 6:00 PM on Oct 20, 2026, and the clock set
- **WHEN** the box runs at 11:30 PM
- **THEN** mpv is stopped with an empty playlist
- **AND** the status is `black (nothing scheduled until Wed 5:00 AM)`

#### Scenario: the box shows black while an override chooses black
- **GIVEN** the starting playlists, Halloween kid playing at 6:00 PM on Oct 20, 2026, and the clock set
- **WHEN** an override to black until cleared is written and the box runs again
- **THEN** mpv is stopped with an empty playlist
- **AND** the status is `black (override until cleared)`

### Requirement: Reports what it shows, naming the playlist
The box SHALL write the current status line to `~/video-scheduler/status` and log it each time it changes, and SHALL log each item as it starts, naming the playlist.

#### Scenario: the box writes what it is showing to the status file and the log
- **GIVEN** the starting playlists and a `halloween` folder with `fuzzy.mp4`, and the clock set
- **WHEN** the box runs at 6:00 PM on Oct 20, 2026, twice
- **THEN** the status file holds `Halloween kid (scheduled until 7:30 PM)`
- **AND** the log has `Now showing: Halloween kid (scheduled until 7:30 PM)` once and `Halloween kid: playing fuzzy.mp4` once

### Requirement: Skips items mpv cannot play
When mpv fails to play an item, the box SHALL log it once and carry on with the next item.

#### Scenario: the box skips an item mpv can't play and logs it once
- **GIVEN** Halloween kid playing `halloween/bad.mp4` and then `halloween/good.mp4`
- **WHEN** mpv reports twice that `bad.mp4` failed to play
- **THEN** `ERROR: Skipping bad.mp4 in Halloween kid` is logged once
- **AND** `halloween/good.mp4` plays

### Requirement: Turns the picture for the way the TV faces
The box SHALL turn the picture by `rotate` from the configuration (270 as shipped) while the TV is portrait, and by `landscapeRotate` (0 as shipped) while it is landscape, as saved from the website; with nothing saved, the TV is portrait. When the saved way changes, the box SHALL turn the picture straight away without restarting, refit the item on screen for the new shape (or move on from it, when it no longer matches the TV), and queue the items behind it again for the new shape.

#### Scenario: the box turns the picture when the TV is turned to landscape
- **GIVEN** the TV portrait, playing the uploads `00001-tall.jpg` (portrait) and `00002-wide.jpg` (landscape), with tall on screen and filling it
- **WHEN** the TV is saved as landscape
- **THEN** mpv turns the picture by 0 degrees
- **AND** tall, no longer the TV's shape, gives way at once to wide, which fills the screen
- **AND** the box logs `Screen: landscape`
- **AND** when the TV is saved as portrait again, tall comes back, filling the screen

#### Scenario: a box started with the TV landscape turns the picture straight away
- **GIVEN** the TV saved as landscape
- **WHEN** the box starts
- **THEN** mpv turns the picture by 0 degrees before anything plays

### Requirement: Follows a tilt switch on the TV
While the tilt switch is switched on for the box on its website (off as shipped, and off when what is saved can't be read, logged once), the box SHALL read the pin `tiltGpio` from the configuration (17 as shipped) every second and, once the switch has held a new position for 2 seconds, save the way the TV faces as the website's buttons do, so the picture turns to match: the way saved on the website for a closed switch (portrait unless it was said to read the wrong way round), and the other way for an open one. A way chosen on the website SHALL stay until the switch next moves. Switched on, or told it reads the other way round, the box SHALL follow it afresh, saving what it reads once that has held for 2 seconds. Switched off, the box SHALL NOT read the pin. A switch that can't be read SHALL be logged once and otherwise ignored. Setup SHALL let the box read the pins.

#### Scenario: the box follows the tilt switch when the TV is turned
- **GIVEN** the tilt switch on, closed while portrait, the switch closed and the TV portrait
- **WHEN** the switch opens and stays open for 2 seconds
- **THEN** the box saves landscape, logs `Screen: landscape (from the tilt switch).`, and turns the picture by 0 degrees
- **AND** when it closes again for 2 seconds, the box saves portrait

#### Scenario: a tilt switch that flickers while the TV turns is ignored until it settles
- **GIVEN** the tilt switch on, the switch closed and the TV portrait
- **WHEN** the switch reads open for 1 second, then closed again
- **THEN** nothing is saved and the picture isn't turned

#### Scenario: the website's choice stays until the tilt switch moves
- **GIVEN** the tilt switch on and the switch closed (portrait)
- **WHEN** Landscape is chosen on the website and the switch stays closed
- **THEN** the TV stays landscape
- **AND** once the switch opens and closes again, it follows the switch

#### Scenario: a box with the tilt switch off never reads one
- **GIVEN** nothing saved about a tilt switch (as shipped), or it saved as off, and a pin that reads open
- **WHEN** the box runs
- **THEN** it never reads the pin, and the TV stays portrait
- **AND** with what is saved not JSON, it logs `WARNING: Couldn't read <videoRoot>/tilt.json: not reading a tilt switch.` once and reads no pin

#### Scenario: the box follows the tilt switch as soon as it is switched on
- **GIVEN** the tilt switch off, the TV portrait, and a pin that reads open
- **WHEN** the tilt switch is switched on and 2 seconds pass
- **THEN** the box saves landscape
- **AND** once it is switched off again, it stops reading the pin and leaves the TV as the website says

#### Scenario: a tilt switch that reads the wrong way round is followed the other way
- **GIVEN** the tilt switch on and said to read the wrong way round (closed while landscape)
- **WHEN** the switch is closed, then open for 2 seconds
- **THEN** the box saves landscape, then portrait
- **AND** told it reads the usual way round while it stays open, it saves landscape within 2 seconds

#### Scenario: a tilt switch that can't be read is logged once
- **GIVEN** the tilt switch on and a pin that can't be read
- **WHEN** the box runs for several seconds
- **THEN** it logs `WARNING: Couldn't read the tilt switch on GPIO17: ...` once, and the TV stays as it was

#### Scenario: the box reads the tilt switch with the pin pulled up
- **WHEN** the box reads the switch on GPIO17
- **THEN** it runs `gpioget --bias=pull-up --numeric GPIO17`
- **AND** takes `0` as closed, `1` as open, and anything else, or a failure, as unreadable

#### Scenario: setup lets the box read the tilt switch
- **WHEN** setup runs
- **THEN** it installs `gpiod` and adds the box's user to the `gpio` group

### Requirement: Puts each picture on the TV as soon as it is drawn
The box SHALL have mpv keep at most one drawn frame waiting to be shown, so a photo (drawn only once or twice) reaches the TV as soon as mpv draws it, rather than waiting until later frames push it out.

#### Scenario: the box sends each picture to the TV as soon as it is drawn
- **GIVEN** the shipped configuration
- **WHEN** the box starts mpv
- **THEN** mpv is told to keep at most one drawn frame waiting (`--swapchain-depth=1`)

### Requirement: Plays only what fits the TV
Of the items picked to play, the box SHALL play only those the TV's shape (portrait while the TV is portrait, landscape while it is landscape); square items SHALL play either way. An item's shape SHALL be the tag `portrait` or `landscape` when it has exactly one, otherwise its measured shape after its rotation. A shape tag SHALL NOT change how a photo is fitted.

#### Scenario: only items the TV's shape play
- **GIVEN** the uploads `00001-tall.jpg`, `00002-tall.mp4` (portrait), `00003-wide.jpg` and `00004-wide.mp4` (landscape)
- **WHEN** the box plays the tag `upload` with the TV portrait
- **THEN** only the tall photo and video are queued
- **AND** with the TV landscape, only the wide photo and video

#### Scenario: a shape tag decides which way an item plays
- **GIVEN** the uploads `00001-tall.jpg`, `00002-wide.mp4` tagged `portrait`, and `00003-wide.jpg`
- **WHEN** the box plays the tag `upload` with the TV portrait
- **THEN** the tall photo and the wide video are queued, the video with `panscan=0`
- **AND** with the TV landscape, only the wide photo

#### Scenario: a photo tagged with the other shape is shown whole
- **GIVEN** the TV portrait and the uploads `00001-wide.jpg` tagged `portrait` and `00002-tall.jpg`
- **WHEN** the box plays the tag `upload`
- **THEN** the wide photo is queued with `panscan=0` and the tall one with `panscan=1.0`

#### Scenario: an item tagged both portrait and landscape keeps its measured shape
- **GIVEN** the TV portrait and the uploads `00001-tall.jpg` and `00002-wide.jpg` tagged both `portrait` and `landscape`
- **WHEN** the box plays the tag `upload`
- **THEN** only the tall photo is queued

### Requirement: Items that can't be measured need a shape tag
An item whose shape can't be measured and that has no shape tag SHALL NOT play, and leaving it out SHALL be logged once.

#### Scenario: an item that can't be measured doesn't play until it has a shape tag
- **GIVEN** the TV portrait and the uploads `00001-broken.jpg` (not measurable) and `00002-wide.jpg` (landscape)
- **WHEN** the box plays the tag `upload`
- **THEN** nothing is queued, and the box logs once `WARNING: Leaving out 00001-broken.jpg in #upload: it can't be measured. Tag it portrait or landscape to play it.`
- **AND** once `00001-broken.jpg` is tagged `portrait`, it is queued

### Requirement: Shows black when nothing is the TV's shape
When none of the picked items is the TV's shape, the box SHALL show black, and log that once, until something is or the TV is turned back.

#### Scenario: with nothing the TV's shape, the screen is black
- **GIVEN** the uploads `00001-a.jpg` and `00002-b.mp4`, both portrait, playing on the TV portrait
- **WHEN** the TV is turned landscape
- **THEN** the screen goes black and nothing is queued
- **AND** the box logs `Nothing in #upload is landscape. Showing black until something is, or the TV is turned back.` once
- **AND** turned back to portrait, they play again

### Requirement: Keeps its address on the TV while something plays
While something plays and the address code is switched on, the box SHALL keep a QR code of its website's address (`http://<its IPv4 address>/`) on top of the picture in the viewer's bottom-right corner, left up from item to item without being redrawn. It SHALL also keep it up while the screen is black because nothing in what is playing (an override or a scheduled playlist) is there or fits the TV, redrawing it there only for a new address. It SHALL take it away only when switched off, with no address, or on a black chosen on the website or by the schedule (nothing playing) unless the box is set to keep it up on a dark screen, and put it back straight away after a turn or being switched back on. It SHALL also take it away while the picture of a page whose website hides the address code is on screen, and draw it again as soon as the next item that isn't one starts.

#### Scenario: the address code stays up while items play
- **GIVEN** the box at 10.0.0.25 with the address code on, playing the uploads a and b, 10 seconds each
- **WHEN** a starts, and a minute passes with a and b taking turns
- **THEN** mpv is told to draw the code of `http://10.0.0.25/` when a starts
- **AND** it is up every second of that minute, and is not drawn again as each item starts

#### Scenario: the address code sits bottom-right however the TV faces
- **GIVEN** a 1920×1080 panel and a 120-pixel code
- **WHEN** the picture is turned 0, 90, 180 or 270 degrees
- **THEN** the code is drawn 24 pixels in from the panel's bottom-right, bottom-left, top-left or top-right corner, in that order

#### Scenario: the address code is a QR code of the box's address
- **GIVEN** `qrencode`'s text output for `http://10.0.0.25/`
- **WHEN** the box makes the code
- **THEN** each dark module is black and each light one white, every module the same whole number of pixels, inside a white border two modules wide
- **AND** the whole code is at most 120 pixels square

#### Scenario: the address code follows a new address
- **GIVEN** the box showing the code of `http://10.0.0.25/`
- **WHEN** the router gives it 10.0.0.31 and the next item starts
- **THEN** the code drawn is of `http://10.0.0.31/`

#### Scenario: no address code without an address or when switched off
- **GIVEN** the box with no network address, or with the address code switched off
- **WHEN** an item plays
- **THEN** no code is drawn
- **AND** once it is switched back on, it is drawn within a second and stays up

#### Scenario: no address code on a black screen chosen on the website or by the schedule
- **GIVEN** the box showing the address code
- **WHEN** black is picked by hand, or nothing is scheduled, with the dark-screen switch off
- **THEN** the screen is black and the code is taken away straight away, and stays away

#### Scenario: the address code stays up on a black screen when nothing fits
- **GIVEN** the box showing the address code, playing portrait uploads
- **WHEN** the TV is turned landscape, so nothing playing fits and the screen goes black
- **THEN** the code is drawn again in the new corner straight away, and stays up without being redrawn
- **AND** a new address draws it again for that address, and no address takes it away
- **AND** with every upload removed, the code is up on the black screen from the start

#### Scenario: setup installs qrencode for the address code
- **GIVEN** a fresh box
- **WHEN** setup runs
- **THEN** it installs `qrencode`

#### Scenario: the address code stays up on a dark screen when the box is set to
- **GIVEN** the box at 10.0.0.25 with the address code on and "keep the address up when the screen is dark" on
- **WHEN** nothing is scheduled, and then black is picked by hand
- **THEN** the code of `http://10.0.0.25/` is drawn on the black screen and stays up without being redrawn
- **AND** it moves to the new corner when the TV is turned, and goes when the address code is switched off

#### Scenario: the address code steps aside for a page that hides it
- **GIVEN** the box at 10.0.0.25 with the address code on, playing a playlist of the upload a and the website `https://example.com/sign`, which hides the address code
- **WHEN** a plays, then the page's picture, then a again
- **THEN** the code is up while a plays, taken away when the page's picture starts, and drawn again when a starts

#### Scenario: a page that doesn't hide the address code keeps it
- **GIVEN** the same box playing the upload a and the website `https://example.com/news`, which doesn't hide it
- **WHEN** a plays, then the page's picture, then a again
- **THEN** the code stays up the whole time and is drawn only once

#### Scenario: a page shown with another playlist that hides it
- **GIVEN** the box playing Cafe and Morning together, both with the website `https://example.com/sign`, only Cafe's hiding the address code
- **WHEN** the page's picture is on screen
- **THEN** the code is taken away

### Requirement: Turns the picture over when it is flipped
The box SHALL turn the picture 180 degrees more than `rotate` (portrait) or `landscapeRotate` (landscape) while the picture is turned over for the way the TV faces, as saved from the website, separately for portrait and for landscape; with nothing saved, neither is turned over. When that changes, the box SHALL turn the picture straight away without restarting, keep the item on screen, and log `Screen: <way>, turned over (the picture turned <degrees> degrees).` A box started with the picture turned over SHALL turn it before anything plays. A saved setting that can't be read SHALL be logged once and treated as nothing turned over.

#### Scenario: the box turns the picture over when it is flipped on the website
- **GIVEN** the TV portrait, playing uploads
- **WHEN** the picture is saved as turned over for portrait
- **THEN** mpv turns the picture by `rotate` plus 180 degrees (90 as shipped), once
- **AND** the box logs `Screen: portrait, turned over (the picture turned 90 degrees).`
- **AND** the same item stays on screen and nothing is queued again
- **AND** when it is saved as not turned over, mpv turns the picture by `rotate` again

#### Scenario: a box started with the picture flipped turns it over straight away
- **GIVEN** the picture saved as turned over for portrait, and the TV portrait
- **WHEN** the box starts
- **THEN** mpv turns the picture by `rotate` plus 180 degrees before anything plays

#### Scenario: a flip for one way of the TV leaves the other alone
- **GIVEN** the picture saved as turned over for portrait only, and the TV landscape
- **WHEN** the box plays
- **THEN** mpv turns the picture by `landscapeRotate`
- **AND** when it is also saved as turned over for landscape, by `landscapeRotate` plus 180 degrees

#### Scenario: the box ignores a flip setting it can't read
- **GIVEN** the saved flip setting is not JSON
- **WHEN** the box plays for two seconds
- **THEN** the picture stays turned by `rotate`, and `WARNING: Couldn't read <videoRoot>/flip.json: not turning the picture over.` is logged once

### Requirement: Shrinks photos too big for the box's graphics
The box SHALL have mpv shrink a photo more than 4096 pixels wide or high (as measured, after its EXIF orientation) as it loads, to fit within 4096 × 4096 with its shape and orientation kept, since the Pi's graphics can't show a bigger picture. Photos up to 4096 on both sides, and videos, SHALL be loaded without this. The shrink and any flip SHALL go to mpv as one filter graph, length-quoted (`vf=%N%lavfi=[…]`) so its commas are kept.

#### Scenario: a photo too big for the box's graphics is shrunk as it loads
- **GIVEN** the TV portrait and the uploads `00001-huge.jpg` (4284 × 5712), `00002-a.jpg` (a small portrait photo) and `00003-b.mp4`
- **WHEN** the box plays the tag `upload`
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
- **WHEN** the box plays the tag `upload`
- **THEN** mpv is given the mirrored photo with `vf=%13%lavfi=[vflip]` after its `panscan`
- **AND** the other photo without it

### Requirement: Takes a picture of the TV
The player SHALL, when asked, have mpv save what it draws on the TV (the picture as turned for the TV, with the address code and the time and weather strip when they are up) as a JPEG in `/run/tvbox/tv.jpg`, and answer with its bytes and how far mpv turns the picture. When mpv can't take one or the file can't be read, it SHALL answer nothing and log `WARNING: Couldn't take a picture of the TV: <why>`.

#### Scenario: the box takes a picture of what is on the TV
- **GIVEN** a box playing with the TV portrait
- **WHEN** it is asked for a picture of the TV
- **THEN** mpv is told `screenshot-to-file /run/tvbox/tv.jpg window`
- **AND** the answer is that file's bytes, turned 270
- **AND** with the TV landscape it is turned 0, and with portrait turned over it is turned 90

#### Scenario: no picture of the TV when mpv can't take one
- **GIVEN** something playing, and mpv refusing to take a screenshot
- **WHEN** the box is asked for a picture of the TV
- **THEN** it answers nothing and logs `WARNING: Couldn't take a picture of the TV: ` with mpv's reason

### Requirement: Asks the TV to show the box when something starts
Whenever the box starts showing a playlist after black or another playlist (at start-up, from a schedule, an override or Play), it SHALL ask the TV over HDMI-CEC to turn on (Image View On) and show the box's input (Active Source, with the box's physical address), on the first HDMI port whose TV acknowledges, and log `TV: asked it to turn on and show the box (HDMI-CEC on <device>).`. It SHALL NOT ask while black, or again during the same playlist once the TV has been seen on.

#### Scenario: the box asks the TV to show it when something starts playing
- **GIVEN** a box whose TV answers over HDMI-CEC and then says it is on, and Halloween kid scheduled now
- **WHEN** the box starts
- **THEN** it asks the TV once and logs `TV: asked it to turn on and show the box (HDMI-CEC on /dev/cec0).`
- **AND** while Halloween kid keeps playing it doesn't ask again
- **AND** when an override moves it to black and back to a playlist, it asks once more

#### Scenario: the box doesn't ask the TV while black
- **GIVEN** a box whose TV answers over HDMI-CEC
- **WHEN** nothing is scheduled and the window stays black
- **THEN** the TV is never asked

### Requirement: Copes with a TV that doesn't answer over HDMI-CEC
One ask SHALL run at a time, without holding up what plays. A TV that doesn't answer SHALL be logged once (`WARNING: Couldn't ask the TV to show the box: <why>`) until an ask works. A box with no HDMI-CEC device SHALL log `TV: no HDMI-CEC here, so the TV isn't asked to show the box.` once and ask nothing. Setup SHALL install `cec-ctl` (v4l-utils).

#### Scenario: a TV that doesn't answer is logged once
- **GIVEN** a box whose TV doesn't acknowledge
- **WHEN** two shows start one after the other
- **THEN** `WARNING: Couldn't ask the TV to show the box: <why>` is logged once
- **AND** once an ask works, the success is logged

#### Scenario: a box with no HDMI-CEC asks no TV
- **GIVEN** a box with no /dev/cec device
- **WHEN** two shows start
- **THEN** `TV: no HDMI-CEC here, so the TV isn't asked to show the box.` is logged once and nothing else about the TV

#### Scenario: the box sends the TV the HDMI-CEC commands for its input
- **GIVEN** two HDMI ports, the first with no TV (its command not acknowledged) and the second at physical address 2.0.0.0
- **WHEN** the TV is asked to show the box
- **THEN** `cec-ctl` claims a playback address on each port named after the box and sends Image View On to the TV (address 0)
- **AND** on the second port it then sends Active Source with phys-addr 2.0.0.0 to all, and the answer names that port

#### Scenario: setup installs the HDMI-CEC tools
- **GIVEN** a fresh box
- **WHEN** setup runs
- **THEN** it installs v4l-utils

### Requirement: Turns the TV off when the box goes black
Whenever the box's screen goes black with its clock set (at start-up with nothing to show, or when a schedule, an override or Play ends), it SHALL ask the TV over HDMI-CEC to go to standby, whatever input the TV is on, on the first HDMI port whose TV acknowledges, and log `TV: turned it off for black (HDMI-CEC on <device>).`. It SHALL ask once per stretch of black and not while waiting for the clock.

#### Scenario: the box turns the TV off when it goes black
- **GIVEN** a box whose TV answers over HDMI-CEC, and Halloween kid scheduled now
- **WHEN** an override moves it to black, the box ticks on while black, and the override is cleared
- **THEN** it asks the TV to turn off once and logs `TV: turned it off for black (HDMI-CEC on /dev/cec0).`
- **AND** when Halloween kid starts again it asks the TV to turn on

#### Scenario: the box turns the TV off at start-up with nothing scheduled
- **GIVEN** a box whose TV answers over HDMI-CEC, and nothing scheduled now
- **WHEN** the box starts and ticks on
- **THEN** it asks the TV to turn off once and never to turn on

#### Scenario: the box doesn't turn the TV off before the clock is set
- **GIVEN** a box whose clock isn't set yet
- **WHEN** it ticks
- **THEN** the TV isn't asked to turn off until the clock is set

### Requirement: Turns the TV on and off in the order wanted
Asks to turn the TV on and off SHALL run one at a time, in the order wanted, without holding up what plays; the next show SHALL turn the TV back on. A TV that doesn't turn off SHALL be logged once per reason (`WARNING: Couldn't turn the TV off: <why>`).

#### Scenario: a show starting while the TV is being turned off still turns it on
- **GIVEN** a box going black whose ask to turn the TV off hasn't finished
- **WHEN** a show starts
- **THEN** once the off ask finishes, the TV is asked to turn on

#### Scenario: a TV that doesn't turn off is logged once
- **GIVEN** a box whose TV doesn't acknowledge
- **WHEN** the box goes black twice
- **THEN** `WARNING: Couldn't turn the TV off: <why>` is logged once

#### Scenario: the box sends the TV the HDMI-CEC standby command
- **GIVEN** two HDMI ports, the first with no TV and the second at physical address 2.0.0.0
- **WHEN** the TV is turned off
- **THEN** `cec-ctl` claims a playback address on each port named after the box and sends Standby to the TV (address 0), and the answer names the second port

### Requirement: Turns the TV on and off with a device's power
While roboPower is switched on for the box on its website (off as shipped, and off when what is saved can't be read, logged once), the box SHALL ask the TV over HDMI-CEC to turn on and show the box as soon as a reading is above the threshold, and to go to standby once readings have stayed at or below it for 5 seconds (at once when it starts following: at start-up, or just switched on). If readings stop and come back, the 5 seconds SHALL start again. It SHALL ask each once per change, and shows starting or the screen going black SHALL NOT turn the TV on or off: this takes the place of "Asks the TV to show the box when something starts" and "Turns the TV off when the box goes black" while it is on. Switched off on the website, the shows SHALL have the TV again at once: on if one is playing, off if black.

#### Scenario: the TV turns on when the device draws power
- **GIVEN** roboPower on with threshold 200, the TV off because the device has been reading 15, and black scheduled (October 20, 2026 at 11:30 PM)
- **WHEN** a reading of 1712 arrives
- **THEN** the box asks the TV to turn on and show the box, and logs `TV: turned it on, the device is drawing power (1712) (HDMI-CEC on /dev/cec0).`
- **AND** further readings above 200 ask nothing more

#### Scenario: the TV turns off 5 seconds after the device stops drawing power
- **GIVEN** roboPower on with threshold 200, the device reading 1712 and the TV turned on for it
- **WHEN** readings of 15 arrive for 4 seconds, then for one second more
- **THEN** the TV is asked nothing during the 4 seconds, then asked once to go to standby, logging `TV: turned it off, the device stopped drawing power (HDMI-CEC on /dev/cec0).`

#### Scenario: a short drop in the device's power leaves the TV on
- **GIVEN** roboPower on with threshold 200 and the TV turned on for the device
- **WHEN** readings of 15 arrive for 3 seconds, then 1712 again, then 15 for another 4 seconds
- **THEN** the TV is never asked to turn off

#### Scenario: the TV starts off when the device isn't drawing power
- **GIVEN** roboPower on with threshold 200 and Halloween kid scheduled now (October 20, 2026 at 6 PM)
- **WHEN** the box starts and its first reading is 15
- **THEN** Halloween kid plays, and the TV is asked once to go to standby and never to turn on

#### Scenario: switching roboPower on takes the TV from the shows at once
- **GIVEN** nothing saved about roboPower, the device reading 15, and Halloween kid playing with the TV turned on for it
- **WHEN** roboPower is switched on on the website
- **THEN** the TV is asked once to go to standby, without waiting 5 seconds, and Halloween kid plays on

#### Scenario: shows starting and stopping leave the TV to the device
- **GIVEN** roboPower on, the device drawing power and the TV turned on for it, with Halloween kid playing
- **WHEN** an override moves it to black, and is cleared again
- **THEN** the TV is asked nothing more

#### Scenario: a box that stops hearing from roboPower leaves the TV as it is
- **GIVEN** roboPower on and the TV turned on for the device
- **WHEN** no reading arrives for 10 seconds, and then for minutes more
- **THEN** the TV is asked nothing, and `WARNING: No reading from roboPower for 10 seconds: leaving the TV as it is.` is logged once
- **AND** when readings of 15 come back, `roboPower: reading again.` is logged, and the TV is asked to go to standby only once they have come for 5 seconds

#### Scenario: a box with roboPower off turns the TV on and off with the shows
- **GIVEN** nothing saved about roboPower (as shipped), and readings of 1712
- **WHEN** Halloween kid plays, then an override moves it to black
- **THEN** the TV is asked to turn on when it starts and off when it goes black, as without roboPower

#### Scenario: a box that can't read its roboPower setting doesn't follow it
- **GIVEN** what is saved about roboPower isn't JSON, and readings of 15
- **WHEN** Halloween kid plays
- **THEN** it logs `WARNING: Couldn't read <videoRoot>/power.json: not following roboPower.` once, and the TV is asked to turn on for the show and not off for the device

#### Scenario: switching roboPower off gives the TV back to the shows
- **GIVEN** roboPower on, Halloween kid playing, and the TV turned off because the device isn't drawing power
- **WHEN** roboPower is switched off on the website
- **THEN** the TV is asked once to turn on and show the box, and after an override to black, off

### Requirement: Reads roboPower over USB
The box SHALL read roboPower from its USB serial port (a Particle device under `/dev/serial/by-id`, or else `/dev/ttyACM0`) as lines of `{"power":<number>}`, keeping the latest number and when it arrived. Other lines SHALL be ignored. A port that is missing or closes SHALL be tried again every 5 seconds, and one that sends no reading for 30 seconds SHALL be let go and tried again the same way, without filling the log, and without a word in it while roboPower is switched off.

#### Scenario: the box reads roboPower's lines
- **GIVEN** roboPower's port sends `{"power":15}`, a line that isn't JSON, `{"power":"x"}`, and `{"power":1712}`, the last split across two reads
- **WHEN** the box reads it
- **THEN** its latest reading is 15 and then 1712, with the time each arrived

#### Scenario: the box finds roboPower's port
- **GIVEN** `/dev/serial/by-id` holds `usb-Particle_Photon_3a0021-if00`
- **WHEN** the box looks for roboPower
- **THEN** it opens that port, and with no such entry it opens `/dev/ttyACM0`
- **AND** when the port closes or can't be opened, it tries again 5 seconds later and logs `roboPower: no USB port (<why>).` only once until it reads again
- **AND** while roboPower is switched off it logs nothing about the port

#### Scenario: a port that sends no readings is let go and looked for again
- **GIVEN** something that isn't roboPower on `/dev/ttyACM0`
- **WHEN** 30 seconds pass without a reading, and roboPower is then plugged in
- **THEN** the box lets that port go, logs `roboPower: no USB port (/dev/ttyACM0 sends no readings).`, and 5 seconds later opens roboPower's
- **AND** a port that keeps sending readings is kept

#### Scenario: a port that can't be opened is said once and never stops the player
- **WHEN** the port isn't there, isn't a serial port, or the box has no file descriptors left to open it with
- **THEN** the reader is told why, once, and the player carries on

### Requirement: Setup lets the box read roboPower
Setup SHALL let the box's service read USB serial ports, so a roboPower plugged in later is read without running setup again.

#### Scenario: setup lets the box read roboPower
- **WHEN** setup runs
- **THEN** it adds the box's user to the `dialout` group, the service runs with it, and the sensor reader is copied to `/opt/tvbox`

### Requirement: Puts a screen without HDMI-CEC to sleep for roboPower
When roboPower's device has stopped drawing power and the screen doesn't answer HDMI-CEC's standby (or the box has no HDMI-CEC), the box SHALL stop playing and turn its picture signal off, so a monitor goes to sleep. The signal SHALL come back, with what should be playing then, as soon as the device draws power or roboPower is switched off. If it can't be turned off, or comes back by itself, the box SHALL play on and log why. A screen that answers SHALL keep its signal.

#### Scenario: a monitor goes to sleep when the device stops drawing power
- **GIVEN** roboPower on with threshold 200, Halloween kid playing, and a screen that doesn't answer HDMI-CEC
- **WHEN** readings of 15 have come for 5 seconds after one of 1712
- **THEN** playing stops, the picture signal is turned off once, and `TV: turned its picture signal off, the device stopped drawing power.` is logged
- **AND** the website still says `Halloween kid (scheduled until 7:30 PM)`

#### Scenario: a monitor wakes when the device draws power
- **GIVEN** the picture signal turned off for roboPower while the second of three videos played
- **WHEN** a reading of 1712 arrives
- **THEN** on the same tick the signal is back, the videos carry on from where they were, and `TV: turned its picture signal back on.` is logged

#### Scenario: a monitor sleeps and wakes while the box is black
- **GIVEN** roboPower on, black scheduled, and a screen that doesn't answer HDMI-CEC
- **WHEN** the device stops drawing power for 5 seconds, and then draws power again
- **THEN** the signal is turned off with nothing drawn, and then comes back as a black picture, with the address code if it is kept up while dark

#### Scenario: a TV that answers HDMI-CEC keeps its picture signal
- **GIVEN** roboPower on and a TV that answers HDMI-CEC
- **WHEN** the device stops drawing power for 5 seconds
- **THEN** the TV is asked to go to standby, the signal stays on and Halloween kid plays on

#### Scenario: a box with no HDMI-CEC puts its screen to sleep
- **GIVEN** roboPower on and a box with no HDMI-CEC device
- **WHEN** the device stops drawing power, time after time
- **THEN** the picture signal is turned off each time, with the show set aside first

#### Scenario: a device back on before the screen has answered keeps the picture
- **GIVEN** the box waiting for the screen's answer to standby
- **WHEN** a reading of 1712 arrives first, and then the screen turns out not to answer
- **THEN** the picture signal stays on

#### Scenario: switching roboPower off wakes the monitor
- **GIVEN** the picture signal turned off for roboPower
- **WHEN** roboPower is switched off on the website
- **THEN** the signal is back on the next tick, and Halloween kid plays

#### Scenario: a box that can't turn the picture signal off plays on
- **GIVEN** roboPower on, a screen that doesn't answer HDMI-CEC, and a box whose signal can't be turned off
- **WHEN** the device stops drawing power for 5 seconds
- **THEN** Halloween kid plays, and `WARNING: Couldn't turn the picture signal off: <why>` is logged once for the same reason

#### Scenario: a picture signal that comes back by itself is used
- **GIVEN** the picture signal turned off for roboPower
- **WHEN** what holds it off ends by itself
- **THEN** Halloween kid plays on the next tick, and `WARNING: Couldn't keep the picture signal off.` is logged

#### Scenario: a monitor that isn't there when the device draws power is tried until it is
- **GIVEN** the picture signal turned off for roboPower, and a monitor that has dropped off the HDMI port since
- **WHEN** the device draws power, and the monitor is back some seconds later
- **THEN** nothing is queued meanwhile, `WARNING: The screen isn't there to turn back on. Trying until it is.` is logged once, and Halloween kid plays within a tick or two of the monitor being back

#### Scenario: black doesn't put a monitor to sleep without roboPower
- **GIVEN** roboPower off and a screen that doesn't answer HDMI-CEC
- **WHEN** an override moves Halloween kid to black
- **THEN** the picture signal stays on

#### Scenario: a sleeping monitor has no picture to show on the website
- **GIVEN** the picture signal turned off for roboPower
- **WHEN** the website asks for a picture of the TV
- **THEN** there is none, and nothing is logged about it

#### Scenario: kmsblank holds the signal off until it is let go
- **WHEN** the box turns the signal off
- **THEN** it counts as off once `kmsblank` has held the screen for half a second, stays off until let go, and is free again when letting go finishes
- **AND** one that ends well at once is started again with `-w`, as newer versions need
- **AND** a `kmsblank` that is missing, or ends in that half second otherwise, is a failure that gives its reason

### Requirement: Setup lets the box turn the picture signal off
Setup SHALL install what turns the picture signal off.

#### Scenario: setup lets the box turn the picture signal off
- **WHEN** setup runs
- **THEN** it installs `kms++-utils`, and the code that uses it is copied to `/opt/tvbox`

### Requirement: Looks whether the TV came on for a show
After asking the TV to turn on for a show, the box SHALL ask it for its power status every 30 seconds, 8 times at most, one at a time with the asks and without holding up what plays. Once the TV says it is on, the box SHALL send it Active Source one more time and stop these looks. When it had to ask again it SHALL then log `TV: it's on now, after being asked <n> times.`

#### Scenario: a TV that came on is told once more to show the box
- **GIVEN** a box whose TV was asked to turn on for Halloween kid on October 20, 2026 at 6 PM
- **WHEN** the TV says 30 seconds later that it is on
- **THEN** it is told once more to show the box, and nothing is logged
- **AND** it isn't looked at again for 2 minutes

#### Scenario: the box asks the TV for its power over HDMI-CEC
- **GIVEN** two HDMI ports, the first with no TV and the second at physical address 2.0.0.0
- **WHEN** the TV is asked for its power
- **THEN** `cec-ctl` claims a playback address on each port and sends Give Device Power Status to the TV (address 0)
- **AND** the answer names the second port and its `pwr-state`: on, standby, to-on or to-standby, or none when the TV gives none

#### Scenario: the box tells the TV to show its input
- **GIVEN** a TV at physical address 2.0.0.0 on /dev/cec1
- **WHEN** it is told to show the box
- **THEN** `cec-ctl` sends Active Source with phys-addr 2.0.0.0 to all on that port

### Requirement: Asks again when the TV didn't come on
At every second look, so 1, 2 and 3 minutes after the first ask, the box SHALL ask the TV again to turn on and show the box if it says it is off or turning off, or doesn't acknowledge. A TV that acknowledges but has never said SHALL be asked again once, and these looks end. At the last look, 4 minutes after the first ask, the box SHALL ask nothing, and log a TV that says it is off: `WARNING: The TV still says it's off, after being asked <n> times to turn on.`

#### Scenario: a TV that is still off is asked again
- **GIVEN** a box whose TV was asked to turn on for Halloween kid
- **WHEN** the TV says it is off for the first minute, and then that it is on
- **THEN** it is asked again once, a minute after the first ask, logging `TV: it was still off, so asked it again to turn on and show the box (HDMI-CEC on /dev/cec0).`
- **AND** half a minute later the log says `TV: it's on now, after being asked 2 times.`

#### Scenario: a TV that never comes on is given up on
- **GIVEN** a box whose TV acknowledges but always says it is off
- **WHEN** Halloween kid plays for 6 minutes
- **THEN** the TV is asked to turn on 4 times in the first 4 minutes, a minute apart
- **AND** `WARNING: The TV still says it's off, after being asked 4 times to turn on.` is logged once, 4 minutes after the first ask

#### Scenario: a TV still turning on is left to it
- **GIVEN** a box whose TV was asked to turn on for Halloween kid
- **WHEN** it says for a minute and a half that it is turning on, and then that it is on
- **THEN** it isn't asked to turn on again

#### Scenario: a TV that doesn't say whether it's on is asked once more
- **GIVEN** a box whose TV acknowledges but never says whether it is on
- **WHEN** Halloween kid plays for 3 minutes
- **THEN** the TV is asked to turn on twice, a minute apart, the second logging `TV: it doesn't say whether it's on, so asked it again to turn on and show the box (HDMI-CEC on /dev/cec0).`

#### Scenario: a TV that misses one look is still looked at
- **GIVEN** a TV that says it is off, then once gives no status, then says it is off again
- **WHEN** Halloween kid plays for 6 minutes
- **THEN** the box goes on looking, and asks it again at the minutes it says it is off

#### Scenario: a TV that didn't answer is asked again
- **GIVEN** a box whose TV doesn't acknowledge the first ask or any look
- **WHEN** it acknowledges the ask a minute later, and says it is on from then on
- **THEN** `WARNING: Couldn't ask the TV to show the box: <why>` is logged once, then `TV: it hadn't answered, so asked it again to turn on and show the box (HDMI-CEC on /dev/cec0).`
- **AND** a TV that never acknowledges is asked 4 times in the first 6 minutes, with no other warning

### Requirement: Stops looking when the TV is no longer wanted on
The box SHALL stop looking at the TV, and act on no answer still on its way, when the box goes black, when the TV is asked to turn off, when roboPower takes over the TV, and when another show starts (which starts the looking afresh). It SHALL NOT look for roboPower's device, nor on a box with no HDMI-CEC.

#### Scenario: a TV is no longer looked at once the box is black
- **GIVEN** a box whose TV was asked to turn on 20 seconds ago
- **WHEN** an override moves the box to black
- **THEN** the TV is asked to turn off, and never looked at or asked to turn on again

#### Scenario: an answer that comes after the box went black is ignored
- **GIVEN** a box waiting for the TV's answer about its power
- **WHEN** an override moves the box to black, and the TV then answers that it is on
- **THEN** it isn't told to show the box, and is asked to turn off

#### Scenario: another show starts the looking afresh
- **GIVEN** a TV that always says it is off, asked to turn on for Halloween kid at 7:28:20 PM on October 20, 2026
- **WHEN** Halloween grownup takes over at 7:30 PM
- **THEN** the TV is asked then, and 1, 2 and 3 minutes later, and no more for Halloween kid

#### Scenario: roboPower taking over ends the looking
- **GIVEN** a box whose TV was asked to turn on for Halloween kid 10 seconds ago
- **WHEN** roboPower is switched on with no readings, and the TV says it is off
- **THEN** the TV isn't asked to turn on again
- **AND** nor is it looked at after being turned on for the device

#### Scenario: a box with no HDMI-CEC doesn't look
- **GIVEN** a box with no /dev/cec device
- **WHEN** Halloween kid plays for 10 minutes
- **THEN** the TV's power is never asked

### Requirement: Keeps the TV on for the rest of the show
Once the looks above end, the box SHALL look at the TV every 2 minutes while the show plays, in the same lane. Said to be on, it SHALL send Active Source. Off, turning off, silent or not acknowledging, it SHALL ask it again to turn on and show the box. Turning on, nothing. It SHALL log `TV: it was off during the show, so asked it again …` and `TV: it's on again.` only when that changes, and stop as the first looks do.

#### Scenario: a TV that is on is told every 2 minutes to show the box
- **GIVEN** a box whose TV said it was on 30 seconds after Halloween kid started
- **WHEN** it keeps saying so for 6 more minutes
- **THEN** it is told to show the box 2, 4 and 6 minutes after that, and nothing more is logged

#### Scenario: a TV that turns off during the show is turned on again
- **GIVEN** a box whose TV is on for Halloween kid
- **WHEN** it is turned off by hand
- **THEN** it is asked to turn on within 2 minutes, logging `TV: it was off during the show, so asked it again to turn on and show the box (HDMI-CEC on /dev/cec0).`, and again every 2 minutes without logging while it stays off
- **AND** once it says it is on, it is told to show the box and `TV: it's on again.` is logged

#### Scenario: a TV given up on is still asked every 2 minutes
- **GIVEN** a TV that always says it is off, or never says
- **WHEN** Halloween kid plays on after the first looks
- **THEN** it is asked to turn on every 2 minutes, with nothing more logged

#### Scenario: keeping the TV on stops when the box goes black
- **GIVEN** a box keeping its TV on for Halloween kid
- **WHEN** an override moves the box to black
- **THEN** the TV is asked to turn off and isn't looked at again

### Requirement: Says why the TV is black
Asked for a picture of the TV while no playlist plays, or nothing in what plays is there or fits, the player SHALL answer that the TV is black and why, and whether its address code is up. While it keeps the screen asleep with the device it follows, it SHALL answer that the TV is asleep. It SHALL NOT ask mpv or log a warning then.

#### Scenario: a black TV has no picture, and that is not a fault
- **GIVEN** black picked by hand
- **WHEN** the box is asked for a picture of the TV
- **THEN** it answers `The TV is black: nothing is on now.`
- **AND** mpv isn't asked, and no warning is logged
- **AND** just after starting, before it knows what to show, it doesn't say so

#### Scenario: a TV with nothing to play says why it is black
- **GIVEN** a playlist on now with nothing in it
- **WHEN** the box is asked for a picture of the TV
- **THEN** it answers `The TV is black: Nothing in ` and the rest of the logged reason

#### Scenario: a website with no picture yet is why the TV is black
- **GIVEN** a website playlist on now whose page can't be loaded
- **WHEN** the box is asked for a picture of the TV
- **THEN** it answers `The TV is black: its website has no picture yet.`
