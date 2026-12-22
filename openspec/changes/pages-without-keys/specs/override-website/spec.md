# Spec Delta

## ADDED Requirements

### Requirement: Only the box's own address changes the box
The website SHALL refuse any request other than `GET` or `HEAD`, uploads included, with 403 `Open the box by its own address to change it.` and nothing changed, unless its `Host` is one of the box's own kinds of address and its `Origin`, when it has one, is that same host and port. The kinds are those hosted pages use: an IP address, `localhost`, a name with no dot, and a name ending in `.local`, `.lan`, `.localdomain`, `.home`, `.home.arpa` or `.internal`.

#### Scenario: another site can't change the box
- **GIVEN** a box named `tvbox` at `10.0.0.25`
- **WHEN** the website is sent `POST /api/show` and then `POST /api/uploads?name=a.jpg`, each with `Host: 10.0.0.25` and `Origin: http://example.com`
- **THEN** it answers 403 with `Open the box by its own address to change it.` both times, nothing different is shown, and nothing is added to `photos/`

#### Scenario: a site made to look like the box can't change it
- **GIVEN** a box named `tvbox` with the page `cafe`
- **WHEN** the website is sent `POST /api/pages/remove` with `{ "name": "cafe" }`, `Host: evil.example.com` and `Origin: http://evil.example.com`
- **THEN** it answers 403 with `Open the box by its own address to change it.`, and cafe is still there

#### Scenario: the box is changed by any of its own addresses
- **GIVEN** a box named `tvbox` at `10.0.0.25`
- **WHEN** the website is sent `POST /api/schedule` with the `Host`, and an `Origin` to match, of `tvbox.local`, `10.0.0.25`, `tvbox`, `tvbox.lan` and `localhost`, and then with `Host: 10.0.0.25` and no `Origin`
- **THEN** it answers 200 each time
