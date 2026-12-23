# Spec Delta

## ADDED Requirements

### Requirement: The guide says how to connect to the box's tools
The `tvbox-use` guide SHALL give the box's MCP address and the command that adds it to Claude Code, right after how to find the box, and SHALL say that the `curl` commands after it are for an agent without the tools. Every tool it names SHALL be one the box has.

#### Scenario: the guide says how to connect
- **WHEN** the `tvbox-use` guide is read
- **THEN** its part headed `Connect` has `claude mcp add --scope user --transport http` with an address ending `/mcp`, and comes after `Find the box` and before `See what's on`

#### Scenario: the guide names only tools the box has
- **GIVEN** the box's list of tools
- **WHEN** each tool named in the part headed `Connect` is looked for
- **THEN** all are in the list
