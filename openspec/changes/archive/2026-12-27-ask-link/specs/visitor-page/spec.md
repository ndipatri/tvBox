## MODIFIED Requirements

### Requirement: The visitor page is the only one
The visitor page SHALL be the only page of the box's own website but for the owner's chat (`/chat`). It SHALL link to the chat only when the chat is set up. Everything else SHALL be done by an agent, the chat's included, or with plain HTTP, and there SHALL be no page of settings.

#### Scenario: the visitor page is the only one
- **WHEN** a browser opens `/advanced`, where the settings page was
- **THEN** it gets 404 `Not found.`
- **AND** the visitor page has no link to it

#### Scenario: the easy page links to a chat that is set up
- **GIVEN** a box whose chat is set up
- **WHEN** a phone opens `/`
- **THEN** below **Back to the schedule** it shows the link **Ask the box**, which opens `/chat`

#### Scenario: visitors aren't sent to the chat
- **GIVEN** a box whose chat isn't set up, or a phone that can't find out
- **WHEN** the phone opens `/`
- **THEN** the link isn't shown
