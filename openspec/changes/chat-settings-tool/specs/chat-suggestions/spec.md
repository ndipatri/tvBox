# Spec Delta

## MODIFIED Requirements

### Requirement: The owner sets how many questions count
The chat's settings, which need the PIN, SHALL have how many of the last questions the suggestions are made from: 50 unless changed, 10 to 200, or 0 for no suggestions.

#### Scenario: the number of questions is changed
- **GIVEN** 60 questions kept
- **WHEN** suggestions are made, and again with the number set to 20 and a question more
- **THEN** the AI is sent the last 50, and then the last 20

#### Scenario: suggestions are turned off
- **WHEN** the number is set to 0
- **THEN** the chat shows none, on a phone that had them too once it looks again, the provider is asked for none, and the ones there were are deleted

#### Scenario: a number the box can't use is refused
- **WHEN** 9, 201, 20.5 or a word is saved with the PIN
- **THEN** the numbers are refused with `Choose 10 to 200 questions, or 0 for no suggestions.`, the word with words that ask for a number, and nothing is changed
