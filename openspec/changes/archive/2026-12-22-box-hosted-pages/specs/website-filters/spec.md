# Spec Delta

## ADDED Requirements

### Requirement: The page editor offers the box's own pages
Each website in the filter editor SHALL offer a **Page on this box** list of the box's hosted pages. Picking one SHALL put its address in the website's address box. It SHALL be saved like any other address. The list SHALL be left out when the box has no pages.

#### Scenario: picking a page on the box fills in its address
- **GIVEN** a box named `tvbox` with the page `cafe`
- **WHEN** a website in the filter editor picks `cafe` from Page on this box
- **THEN** its address box holds `http://tvbox.local:8090/cafe/`
- **AND** saving the filter saves that website with that address

#### Scenario: the editor has no page list when the box has no pages
- **GIVEN** no pages on the box
- **WHEN** a website is opened in the filter editor
- **THEN** it has no Page on this box list

### Requirement: The box loads its own pages by its IP
When the box takes a picture of an address on its own name (`<box>.local`), Chromium SHALL be given that address with the name swapped for the box's current IP, or `127.0.0.1` when it has none. A page then loads without the box finding itself by name, and links the page makes from its own address work on any phone.

#### Scenario: the box opens its own page by its IP
- **GIVEN** a box named `tvbox` at `10.0.0.25`
- **WHEN** the box takes a picture of `http://tvbox.local:8090/cafe/`
- **THEN** Chromium is given `http://10.0.0.25:8090/cafe/`

#### Scenario: the box with no IP opens its own page on itself
- **GIVEN** a box named `tvbox` with no IP address
- **WHEN** the box takes a picture of `http://tvbox.local:8090/cafe/`
- **THEN** Chromium is given `http://127.0.0.1:8090/cafe/`

#### Scenario: another site's address is left as it is
- **GIVEN** a box named `tvbox` at `10.0.0.25`
- **WHEN** the box takes a picture of `https://example.com/weather`
- **THEN** Chromium is given `https://example.com/weather`

### Requirement: A change to a page on the box refreshes its picture
When a hosted page's files are saved or removed, any website showing that page's address (by the box's name, its IP, or `127.0.0.1`, on port 8090) SHALL be due 5 seconds after the last change, and again a minute after a picture of it that failed. Other websites SHALL keep their refresh.

#### Scenario: saving to a page on the box takes its picture again
- **GIVEN** the website filter Cafe showing `http://tvbox.local:8090/cafe/`, refreshed every 60 minutes, its picture taken at 9:00 AM
- **WHEN** a key holder saves `cafe.json` to the page `cafe` at 9:10:00 AM, and nothing more is saved
- **THEN** a new picture of the page is taken at 9:10:05 AM and replaces the one on screen

#### Scenario: a changed page whose picture fails is tried again a minute later
- **GIVEN** the website filter Cafe showing `http://tvbox.local:8090/cafe/`, refreshed every 60 minutes, its picture taken at 9:00 AM
- **WHEN** a key holder saves to the page `cafe` at 9:10:00 AM, and the picture taken at 9:10:05 fails
- **THEN** another is taken at 9:11:05 AM

#### Scenario: saving to another page leaves a website's refresh alone
- **GIVEN** the website filter Cafe showing `http://tvbox.local:8090/cafe/`, refreshed every 60 minutes, its picture taken at 9:00 AM
- **WHEN** a key holder saves `menu.json` to the page `bakery` at 9:10:00 AM
- **THEN** no new picture of Cafe's page is taken before 10:00 AM
