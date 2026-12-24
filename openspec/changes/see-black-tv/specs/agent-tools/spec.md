## MODIFIED Requirements

### Requirement: An agent sees the TV
`see_tv` SHALL answer the status line and a picture of the TV as a JPEG, saying by how many degrees clockwise the picture is turned. When the TV is black or asleep it SHALL give the status line and why, and say that nothing is wrong with the box. When there's no picture for another reason it SHALL give the status line and say that it can't see the TV.

#### Scenario: an agent sees what is on the TV
- **GIVEN** Christmas playing on a TV whose picture is turned 90 degrees
- **WHEN** `see_tv` is called
- **THEN** the result has the status line, the JPEG, and `turned 90 degrees clockwise`

#### Scenario: an agent is told when the TV can't be seen
- **GIVEN** a box that can't take a picture of the TV
- **WHEN** `see_tv` is called
- **THEN** the result has the status line and `Can't see the TV right now.`, no picture, and isn't an error

#### Scenario: an agent is told when the TV is black
- **GIVEN** a box with nothing scheduled until 5:00 PM
- **WHEN** `see_tv` is called
- **THEN** the result has the status line, `The TV is black: nothing is on now.` and that nothing is wrong with the box, and no picture
