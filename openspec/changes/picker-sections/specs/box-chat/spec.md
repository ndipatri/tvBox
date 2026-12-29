## ADDED Requirements

### Requirement: Photos and videos to pick from are in two sections
When a form's photos and videos to pick from are both uploads and GitHub's, the page SHALL show them in two sections that open and close with a tap, `Added on this box` and then `From GitHub`. Each title SHALL say how many are in it and how many are ticked. A section SHALL start open when something in it is ticked, and the first also when nothing is ticked in either. With only one kind there SHALL be no sections.

#### Scenario: the pictures to pick from are in two sections
- **GIVEN** a form for a playlist with 1 of 2 uploads ticked, and none of 3 of GitHub's videos
- **WHEN** the page draws it
- **THEN** `Added on this box` is open and says `1 of 2 ticked`, and `From GitHub` is closed and says `0 of 3 ticked`
- **AND** with only a GitHub video ticked, the second is open and the first closed
- **AND** with one ticked in each, both are open
- **AND** with nothing ticked, the first is open and the second closed

#### Scenario: a section's title counts the ticks
- **GIVEN** a form with the two sections
- **WHEN** a picture is ticked, its section is closed, and the form is sent
- **THEN** the title counted it at once, and it is sent as ticked

#### Scenario: one kind of picture has no sections
- **GIVEN** a form with uploads only
- **WHEN** the page draws it
- **THEN** the pictures are shown with no section around them
