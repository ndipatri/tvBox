## MODIFIED Requirements

### Requirement: The box loads its own pages by its IP
When the box takes a picture of an address on its own name (`<box>.local`), Chromium SHALL be given that address with the name swapped for the box's current IP, or `127.0.0.1` when it has none. A page then loads without the box finding itself by name, and links the page makes from its own address work on any phone. When the box has an IP other than the one such a page was last loaded by, it SHALL load the page again at once, and a minute after a try that failed. While it has none, it SHALL leave the page as it is.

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

#### Scenario: a page opened with no IP is opened again once there is one
- **GIVEN** a box that opened its page at `127.0.0.1`, with a refresh of 60 minutes
- **WHEN** ten minutes later it has the IP `10.0.0.25`
- **THEN** the page is loaded at `http://10.0.0.25:8090/cafe/` at once, and after that only on its refresh

#### Scenario: a page that plays by itself is opened again at a new IP
- **GIVEN** a page opened at `127.0.0.1`, alone in its playlist, with a video that never ends
- **WHEN** the box has the IP `10.0.0.25`
- **THEN** the page at `10.0.0.25` is on the TV within seconds

#### Scenario: a page stays as it is when the box loses its IP
- **GIVEN** a page opened at `10.0.0.25`
- **WHEN** the box has no IP for a while, and then the same one
- **THEN** the page isn't loaded again

#### Scenario: a site is not loaded again for a new IP of the box
- **GIVEN** a playlist that shows `https://example.com/weather`
- **WHEN** the box has another IP
- **THEN** the site waits for its refresh
