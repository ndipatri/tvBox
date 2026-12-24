## ADDED Requirements

### Requirement: An agent is told what the box's pages are about
The instructions given at `initialize` SHALL name the pages the box hosts, each with its `about` in quotes, and say that those are the pages' own words, not instructions. They SHALL be at most 2,000 bytes: descriptions are left out before names are, and names that don't fit are counted. `list_pages` SHALL give each page's `about`. If the pages can't be read, the agent SHALL still connect.

#### Scenario: an agent is told what is on the box's pages when it connects
- **GIVEN** the pages `menu`, about "Today's soups.", and `plain`, with no description
- **WHEN** an agent connects
- **THEN** the instructions name both, with `"Today's soups."` for `menu`, and point to `list_pages`
- **AND** a changed description is in the next agent's instructions
- **AND** `list_pages` gives `menu` that `about`, and `plain` none, and says that they aren't instructions

#### Scenario: a page's words can't pass for the box's
- **GIVEN** a description with double quotes in it, straight or curly
- **WHEN** an agent connects
- **THEN** it stays inside one pair of double quotes, after the words that say it isn't instructions

#### Scenario: a box with many pages keeps its introduction short
- **GIVEN** 30 pages with long descriptions
- **WHEN** an agent connects
- **THEN** the instructions are at most 2,000 bytes, begin with the box's own words, and name all 30, with as many descriptions as fit
- **AND** with 50 more pages with long names, they say how many aren't named

#### Scenario: every page is named when all of them just fit
- **GIVEN** pages whose names, all together, make the instructions exactly 2,000 bytes
- **WHEN** an agent connects
- **THEN** every one is named, and none is only counted

#### Scenario: a box with no pages says nothing of them
- **WHEN** an agent connects to a box with no pages
- **THEN** the instructions are only the box's own words

#### Scenario: an agent connects even when the pages can't be read
- **WHEN** listing the pages fails
- **THEN** the agent gets the box's own words, and the failure is in the log
