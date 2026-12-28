# Design

## What a playlist is

```json
{ "name": "Family", "items": ["photos/00002-cake.jpg", "christmas/tree.mp4"],
  "folders": ["christmas"], "uploads_after": 41, "leave_out": ["christmas/village/snow.mp4"],
  "websites": [], "schedule": [], "guest": { "id": "aunt-sue", "sent": ["photos/00002-cake.jpg"] } }
```

It plays `items`, everything in `folders`, and uploads numbered above `uploads_after`, but nothing in `leave_out`. All are optional. People never see these: they see pictures, ticked or not, and switches for what joins by itself.

- **`items`** are paths in the video folder: all that was ticked. An upload's number is never used again, so a path never comes to mean another photo.
- **`folders`** are GitHub's, named as their tags were (`halloween-grownup` for `halloween/grownup`). A folder doesn't include the ones in it, as now.
- **`uploads_after`** is the switch for what people add. Turning it on stores the last number used, so only later uploads join. A list of every older upload would grow with the box, and fill the AI's conversation.
- **`leave_out`** holds what was unticked though it joins by itself. So a new Christmas video still joins a playlist that leaves the village out.
- **Turning a switch off** first puts what had joined into `items`. Nothing leaves the playlist.
- **`guest`** marks a playlist made by a guest's name, with what that guest sent.

An item that is on no card is passed over: a video may be on its way from GitHub. Removing an upload takes it out of every playlist in the same step.

## Decisions

- **The code keeps the word filter** (`filters.json`, `/api/filters`), as `say-playlist` decided.
- **GitHub's file doesn't change.** Its `anyOf` names folders already, and nothing else, so a new box reads it as `folders`, less `except`. Old boxes read it as they do now. The two boxes can be set up on different days, and a setup that couldn't fetch from GitHub still works.
- **GitHub's own version** is an entry with nothing but `github` in it. Now it is any entry without tags or websites, so a playlist emptied here would turn back into GitHub's.
- **`filters.json` is written only when it was read whole,** or isn't there. Today a damaged file reads as no playlists, and the next save would lose them all. Far more things save it now: each guest's photo, each removed upload.
- **The AI sends only what changed.** `change_playlist_items { name, add, remove }`, at most 100 of each, in one save. The box works out `items` and `leave_out`.
- **`save_playlist` leaves what it isn't given.** New times don't need the photos listed. `get_playlists` gives every key, empty or not, and the old single `website` as `websites`, so what it gave can be sent back to undo a change. The question before a change compares what the playlist was with what it would be, not with what was sent.
- **The version covers names, order, times and websites,** not what is ticked, nor guests' playlists. Otherwise each photo a guest adds would refuse the owner's change. A save keeps the ticks and the guests' playlists that are in the file at that moment, unless it names them. Tools that change a playlist answer with the version.
- **One field for the form:** `UploadPicker` becomes `MediaPicker { label, path, playlist, only, checks }`. With `playlist` it ticks what that plays, whatever its shape. `only: uploads` leaves GitHub's out, for picking what to delete.
- **An empty playlist is allowed,** so that the last photo can be unticked or deleted. When one with times is saved empty, the answer says that the TV will be black then. The AI is told to add new photos first, and then save the playlist with them.
- **Orientation is a setting of the photo, not of a playlist,** so it is the same in every playlist. `orientation.json` in the video folder has only those that are set: `{ "photos/00002-wide.jpg": "portrait" }`. Any other goes by its measured shape. A file that can't be measured doesn't play until one is set, and the log says so.
  - It is for what people added, as the tags were. GitHub's videos are measured.
  - It says when a photo plays, not how it is fitted.
  - `set_orientation { names, orientation }` takes `portrait`, `landscape` or `automatic`, for up to 100 at once, in one save. A photo's **Edit** has it as a choice of three, with what the box measured.
  - The file is never written over when it can't be read. Then all go by their measured shape. Removing an upload takes it out.
- **A guest is known by the short form of the name** (`aunt-sue`), so `Aunt Sue` and `aunt sue` are one guest. A name that another playlist has is refused. As now, the pictures of the last visit are deleted only once all the new ones are there. Only what that guest sent is deleted, and only when it is ticked in no other playlist.
- **Renaming a playlist that is picked by hand** keeps it on, as renaming a tag did.
- **Deleting a playlist and its photos** is one step of the website: `{ name, uploads }`. It looks which of those are still ticked, deletes the playlist, then the photos, and logs it. **Start again** can't come between, and no version is needed: only what the question named can go.
  - The button fills in `uploads`. What the AI puts there is ignored in the chat: the question is asked either way.
  - Other agents can give `uploads` to `remove_playlist`, after asking, as with `remove_uploads`.
  - The choice is sent beside the question's words, so a page left open from before shows only the plain question, and its **Yes** deletes only the playlist.

## The change on each box

One function turns old playlists and tags into new ones. It changes nothing on the card. The website and the player are one program, and both go through it, so **an old file plays the same even when the new one can't be saved.** Until it is saved, changes to playlists are refused, saying why. Nothing in it can stop the box from starting.

At the start, unless `filters.json` says that it has been done:

1. If `filters.json`, `tags.json` or `orientation.json` is there but can't be read, stop, and log it.
2. Copy both, and the pick by hand, to a temporary folder, then rename it `.before-playlists-without-tags`. So a copy is there whole or not at all. The dot keeps it from being taken for a folder of videos.
3. Write `orientation.json`, from the tags `portrait` and `landscape`; an upload with both gets none. Doing this again gives the same.
4. Write `filters.json` once, whole, with the new playlists and a mark that it has been done.
5. Remove `tags.json`. With the mark there, a later start does only this step.

How a playlist is turned:

- `folders` are the tags in `anyOf`, less those in `except`, but for `upload` and tags that are only on uploads. A tag nothing has stays as a folder: its videos may come.
- `upload` becomes `uploads_after: 0`.
- `items` are the uploads that match some other way, `leave_out` what would join but didn't match. Both go by tags alone, not by which way the TV faces.
- An unedited GitHub playlist that plays an upload through a tag becomes this box's version, with that upload in it.
- One with a mistake keeps the mistake, and its tags are turned all the same.

Each tag on uploads that no playlist names becomes a playlist, below the box's own. Not `portrait` or `landscape`, which become orientations, nor `square`. A name that is taken, not allowed (`black`), or too long is cut and numbered, as names from GitHub are. It isn't marked as a guest's, so nothing in it is ever deleted by a guest. Neither box has a guest's tag.

A pick by hand of playlists or black goes on. One that names a tag ends.

**Going back:** put the files back from the copy, delete `orientation.json`, move the copy away, and check out the version before. With `orientation.json` or the copy still there, changing over again would keep the old ones.

## Not in this change

- Choosing the order things play in. It stays by name.
- Marking the pictures that don't suit the way the TV faces.

## Getting it onto the box

Archive `tag-lists` and `upload-picker` first: this removes requirements they add. Then setup once on each box, in any order.
