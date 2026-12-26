# espresso-sign Specification

## ADDED Requirements

### Requirement: The phone app links to the box's chat
The phone app SHALL have a link, **Ask the box**, to `/chat` on the box it was opened from, by the same name or number and on the website's own port.

#### Scenario: the phone app opens the chat on its own box
- **GIVEN** the phone app opened at `http://10.0.0.25:8090/mochi-cafe/grind.html`
- **WHEN** its link **Ask the box** is read
- **THEN** it goes to `http://10.0.0.25/chat`
