# Spec Delta

## ADDED Requirements

### Requirement: A page's form is opened only by the tool
The chat SHALL show a page's form only when its AI used `edit_page`. An address that asked for a form before SHALL open the chat as it is.

#### Scenario: an old address opens only the chat
- **GIVEN** a phone with a conversation
- **WHEN** it opens `/chat#edit=mochi-cafe`
- **THEN** it has its conversation, no form is opened, and a request for one at the address the app used before gets 404

## REMOVED Requirements

### Requirement: An address opens a page's form
**Reason**: Every change is made by a tool the AI was asked for. The signs' codes open the chat since `suggestion-chips`.
**Migration**: Ask `Change the cafe sign` in the chat. An old sign's code opens the chat.
