# Tasks

Each group: the tests for its scenarios first, seen to fail.

## 1. The box

- [x] 1.1 `GET /api/tags/all` in `website.js`. Tests in `website.test.js`.
- [x] 1.2 `POST /api/tags/rename` and `/remove`, with the pick that is on.
- [x] 1.3 `playNow({ tag })`.

## 2. The tools and the chat

- [x] 2.1 `list_tags`, `rename_tag` and `remove_tag` in `mcp.js`. Tests in `mcp.test.js`.
- [x] 2.2 `tags` in `list.js`, with its buttons. Tests in `list.test.js` and `chat.test.js`.
- [x] 2.3 The question before a delete, and what a tag's form asks, in `chat.js`.

## 3. Checks

- [x] 3.1 The README and the tvbox-schedule skill.
- [x] 3.2 Every test file, `check-scenarios.js`, and `openspec validate tag-lists --strict`.
- [x] 3.3 A step in the rehearsal: a tag renamed and deleted on the real box software. The whole rehearsal passes.
- [x] 3.4 A review of the code.

## Workflow follow-up

- With the real AI, after setup: "Show me all my tags" has buttons, Edit on `babies` opens a filled-in form, and Delete asks first.
