## MODIFIED Requirements

### Requirement: The page edits filters with no PIN
The page SHALL offer a Filters section listing all the box's filters in one list, in order: its own and the GitHub ones, each to move up or down and edit, and its own to delete, plus adding a new one. Each GitHub filter SHALL say "From GitHub", or "From GitHub, changed on this box" with **Use GitHub's version** when it is the box's version, and keep its name in the editor. Its editor SHALL cover the name, "any of" and "except" tags chosen from the tags in use, and schedule entries (days, weekdays, extra days, times). The editor's button for keeping its changes SHALL be a highlighted button, **Done editing**, next to Cancel. Saving SHALL first keep the changes in an editor still open, as Done editing would, then send the whole list, with no PIN, and show the answer there.

#### Scenario: the website page offers editing filters with no PIN
- **GIVEN** the website running
- **WHEN** the page is opened
- **THEN** it has a Filters section filled from the website's filters in one list: each with up, down and edit, delete only for the box's own, new filter, an editor for the name (read-only for a GitHub filter), tags and schedule entries, with a highlighted Done editing and a Cancel, and a save that sends the whole list, with no PIN field, and shows the answer in the section
- **AND** GitHub filters marked "From GitHub", or "From GitHub, changed on this box" with Use GitHub's version
- **AND** no separate read-only list of GitHub filters

#### Scenario: the page moves a filter up and down
- **GIVEN** the page with the filters Halloween kid, Christmas and Favorites
- **WHEN** the person moves Favorites up, then Halloween kid down
- **THEN** the list is first Halloween kid, Favorites, Christmas, then Favorites, Halloween kid, Christmas

#### Scenario: the page puts a GitHub filter back to GitHub's version
- **GIVEN** the page's list Party, then Christmas edited on the box (Fridays only), and GitHub's Christmas (every day in December)
- **WHEN** the person taps Use GitHub's version on Christmas
- **THEN** the list is Party, then GitHub's Christmas, marked as GitHub's and not edited

#### Scenario: the page saves a filter still open in the editor
- **GIVEN** the page's list Party, then GitHub's Christmas
- **WHEN** the person edits Christmas to add the tag `upload` and taps Save filters without tapping Done editing
- **THEN** the list sent is Party, then Christmas with `upload`, marked as GitHub's Christmas and edited
- **AND** adding a new filter and tapping Save filters sends it at the end of the list
