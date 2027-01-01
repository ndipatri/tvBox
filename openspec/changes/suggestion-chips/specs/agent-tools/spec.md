# Spec Delta

## MODIFIED Requirements

### Requirement: An agent reads about the box itself
`about_box` SHALL give the box's name and addresses, its date, time and time zone, how long a photo stays on, the free space, when GitHub was last checked and how that went, the commit the box has, whether its software is older than that and so needs setup, and the videos set aside because GitHub no longer has them. It SHALL give nothing of the chat's key, spending, questions or suggestions. What isn't known SHALL be `null`.

#### Scenario: an agent reads about the box
- **GIVEN** a box whose last check of GitHub worked, whose software is from an older commit, and with `christmas/old.mp4` set aside
- **WHEN** `about_box` is called
- **THEN** the result has all of that, with `needs_setup` true

#### Scenario: a box that never checked GitHub says so
- **GIVEN** a box with no note of a check
- **WHEN** `about_box` is called
- **THEN** the check and `needs_setup` are `null`, and the rest is there

#### Scenario: the chat's secrets are in no tool
- **GIVEN** a box with a chat key and suggestions saved
- **WHEN** every tool that only looks is called
- **THEN** none of the results has any of them
