# Design

## Where files wait

A photo for a page is small and waits in memory. A video doesn't fit there, so files picked with a `FilePicker` go to `~/video-scheduler/chat-files/` (only the box's user can open it), streamed as they come. It is on the same disk as `photos/`, so adding one is a rename, however big. Nothing serves that folder. It is emptied when the box starts, and a file goes when its form is closed, its conversation ends, or a button is tapped that doesn't send it.

`chat.js` keeps one list of what was picked, for both parts. An entry has `bytes` (a photo in memory) or `file` (a path). Dropping an entry deletes its file.

## Sending one

`POST /api/chat/file?form=<id>&part=<id>&name=<its name>`, with the pass, the bytes as the body. The checks come before a byte is read: the pass, the open form, the part, the count (20 a form), the kind by its ending, 200 MB for a video and 20 MB for a photo, and the room on the card (`checkFiles`, the same as an upload). A photo must begin as a JPEG or PNG. A conversation isn't idle while a file is coming. The answer is `{ name }`, `chat-<32 hex>`.

`POST /api/chat/file/drop { form, name }` lets one go before the form is sent, so its place and room come back. It also takes the phone's own `ref` for a file, given when it was sent, for one taken out before the phone was told its name.

## The part

`FilePicker { label, path, checks }`. Its value is a list of names, empty at first. `required` and `length` (how many) work on it as on a list of choices. The AI is told each name and whether it is a photo or a video.

## On the page

The phone redraws a photo at 1920 pixels at most and sends a video as it is, one file at a time, with its progress. The box's limits are in `form.js`, so the page refuses a video that is too big before sending any of it. Each file has its own line: a small picture, its name, its shape, and **Take out**. After a reload, or when the phone has closed the page, the lines come back from what the box says it has, without the small pictures. The TV's direction is read from `/api/screen`.

## The tool

`add_uploads { files, tag }` posts to `POST /api/uploads/add`. All the names and the tag are checked first, so it is all or none. Each file is then numbered into place as an upload is, and tagged. A name works once: after that the file is an upload. The answer gives each upload's name, kind and shape, and says which won't show the way the TV faces, or can't be read. `tag_upload`'s rules for a tag hold.

Another agent can see the tool but has no names to give it; its description sends it to `list_uploads`, which says how to send a file.

## Risks

- **A long video on slow Wi-Fi:** the page must stay open. It says so while sending, **Not now** still works then, and a file that stops partway leaves nothing.
- **A full card:** the same 2 GB must stay free as for uploads, counted as each file starts, with what is still coming.
