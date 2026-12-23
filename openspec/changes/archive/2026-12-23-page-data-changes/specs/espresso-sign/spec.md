## ADDED Requirements

### Requirement: A save at the same moment as another loses neither
The phone app and `sign.js` SHALL save the coffees, or the cafe's name and picture, only if the box still has them as they were just read. When somebody else's save gets there in between, it SHALL look again: keep their change and make its own if the two don't touch the same thing, and otherwise save nothing and say what it says for any earlier change.

#### Scenario: a change made at the very moment of a save is not lost
- **GIVEN** the phone app about to save the decaf's grind as 7, having just read the coffees
- **WHEN** an agent saves the regular's grind as 12 first, and then the app's save arrives
- **THEN** `beans.json` has the regular's grind 12 and the decaf's grind 7
- **AND** had both changed the same grind, the agent's would stay and the app would say the coffees changed
