# Spec Delta

## ADDED Requirements

### Requirement: The easy page is at the box's own address
The website SHALL serve, at `/`, an easy page for visitors, titled tvBox, with a field for their name, a picker for photos and videos, a **Put them on the TV** button, and **Back to the schedule**. The chat SHALL link to it (**Add photos**).

#### Scenario: the easy page is at the box's address
- **WHEN** a phone opens `/`
- **THEN** it gets the easy page, titled tvBox, with the name field, the photo and video picker, no PIN field, **Put them on the TV** and **Back to the schedule**

## REMOVED Requirements

### Requirement: The easy page is the box's front page
**Reason**: The code on the TV opens the chat, which links to this page.
**Migration**: See "The easy page is at the box's own address".
