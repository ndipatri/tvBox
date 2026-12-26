# visitor-page Specification

## MODIFIED Requirements

### Requirement: The visitor page is the only one
The visitor page SHALL be the only page of the box's own website but for the owner's chat (`/chat`), which it SHALL NOT link to. Everything else SHALL be done by an agent, the chat's included, or with plain HTTP, and there SHALL be no page of settings.

#### Scenario: the visitor page is the only one
- **WHEN** a browser opens `/advanced`, where the settings page was
- **THEN** it gets 404 `Not found.`
- **AND** the visitor page has no link to it

#### Scenario: visitors aren't sent to the chat
- **WHEN** a phone opens `/`
- **THEN** the page has no link to `/chat`
