# Spec Delta

## ADDED Requirements

### Requirement: The easy page goes back to the schedule
The easy page SHALL have a **Back to the schedule** button below the card for adding pictures. A tap SHALL end what was picked, by a visitor or anyone else, and say `The TV is back to its schedule.` It SHALL delete no pictures. While pictures are being sent it SHALL be off, so the visit doesn't undo it.

#### Scenario: the easy page has a way back to the schedule
- **WHEN** a phone opens `/`
- **THEN** the page has the button **Back to the schedule**

#### Scenario: a visitor's pictures are stopped from the easy page
- **GIVEN** `photos/00001-beach.jpg` tagged `aunt-sue`, and `aunt-sue` playing until cleared
- **WHEN** **Back to the schedule** is tapped
- **THEN** nothing is picked, the page says `The TV is back to its schedule.`, and the photo is still on the box

#### Scenario: the way back waits while pictures are being sent
- **GIVEN** the easy page sending two photos
- **WHEN** they are still being sent
- **THEN** **Back to the schedule** can't be tapped, and it can once they are done or refused

#### Scenario: the easy page says when it couldn't go back
- **GIVEN** a phone that has lost the box
- **WHEN** **Back to the schedule** is tapped
- **THEN** the page says `Couldn't reach the box.`
