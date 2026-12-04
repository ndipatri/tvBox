## MODIFIED Requirements

### Requirement: Switches the address code on the TV
The website SHALL let anyone on the box's network switch the address code on the TV on or off, and switch whether it stays up when the screen is dark, with no PIN, each saved on the box without changing the other (the code on, and off on a dark screen, when never set), and SHALL show the box's address as text beside the switches.

#### Scenario: the address code is on until switched off
- **GIVEN** a box where the address code was never switched
- **WHEN** the page asks for `GET /api/address-code`
- **THEN** it answers `{ show: true, onDark: false, url: "http://10.0.0.25/" }`

#### Scenario: the address code is switched off and on with no PIN
- **WHEN** `POST /api/address-code { show: false }` is sent with no PIN
- **THEN** the box saves it, and `GET /api/address-code` answers `show: false`
- **AND** `{ show: true }` turns it back on, and anything but true or false is refused

#### Scenario: the page has the address code switch under TV
- **WHEN** the page loads
- **THEN** under TV there is a checkbox "Show the box's address on the TV", ticked as the box has it, and one "Keep the address up when the screen is dark", ticked as the box has it
- **AND** the address is written beside it, or "No network address" when there is none

#### Scenario: the address code is kept up on a dark screen when switched so
- **WHEN** `POST /api/address-code { onDark: true }` is sent with no PIN
- **THEN** the box saves it, keeping the code's own switch, and `GET /api/address-code` answers `onDark: true`
- **AND** the log says `Address code on a dark screen: on (from the website).`, `{ onDark: false }` turns it off again, and anything but true or false is refused
