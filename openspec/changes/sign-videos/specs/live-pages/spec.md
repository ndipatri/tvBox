# Spec Delta

## MODIFIED Requirements

### Requirement: A page is ready before its turn
The box SHALL load a page out of sight, and SHALL bring it up at its turn only once it has loaded. From then its videos SHALL wait, one that the page starts later too, and start when it comes up. When its turn ends they SHALL wait again, and go on from there at its next turn unless the page has been loaded again since, or the website has `wholeVideo`, whose videos start again.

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
- **GIVEN** a page of a website without `wholeVideo`, whose turn ended 10 seconds into its video, not due to be loaded again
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
