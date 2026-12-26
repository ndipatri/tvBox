## ADDED Requirements

### Requirement: Brings what describes the videos
Sync SHALL copy `playlists/videos.json` and the repo's `README.md` to the box when they changed, whole or not at all, and SHALL remove the box's copy of one the repo no longer has.

#### Scenario: sync copies the videos' descriptions and the guide
- **GIVEN** a repo with `playlists/videos.json` and `README.md`
- **WHEN** sync runs, then runs again after both are changed in GitHub
- **THEN** the box has them as `github-videos.json` and `github-guide.md`, each time as in the repo

### Requirement: Notes how the last check of GitHub went
After each try to pull, sync SHALL write `github.json` in the video folder: when, whether it worked, why not, the commit the repo is at and its date, and the last commit that changed the box's software.

#### Scenario: sync notes a check that worked
- **WHEN** sync runs and GitHub answers
- **THEN** `github.json` has `worked` true, the time, and the commit pulled

#### Scenario: sync notes a check that failed
- **GIVEN** a GitHub that can't be reached
- **WHEN** sync runs
- **THEN** `github.json` has `worked` false, the time, why, and the commit the box still has
