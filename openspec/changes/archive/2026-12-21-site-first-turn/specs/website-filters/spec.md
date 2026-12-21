## MODIFIED Requirements

### Requirement: A website waits for its picture
A site with no picture yet SHALL be left out of the round until it has one, and a filter with websites SHALL log no "Nothing in …" message while it waits. When its first picture arrives, what is queued behind the item on screen SHALL be queued again from the round, so the site has its turn in its place, without waiting for what was queued before. When the TV is turned, a site's picture at the old shape SHALL stay in the round until its picture at the new shape arrives.

#### Scenario: a website with no picture yet is left out of the round
- **GIVEN** Morning: any of `photos` (the photos a and b) and the website S1, whose first picture is still being taken
- **WHEN** Morning plays
- **THEN** mpv is given a and b only
- **AND** once S1's picture arrives, it comes right after the first b (a, b, S1), not after a and b again

#### Scenario: a website's first picture isn't kept waiting behind repeats
- **GIVEN** Mochi Cafe: one video (the snowy village) and the website S1, whose first picture is still being taken
- **WHEN** the picture arrives while the village plays for the first time
- **THEN** S1 is shown next, and from then on the village and S1 take turns
