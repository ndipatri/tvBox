# agent-guide Specification

## Purpose
What this repo tells an AI agent that someone points at it, so that the agent can use a tvBox on the same Wi‑Fi, check what it did and undo it, with nothing but the repo and the box.

## Requirements

### Requirement: The repo says where an agent starts
`AGENTS.md` at the top of the repo SHALL name, for each job, the guide to read: using a box, setting up an espresso sign, and changing tvBox itself. Every guide it names SHALL be in the repo, and using a box SHALL come first.

#### Scenario: every guide an agent is sent to is there
- **GIVEN** the repo's `AGENTS.md`
- **WHEN** the files it links to are looked for
- **THEN** each is in the repo, and the first is `.claude/skills/tvbox-use/SKILL.md`

### Requirement: The guide to using a box matches the box
The `tvbox-use` guide SHALL name only addresses under `/api/` that the box's website answers. It SHALL be at most 1,500 words, so an agent can read it whole before acting.

#### Scenario: the guide names only what the box answers
- **GIVEN** the `tvbox-use` guide and a box's website, listening
- **WHEN** each `GET` or `POST` address under `/api/` that the guide names is sent to the website
- **THEN** none is answered 404 `Not found.`

#### Scenario: the guide to using a box is short
- **WHEN** the words in the `tvbox-use` guide are counted
- **THEN** there are at most 1,500

### Requirement: The guide says what to ask the person first
The `tvbox-use` guide SHALL tell the agent to ask the person before it removes a page, an upload or a playlist, or turns off a playlist from GitHub, and to look at what's there before changing it. It SHALL say how to undo a change to a page.

#### Scenario: the guide says what to ask first and how to undo
- **WHEN** the `tvbox-use` guide is read
- **THEN** its part headed `Ask first` names removing a page, an upload and a playlist, and turning off a playlist from GitHub
- **AND** its part headed `Undo` names `/api/pages/versions` and `/api/pages/restore`

### Requirement: The guide says how to connect to the box's tools
The `tvbox-use` guide SHALL give the box's MCP address and the command that adds it to Claude Code, right after how to find the box, and SHALL say that the `curl` commands after it are for an agent without the tools. Every tool it names SHALL be one the box has.

#### Scenario: the guide says how to connect
- **WHEN** the `tvbox-use` guide is read
- **THEN** its part headed `Connect` has `claude mcp add --scope user --transport http` with an address ending `/mcp`, and comes after `Find the box` and before `See what's on`

#### Scenario: the guide names only tools the box has
- **GIVEN** the box's list of tools
- **WHEN** each tool named in the part headed `Connect` is looked for
- **THEN** all are in the list
