# Playlists without tags

## Why

To get a photo on the TV, someone has to give it a tag, and then have a playlist that names the tag. The owner finds this too complicated: a playlist should just hold photos, videos and websites.

## What Changes

- **A playlist holds what is ticked in it:** photos, videos and websites. The same photo can be in many playlists.
- **Editing a playlist shows small pictures** of every photo and video on the box, GitHub's too. Those it plays are ticked.
- **A playlist can take new things by itself:** GitHub's new Christmas videos, as today, and, with a switch that starts off, whatever people add from then on.
- **Adding photos** asks which playlists they go in, if any. **Edit** on a photo asks the same.
- **Deleting a playlist asks about its photos:** delete only the playlist, the playlist and the photos ticked in it, or neither. It says which are in other playlists too.
- **A guest's name becomes a playlist,** not a tag. The guest's page looks and works as before.
- **BREAKING: tags are gone,** with `list_tags`, `rename_tag`, `remove_tag` and `tag_upload`, `/api/tags`, and `tags.json`. `save_playlist`, `play` and `add_uploads` no longer take tags.
- **Each photo or video people added has an orientation:** worked out by the box, or set to portrait or landscape. It takes the place of the tags `portrait` and `landscape`, and is set with **Edit** on the photo.
- **Each box changes its own playlists over,** the first time it starts, and keeps a copy of how they were. If it can't save them (a full card, say), it still plays the same things.

## What each box plays after

| Box | Now | After |
|---|---|---|
| tvbox | Mochi Cafe: tag `christmas-village` and the cafe page | The snowy village and the cafe page |
| tvbox | `babies` on 2 photos, in no playlist | A playlist `babies` with the 2, only when picked |
| tvbox2 | Christmas no village: `christmas` except `christmas-village` | GitHub's Christmas videos but the village; new ones still join |
| both | Halloween kid and grownup, Thanksgiving, Christmas | The same videos, days and times |

## Capabilities

### New Capabilities

- `playlist-items`: what is on the box to play, what a playlist holds, and the change from tags.
- `orientation`: which way the TV must face for a photo or video to play, when the owner sets it.

### Modified Capabilities

- `tags`: retired.
- `filters`, `website-filters`, `overrides`, `override-website`, `box-player`, `visitor-page`, `agent-tools`, `box-chat`: playlists and picks without tags.

## Assumed product decisions

- New photos join no playlist unless its switch is on. Rejected: joining the one that is playing.
- A playlist picks up GitHub's new videos when its own came from there by folder. Rejected: fixing the list as it is now, so that a new Christmas video had to be added on each box.
- A set orientation decides only when a photo plays. A wide one on a portrait TV is shown whole, with black above and below, as with the tag today. Rejected: cropping it to fill the screen.
- A tag that no playlist uses becomes a playlist with no days and times. Rejected: dropping it, which would lose which photos belonged together.
- Turning off **new ones join** keeps what is in the playlist. Rejected: taking out all that had joined.
- A returning guest's old pictures are deleted only if that guest sent them. Rejected: deleting whatever is in the guest's playlist, which could be the owner's.
- Deleting a playlist offers to delete only photos ticked in it by hand, not everything people have added when it plays all of that.

## Impact

`logic.js`, `website.js`, `mcp.js`, `chat.js`, `chat-page.js`, `form.js`, `chat-form.js`, `list.js`, their tests and the rehearsal, the README, and the skills that explain tags. Setup runs once on each box.
