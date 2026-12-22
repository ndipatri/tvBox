# Spec Delta

## MODIFIED Requirements

### Requirement: A change to a page on the box refreshes its picture
When a hosted page's files are saved or removed, or an earlier version is put back, any website showing that page's address (by the box's name, its IP, or `127.0.0.1`, on port 8090) SHALL be due 5 seconds after the last change, and again a minute after a picture of it that failed. Other websites SHALL keep their refresh.

#### Scenario: saving to a page on the box takes its picture again
- **GIVEN** the website filter Cafe showing `http://tvbox.local:8090/cafe/`, refreshed every 60 minutes, its picture taken at 9:00 AM
- **WHEN** someone saves `cafe.json` to the page `cafe` at 9:10:00 AM, and nothing more is saved
- **THEN** a new picture of the page is taken at 9:10:05 AM and replaces the one on screen

#### Scenario: a changed page whose picture fails is tried again a minute later
- **GIVEN** the website filter Cafe showing `http://tvbox.local:8090/cafe/`, refreshed every 60 minutes, its picture taken at 9:00 AM
- **WHEN** someone saves to the page `cafe` at 9:10:00 AM, and the picture taken at 9:10:05 fails
- **THEN** another is taken at 9:11:05 AM

#### Scenario: saving to another page leaves a website's refresh alone
- **GIVEN** the website filter Cafe showing `http://tvbox.local:8090/cafe/`, refreshed every 60 minutes, its picture taken at 9:00 AM
- **WHEN** someone saves `menu.json` to the page `bakery` at 9:10:00 AM
- **THEN** no new picture of Cafe's page is taken before 10:00 AM
