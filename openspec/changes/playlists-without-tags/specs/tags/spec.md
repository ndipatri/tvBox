## REMOVED Requirements

### Requirement: Folders give each video one tag
**Reason**: Tags are gone: a playlist holds what it plays.
**Migration**: `playlist-items`: What there is to play.

### Requirement: Folders that can't make a tag
**Reason**: Tags are gone: a playlist holds what it plays.
**Migration**: `playlist-items`: What there is to play.

### Requirement: Every upload is tagged upload
**Reason**: Tags are gone: a playlist holds what it plays.
**Migration**: `playlist-items`: New photos can join a playlist by themselves.

### Requirement: Box tags follow their items
**Reason**: Tags are gone: a playlist holds what it plays.
**Migration**: `playlist-items`: A removed upload leaves every playlist.

### Requirement: My picks become favorites
**Reason**: Tags are gone: a playlist holds what it plays.
**Migration**: None: `picks.json` is from before November 2026, and both boxes have changed over.

### Requirement: The box adds its own tags to uploads
**Reason**: Tags are gone: a playlist holds what it plays.
**Migration**: `playlist-items`: What is in a playlist changes in one step.

### Requirement: Lists the uploads and their tags
**Reason**: Tags are gone: a playlist holds what it plays.
**Migration**: `playlist-items`: Lists the uploads and where they play.

### Requirement: Says each upload's measured shape
**Reason**: Tags are gone: a playlist holds what it plays.
**Migration**: `playlist-items`: Lists the uploads and where they play.

### Requirement: Says every tag and what has it
**Reason**: Tags are gone: a playlist holds what it plays.
**Migration**: `get_playlists` says what each playlist plays.

### Requirement: A tag is renamed everywhere at once
**Reason**: Tags are gone: a playlist holds what it plays.
**Migration**: A playlist is renamed with `save_playlist`.

### Requirement: A tag is taken off everything at once
**Reason**: Tags are gone: a playlist holds what it plays.
**Migration**: A playlist is deleted with `remove_playlist`.
