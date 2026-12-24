# photo-uploads: changes

## MODIFIED Requirements

### Requirement: Removes an upload with no PIN
Asked by anyone on the home network, with no PIN, the website SHALL take the upload off the screen and out of what is queued, delete it, say so, and log it. It SHALL refuse a name that isn't an upload, deleting nothing.

#### Scenario: the website removes an upload with no PIN
- **GIVEN** `photos/00001-a.jpg`
- **WHEN** the website is asked to remove `00001-a.jpg`
- **THEN** `photos/00001-a.jpg` is gone
- **AND** the website answers `Removed 00001-a.jpg.`
- **AND** the log says `Removed photos/00001-a.jpg`

#### Scenario: the website refuses to remove something that isn't an upload
- **GIVEN** `photos/.upload-123`, and the status file
- **WHEN** the website is asked to remove `../status`, then `.upload-123`, then `missing.jpg`
- **THEN** each is refused with `No upload named` and the name
- **AND** the status file and `photos/.upload-123` are still there

## REMOVED Requirements

### Requirement: The page adds and removes photos with no PIN
**Reason**: The settings page is gone.
**Migration**: The visitor page adds them from a phone; `list_uploads` gives an agent the address to send one to, and `remove_uploads` removes them.

### Requirement: Removes every upload at once
**Reason**: Only the settings page's Delete all button used it, and the box's tools leave it out on purpose.
**Migration**: `remove_uploads`, or `POST /api/uploads/remove`, takes each upload to remove by name.
