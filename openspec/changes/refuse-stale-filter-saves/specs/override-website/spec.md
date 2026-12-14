## MODIFIED Requirements

### Requirement: The page edits filters with no PIN
The page SHALL offer a Filters section listing all the box's filters in one list, in order: its own and the GitHub ones, each to move up or down and edit, and its own to delete, plus adding a new one. Each GitHub filter SHALL say "From GitHub", or "From GitHub, changed on this box" with **Use GitHub's version** when it is the box's version, and keep its name in the editor. Its editor SHALL cover the name, "any of" and "except" tags chosen from the tags in use, and schedule entries (days, weekdays, extra days, times). The editor's button for keeping its changes SHALL be a highlighted button, **Done editing**, next to Cancel. Saving SHALL first keep the changes in an editor still open, as Done editing would, then send the whole list, with no PIN and with the version the page was given, and show the answer there. One save SHALL be sent at a time. The page SHALL keep what was changed on it after a refused save, and what is changed while a save is sent, saying that isn't saved yet. A save with no answer after 30 seconds SHALL be given up, and one that failed for want of an answer can be sent again as it is.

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

#### Scenario: the page saves with the version it was given
- **GIVEN** the page filled from the website's filters
- **WHEN** the person taps Save filters
- **THEN** the list is sent with the version that came with it
- **AND** once saved, the page goes on from the version in the answer, so a second change can be saved straight away
- **AND** a refusal is shown in the section, with the list left as the person changed it

#### Scenario: a change made on the page during a save is kept
- **GIVEN** a save sent from the page and not answered yet
- **WHEN** the person adds Party before the answer
- **THEN** Save filters can't be tapped until the answer, and Party is still on the page after it, with `Changes made since then are not saved yet: tap Save filters.`
- **AND** saving again saves Party too

#### Scenario: another page saving while a filter is open in the editor is not undone
- **GIVEN** Late opened in the editor while the page's save is being answered
- **WHEN** another page gives Late new days and saves, and this page then saves its edit of Late
- **THEN** this page's save is refused, and Late keeps the other page's days

#### Scenario: a save that gets no answer can be tapped again
- **GIVEN** a save whose answer is lost on the way, or that isn't answered within 30 seconds
- **WHEN** the page gives up on it, with `Couldn't reach the box. Tap Save filters again.`, and the person taps Save filters again
- **THEN** it is saved, whether or not the box took it the first time, as long as nothing else has changed the filters since
