## Purpose
How a web page runs on the TV: loaded out of sight, shown at its turn over its own picture, loaded again without cutting off its videos, and kept from taking over the TV.

## ADDED Requirements

### Requirement: A web page on the TV is running
While a website has its turn, the TV SHALL show the page itself, running: what moves on it moves, and its videos play by themselves, without sound. It SHALL fill the TV upright, 1080 wide on a portrait TV and 1920 on a landscape one, with no browser bars, scroll bars or pointer.

#### Scenario: a page on the TV moves
- **GIVEN** a page with a counter that goes up as it is drawn, and a video that starts by itself
- **WHEN** it has its turn
- **THEN** a second later the counter is higher and the video further on, and the browser was started without sound

#### Scenario: a page fills the TV
- **GIVEN** a page taller than the screen
- **WHEN** it is shown on a portrait TV, then on a landscape one
- **THEN** it is laid out 1080 by 1920 and then 1920 by 1080, with no bars of the browser and no scroll bar

### Requirement: A page is ready before its turn
The box SHALL load a page out of sight, and SHALL bring it up at its turn only once it has loaded. From then its videos SHALL wait, one that the page starts later too, and start when it comes up. When its turn ends they SHALL wait again, and go on from there at its next turn unless the page has been loaded again since.

#### Scenario: a page comes up at its turn
- **GIVEN** Morning playing the photo a and the website S1, whose page has loaded
- **WHEN** a's time is over
- **THEN** S1's page is in front as soon as its turn starts, without waiting for the next second
- **AND** the player is in front again when a comes back, once a is drawn

#### Scenario: a video on a page waits for the page's turn
- **GIVEN** a page that has loaded while a photo is on the TV, with a video that starts by itself and one its script starts 2 seconds later
- **WHEN** 5 seconds pass, and then the page's turn comes
- **THEN** neither has moved on in the last of those seconds, and both play once the page is up

#### Scenario: a video goes on from where it was
- **GIVEN** a page whose turn ended 10 seconds into its video, not due to be loaded again
- **WHEN** its next turn comes
- **THEN** the video goes on from 10 seconds

#### Scenario: a page is drawn while it loads behind the player
- **WHEN** a page loads while the player has the TV
- **THEN** the page is drawn as it would be on the TV, so it can be pictured and comes up whole
- **AND** the player stays on the TV all the while

#### Scenario: a page that turns up during its turn is shown then
- **GIVEN** a site whose turn has started with only its picture there
- **WHEN** its page has loaded, with some of the turn left
- **THEN** the page takes the picture's place

#### Scenario: a page that loads too late doesn't cover the next item
- **GIVEN** a site whose turn ended while its page was still loading
- **WHEN** the page has loaded, with a video on the TV
- **THEN** the video stays in front

#### Scenario: a page doesn't stay up over black
- **GIVEN** S1's page on the TV
- **WHEN** black is picked by hand, or the schedule ends
- **THEN** the TV is black within a second or two, with no page

### Requirement: The TV falls back to a page's picture
Behind a live page SHALL be the site's last picture. When the page isn't ready, stops answering for 20 seconds, or its browser stops, the TV SHALL show that picture for what is left of the turn, never black or an error of the browser's, and the box SHALL load the page again. It SHALL log `WARNING: The page <url> stopped (<why>); showing its last picture.` once until the page runs again. Videos and photos SHALL play on through it.

#### Scenario: a page whose browser stops gives way to its picture
- **GIVEN** S1's page on the TV
- **WHEN** its browser stops
- **THEN** within a second the TV shows S1's picture, the warning is logged once, and the page is loaded in a new browser

#### Scenario: a page that hangs gives way to its picture
- **GIVEN** S1's page on the TV
- **WHEN** it answers nothing for 20 seconds
- **THEN** the TV shows S1's picture, and the page is loaded again

#### Scenario: a site that refused has no live page
- **GIVEN** a site that answered with a refusal, so its note is due
- **WHEN** its turn comes
- **THEN** the note is on the TV, with no page over it

#### Scenario: a browser that won't start leaves pictures as they are
- **GIVEN** a box whose browser stops each time it is started
- **WHEN** Morning plays for an hour
- **THEN** its photos play and S1's kept picture has its turns
- **AND** the browser is tried once a minute at most, and the warning is logged once

### Requirement: Only a good load is shown live
A load that failed, or that only half arrived while a good picture is kept, SHALL NOT be shown live.

#### Scenario: a half-loaded page doesn't cover a good picture
- **GIVEN** S1 with a good picture, taking turns with photos
- **WHEN** its page is loaded again and only half arrives
- **THEN** its next turn has the page from the load before, or its good picture, and not the half-loaded page
- **AND** once it has only half loaded for an hour, the half-loaded page is shown, running

#### Scenario: a page that fails to load again keeps running
- **GIVEN** a page by itself on the TV, refreshed every minute
- **WHEN** its next two loads fail
- **THEN** the page that was up stays up, still running

### Requirement: A page isn't loaded again while its video plays
A page on the TV that is due to be loaded again SHALL stay as it is while a video on it plays, for an hour at most after it was due. A video SHALL count when it isn't paused or ended and is at least 100 by 100 pixels on the screen. A page SHALL be loaded again out of sight, and take the old one's place with no black between. A page the box hosts whose files changed SHALL be loaded again whatever plays.

#### Scenario: a page waits for its video before it is loaded again
- **GIVEN** a page by itself on the TV, refreshed every minute, with a video of 3 minutes that ends
- **WHEN** 5 minutes pass
- **THEN** the page is not loaded again in the first 3 minutes, and is within 20 seconds of the video ending

#### Scenario: a video that never ends holds a page for an hour
- **GIVEN** a page by itself on the TV, refreshed every minute, with a video that goes round and round
- **WHEN** 62 minutes pass
- **THEN** the page is loaded again once, an hour after it was due

#### Scenario: a page with no video is loaded again when due
- **GIVEN** a page by itself on the TV, refreshed every 5 minutes, with only a moving picture on it
- **WHEN** 5 minutes pass
- **THEN** the page is loaded again out of sight and takes the old one's place, and the old one is in front until then

#### Scenario: a change to a page's files doesn't wait for its video
- **GIVEN** a page the box hosts on the TV, with a video playing
- **WHEN** one of its files is saved
- **THEN** the page is loaded again 5 seconds later

### Requirement: The address code and the strip show over a live page
The box's address code, and the time and weather strip, SHALL show over a live page as they do over a picture: in the same corners, at the same size and look, up from the moment the page is, and following each change. A page SHALL NOT be able to read them, and they SHALL show whatever the page allows on itself. On a page that hides the address code there SHALL be none.

#### Scenario: the address code and the strip are over a page
- **GIVEN** a box with the address code and the strip on
- **WHEN** a page that allows nothing from elsewhere on it has its turn
- **THEN** the code and the strip are over it, 24 pixels in from the bottom corners, from the moment it is up

#### Scenario: the strip over a page keeps the time
- **GIVEN** a page on the TV with the strip over it
- **WHEN** the minute changes
- **THEN** the strip over the page says the new time

#### Scenario: a page that empties itself keeps the address code
- **GIVEN** a page on the TV that replaces all that is on it
- **WHEN** a second or two pass
- **THEN** the code and the strip are over it again

#### Scenario: a page can't find what is drawn over it
- **WHEN** a page's own script looks through all that is on it
- **THEN** it finds neither the address nor the strip's words

#### Scenario: a live page that hides the address code has none
- **GIVEN** a website with `"hideAddressCode": true`
- **WHEN** its page is on the TV
- **THEN** no address code is over it, and the strip is

### Requirement: A page can't take over the TV
A page SHALL NOT be able to put anything on the TV outside itself or its turn. A box that asks something SHALL be dismissed, a new window closed, and a download or a permission it asks for refused. Nothing a page keeps SHALL outlast its browser.

#### Scenario: a page that asks something is answered
- **GIVEN** a page that opens a box asking something each second
- **WHEN** it has its turn
- **THEN** each is dismissed, and the page goes on

#### Scenario: a page can't open a window
- **GIVEN** a page that opens another window
- **WHEN** it has its turn, and then a photo has its own
- **THEN** the window is closed, and the photo is in front

#### Scenario: a page can't put a file on the box
- **WHEN** a page starts a download, or asks for the camera or where the box is
- **THEN** nothing is saved, and it is refused

#### Scenario: a page keeps nothing on the box
- **GIVEN** a page that set a cookie
- **WHEN** the box starts again and shows it
- **THEN** the cookie is gone

### Requirement: Pages use only what they need of the box
The box SHALL run no browser for pages while nothing that plays has a website, and at most two at a time. A note, and an agent's look at a page, are pictures made by themselves and don't count. A browser that has run for a day SHALL be replaced while it is out of sight.

#### Scenario: a box that plays no website runs no browser
- **GIVEN** a box playing Morning, with a website
- **WHEN** the schedule moves to a playlist of videos only
- **THEN** within 10 seconds no browser runs

#### Scenario: a long round of pages uses two browsers
- **GIVEN** a playlist of 10 websites and nothing else
- **WHEN** it has gone round twice
- **THEN** there were never more than two browsers at a time, and each page was up for its turn

#### Scenario: a browser is replaced after a day
- **GIVEN** a browser that has run for 24 hours, with its page on the TV
- **WHEN** the page's turn ends
- **THEN** a new one is started for the page's next turn
