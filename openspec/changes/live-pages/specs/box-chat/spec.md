## ADDED Requirements

### Requirement: A playlist's form asks how long a page stays
The AI SHALL be told that a form for a playlist with web pages asks for each how long it stays, starting on what is so now, and that the time counts only when the page takes turns with something.

#### Scenario: the AI is told to ask how long a page stays
- **WHEN** something is asked
- **THEN** what is sent to the provider says that a page in a playlist has a time of its own, 10 seconds when it isn't set, and that a form asks for it

#### Scenario: a changed time is part of the question
- **GIVEN** Morning with S1 for 10 seconds
- **WHEN** the AI asks to save it with 90
- **THEN** the page shows `Change what the playlist Morning plays?`, and S1 has 10 seconds until **Yes**
