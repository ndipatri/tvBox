## Context

The page edits a copy of the box's filters. **Edit** opens an editor; its **Done** button reads the editor into the copy (`readEditor`) and **Save filters** sends the copy. Nothing reads an open editor on Save.

## Decisions

**One function puts an edit into the list:** `applyEdit(list, i, next, original)` (DOM-free): `i` -1 adds `next` at the end; otherwise it replaces filter `i`, keeping a GitHub filter's `github` name and marking it edited. Done and Save both use it.

**Save applies an open editor first,** then sends, so tapping Save is enough. Cancel still drops the edit.

**Done editing is a primary button,** like Save filters, so it's the obvious next tap; Cancel stays plain.

## Testability

`website.test.js` runs `applyEdit` from the page (adding, replacing, a GitHub filter kept as GitHub's but edited), and checks that Save applies an open editor before sending, and that Done editing is a primary button.

## Rehearsal

Page only, and the rehearsal doesn't run the page's script, but it is run as usual.
