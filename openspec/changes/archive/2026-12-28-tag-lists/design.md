# Design

## Context

A tag is on an upload in `tags.json`, or comes from a video's folder in GitHub. Playlists name tags in `anyOf` and `except`. Nothing holds a list of tags: one exists while something has it or names it.

## Goals / Non-Goals

**Goals:** the buttons the owner expected, put on by the box as for the other lists; a rename or a delete that can't be left half done by an AI that forgets a photo.

**Non-Goals:** changing GitHub's tags; joining two tags into one; a tag with no use kept for later.

## Decisions

- **Which tags can change: those the box doesn't depend on.** Not `upload`, which every upload has; not `portrait` and `landscape`, which say what shape an upload is taken for; not one from a GitHub video's folder or named by a GitHub playlist as GitHub has it. Those get **Play** only. An upload that has one of them loses it with the photo's own **Edit**.
- **One request to the box for each change, not many from the AI.** It works everything out first, then saves up to three files in the program that plays, and puts back the first when a later one can't be saved. Only a power cut between two of them can leave it half done. The alternative, `tag_upload` for each photo and `save_playlist` for each playlist, costs an AI call each and can stop in the middle.
- **A rename to a tag in use is refused.** It would join the two, and nothing could tell them apart again.
- **A delete that would leave a playlist with nothing to play is refused**, naming it: a playlist needs a tag or a web page. The person deletes or changes that playlist first. Deleting it along with the tag would be more than was asked.
- **What is picked now follows.** A pick of the tag is renamed with it. On a delete the tag leaves the pick, and a pick of nothing else ends, so the TV goes back to the schedule, not to black.
- **Play for a tag is the list's Play**, with the same end: when the schedule next changes, 12 hours at most.
- **Edit asks the AI for a form**: the name, and which of the person's own photos and videos have it. Then `rename_tag`, and `tag_upload` for each one that changed. A rename isn't asked about again: they typed it and tapped Save, and it can be renamed back.
- **`GET /api/tags/all`**, as `GET /api/items` gives only uploads and names.

- **A file that can't be read stops it.** It would be read as empty, and saved so.
- **Playlists are changed as they are written**, so one with a mistake in it keeps its tag in step, and one that is off or an edit of GitHub's stays so. Tags left for a photo that is gone aren't counted, and are kept as before.
- **With over 30 uploads, Edit asks only for the name**: a form's list takes 30. A photo's own **Edit** changes its tags.

## Risks / Trade-offs

- [An edit of a GitHub playlist on this box names the owner's tag] → it is the box's copy, so it is changed like the others.
- [A playlist that left the tag out would show those photos] → the question says so.
- [A delete can't be undone in one step] → it needs **Yes**, which says how many it comes off and which playlists.
- [Two lists open, one from before a rename] → a tap names a tag that is gone, and the box says there is none.
- [`list_tags` adds to what each question costs] → three short tools; the descriptions stay to a sentence or two.

## Getting it onto the box

Setup on both boxes. Going back is setup on the commit before; tags stay as they were changed.

## Design review

Three blocking points, all taken: a playlist with a web page and `except` tags would have been skipped after a delete; a rename to `portrait` or `landscape` wasn't refused; and files that can't be read would have been emptied. Also taken: the question about playlists that leave a tag out, putting back a half-done save, the 30 uploads a form can list, and changing the two requirements this contradicted. Not taken: dropping the tags of photos that are gone in this save, which is as every other save does it.

## Code review

Six points, all taken: a rename to a tag that only GitHub's own version of a playlist names is refused, as it could never be changed back; a playlist with a mistake in it no longer stops a change of tags; the chat and the box agree on what a delete would leave empty; the question reads right when nothing has the tag; a playlist that is GitHub's again after a delete follows GitHub again; and tests for what broken code got past.
