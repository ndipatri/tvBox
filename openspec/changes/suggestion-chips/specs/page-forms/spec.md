# Spec Delta

## ADDED Requirements

### Requirement: An address opens a page's form
`/chat#edit=<page>` SHALL open the chat with that page's form, with no request to the AI. It SHALL open nothing over a form that is already open, and SHALL change nothing by itself.

#### Scenario: an address opens a page's form
- **GIVEN** a box with no internet
- **WHEN** a phone opens `/chat#edit=mochi-cafe`
- **THEN** the chat shows the form of `mochi-cafe`, filled in, and nothing is sent to the provider

#### Scenario: an address leaves an open form alone
- **GIVEN** a form with something typed in it
- **WHEN** the phone opens `/chat#edit=mochi-cafe`
- **THEN** the form that was open is still there, and the chat says `Finish the form first, or tap Not now.`

## REMOVED Requirements

### Requirement: A page's form opens from an address
**Reason**: No phone is asked for a PIN first.
**Migration**: See "An address opens a page's form".
