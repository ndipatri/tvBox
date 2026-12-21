## MODIFIED Requirements

### Requirement: A page that can't be loaded
When a site's page can't be loaded (Chromium fails, takes over 60 seconds, or saves no picture), the box SHALL keep that site's last picture, or leave the site out (black, for a filter of only that site) when there is none yet, and log `WARNING: Couldn't load <url> for <filter>: <why>` once until a load works again, then `Loaded <url> for <filter> again.` It SHALL keep trying on the refresh. A site with no picture yet (at any shape) SHALL be tried again a minute after a failed load ends, whatever its refresh.

#### Scenario: a page that stops loading keeps its last picture
- **GIVEN** Weather showing, refreshed every minute
- **WHEN** the next two loads fail, then one works
- **THEN** the first picture stays on screen through the failures
- **AND** the warning is logged once, then `Loaded https://example.com/weather for Weather again.`, and the new picture replaces the old

#### Scenario: a page that never loads leaves the screen black
- **GIVEN** the website filter Weather, whose page can't be loaded
- **WHEN** Weather starts playing
- **THEN** mpv shows nothing (black)
- **AND** the warning is logged once

#### Scenario: a website whose first picture fails is tried again within a minute
- **GIVEN** Weather, refreshed every 60 minutes, whose first load fails
- **WHEN** a minute passes
- **THEN** its page is loaded again, not after 60 minutes
- **AND** once that load works, the picture is on screen
- **AND** after it has a picture, a failed load waits for the 60-minute refresh before the next try

#### Scenario: a website with no picture is tried again a minute after the failed load ended
- **GIVEN** Weather, refreshed every 60 minutes, whose first load takes 50 seconds and fails
- **WHEN** 59 seconds pass after it failed
- **THEN** its page has not been loaded again
- **AND** a second later it is

#### Scenario: a website whose picture fails after the TV is turned keeps its old picture
- **GIVEN** Weather, refreshed every 60 minutes, showing its portrait picture
- **WHEN** the TV is turned to landscape and the landscape load fails
- **THEN** the portrait picture stays in the round
- **AND** the page is not loaded again until its refresh
