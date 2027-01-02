# Spec Delta

## ADDED Requirements

### Requirement: Agents are told how a page is changed from a phone
`list_pages` SHALL say that a page with a form is changed by asking for it in the box's chat, with the chat's address. It SHALL NOT give an address that opens a form.

#### Scenario: an agent is given the chat's address for a page's form
- **WHEN** `list_pages` is called on a box at 10.0.0.25
- **THEN** it has `http://10.0.0.25/chat` and the words to ask there, and no `#edit=`
