# Tasks

Each group: the tests for its scenarios first, seen to fail. All on one branch: a box can't run half of it.

## 1. Before

- [x] 1.1 Archive `tag-lists` and `upload-picker`.

## 2. What a playlist plays

- [x] 2.1 `items`, `folders`, `uploads_after` and `leave_out` in `logic.js`; GitHub's tags read as folders.
- [x] 2.2 `orientation.json`, in place of the shape tags.
- [x] 2.3 Picks by hand without tags, with the old forms of black and playlists still read.

## 3. The change on each box

- [x] 3.1 The function that turns old playlists and tags into new ones, used whenever an old file is read.
- [x] 3.2 A test that each playlist plays the same before and after, with the TV each way: both boxes' playlists as they are now (names of photos made up), and made-up ones with every kind of tag.
- [x] 3.3 The copy, the save, the mark, and every place it can fail or be cut off.
- [x] 3.4 Never writing over a `filters.json` that can't be read.

## 4. The website and the tools

- [x] 4.1 Saving playlists, the version, changing what is in one, and removing an upload from all.
- [x] 4.2 A guest's playlist.
- [x] 4.3 Deleting a playlist with its photos, in one step.
- [x] 4.4 The tools: `change_playlist_items` and `set_orientation` in; `list_tags`, `rename_tag`, `remove_tag` and `tag_upload` out; the others without tags.

## 5. The chat

- [x] 5.1 `MediaPicker`, and what the AI is told of the forms.
- [x] 5.2 The orientation in a photo's **Edit**.
- [x] 5.3 The buttons on lists, without a list of tags.
- [x] 5.4 Deleting a playlist asks about its photos.

## 6. Checks

- [x] 6.1 The README, `playlists/README.md`, comments, and every skill that explains tags: `tvbox-use`, `tvbox-schedule`, `tvbox-video`, `tvbox-emulator` and `espresso-station`.
- [x] 6.2 Look at the forms and the question at a phone's size, with made-up pictures.
- [x] 6.3 Every test file, `check-scenarios.js`, and `openspec validate playlists-without-tags --strict`.
- [x] 6.4 A review of the code, and the whole rehearsal, starting from a box with tags.
- [ ] 6.5 Try the everyday requests with the real AI on the practice box, if the owner agrees to the cost. Not done when this was archived.

## Workflow follow-up

- Before setup on each box, note what each playlist plays. After it, check that it is the same.
- When archiving, take tags out of the purpose of the specs `filters` and `visitor-page`, and check that the spec `tags` is gone.
