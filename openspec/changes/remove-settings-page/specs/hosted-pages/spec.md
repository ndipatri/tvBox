# hosted-pages: changes

## MODIFIED Requirements

### Requirement: A hosted page can't show the box's website in itself
The box's website SHALL send its page with `X-Frame-Options: DENY`, so a hosted page can't put them in a frame and have someone tap a button on the box without knowing.

#### Scenario: the box's website can't be framed
- **WHEN** the website is asked for `/`
- **THEN** the answer carries `X-Frame-Options: DENY`

## REMOVED Requirements

### Requirement: The box's page shows its pages
**Reason**: The settings page is gone.
**Migration**: `list_pages`, `restore_page` and `remove_page`.
