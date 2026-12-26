# box-chat Specification

## ADDED Requirements

### Requirement: The chat can be kept as an app
The chat page SHALL link to a web app manifest and icons that the box serves, so a phone can keep it on its Home Screen and open it without the browser's bars. Its name SHALL have the box's own name. Opened when the box can't be reached, it SHALL try again when it is next opened.

#### Scenario: a phone can keep the chat as an app
- **GIVEN** a box named `tvbox2`
- **WHEN** a phone opens `/chat`, and reads the manifest and icons it links to
- **THEN** the app is named `Ask tvbox2`, opens `/chat` as `standalone`, and each icon is a PNG of the size it says

#### Scenario: the chat opened out of reach tries again when it is opened next
- **GIVEN** the page, open where the box can't be reached, saying `Can't reach the box. Is this phone on the home Wi-Fi?`
- **WHEN** the phone is back at home and the page is opened again
- **THEN** it asks the box how things stand, and goes on as usual
