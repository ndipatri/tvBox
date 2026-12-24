# Agents see uploads

## Why

The settings page shows a small picture of each photo and video people have added. An agent with only the box's tools gets their names, such as `00001-IMG_2034.jpg`, so it can't tell which one is the beach. An audit of the settings page against the tools found this the one thing on it that an agent couldn't do and should.

The other gap, sending a new photo, stays: an agent can't pass a whole file through a tool, and the visitor page takes photos from a phone.

## What Changes

- A tool, `see_uploads`: small pictures of the uploads named, up to 8 at a time. A video gives one frame.
- The website takes `GET /api/uploads/picture`, which gives one as a JPEG, made when asked.
- `list_uploads` and `remove_uploads` point to the tool.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `photo-uploads`: a small picture of an upload.
- `agent-tools`: the tool.

## Impact

A new file, `scheduler/small_picture.js`, which setup installs. `website.js`, `player.js` and `mcp.js`, their tests, the rehearsal, and the guide `tvbox-schedule`. The box installs nothing new. Also in this branch: the emulator can take a picture of its TV.
