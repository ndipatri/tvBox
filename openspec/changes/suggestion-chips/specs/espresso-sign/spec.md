# Spec Delta

## ADDED Requirements

### Requirement: The sign's code opens the chat
The QR code on the sign, and the link in its place on a phone, SHALL open the same address as the box's own code: `/chat` on the box the sign was opened from, by the same name or number and on the website's own port.

#### Scenario: the sign's code is the box's code
- **GIVEN** a box at 10.0.0.25, and its sign opened on the TV at `http://10.0.0.25:8090/mochi-cafe/`
- **WHEN** the sign works out the address for its code, and the box for its own
- **THEN** both are `http://10.0.0.25/chat`

## REMOVED Requirements

### Requirement: The sign's code opens its form in the chat
**Reason**: Every code on the TV opens the same place, the chat. There the sign is changed by asking, or by tapping a suggestion.
**Migration**: A sign already on a box keeps its old code, which still opens its form, until the design is put on the page again. `/chat#edit=<page>` keeps working.
