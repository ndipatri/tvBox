# Spec Delta

## ADDED Requirements

### Requirement: An agent puts a video on a page
`put_video` SHALL put a video on a page, as the website does: one on the box, by the name `what_can_play` gives, or one picked in the chat, by the name the chat gives. It SHALL answer once the video is there, saying that the page shows it only once its data names it; or, after 45 seconds, that it is still being made and that the same call says how it went. `list_pages` SHALL say which pages have a form in the chat.

#### Scenario: an agent puts a video on a sign
- **GIVEN** the sign `harbor` and the video `christmas/santa.mp4`
- **WHEN** `put_video` puts it there as `photos/cafe-1.mp4`
- **THEN** the page has it, and the answer names that file and `change_page_data`

#### Scenario: an agent is told when a video takes long
- **GIVEN** a video that takes a minute to make
- **WHEN** `put_video` is called, and then called again the same
- **THEN** the first answer, within 50 seconds, says it is still being made, and the second says it is there, and it was made once

### Requirement: An agent sets whether a page shows its whole video
The tools that save a playlist SHALL take a website's `wholeVideo`, and reading the playlists SHALL give it. The chat's form for a page's time SHALL offer it.

#### Scenario: an agent has a page show its whole video
- **GIVEN** the playlist Morning with the website S1
- **WHEN** `save_playlist` is called with S1's `wholeVideo` true, and then `get_playlists`
- **THEN** Morning is saved with it, and S1 is given with it
