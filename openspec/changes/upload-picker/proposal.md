# Pick uploads by their pictures

## Why

The owner tapped **Edit** on a tag and got a list of file names, such as `00002-3110 (portrait)`. A phone's names say nothing about what is in a photo. They also want **Edit** on the tag `upload`, which has none: every upload has that tag, so its form is the place to add photos and videos and to delete some.

## What Changes

- A form can have a field that shows the uploads as small pictures to tick. The box fills it, so an AI can't leave one out.
- A tag's form uses it, with the uploads that have the tag ticked.
- The tag `upload` gets **Edit**: a form to add new photos and videos, and to tick some to delete. Deleting still waits for **Yes**.
- `add_uploads` can add without a tag of its own, and `tag_upload` changes many uploads at once.

## Capabilities

### Modified Capabilities

- `box-chat`: the field, what a tag's form is made of, and **Edit** on the tag `upload`.
- `agent-tools`: `add_uploads` with no tag, and `tag_upload` with many names.

## Impact

- `scheduler/form.js`, `chat-form.js`, `chat-page.js`, `chat.js`, `list.js`, `mcp.js` and `website.js`, and the README. No new address and no new file on the box.
