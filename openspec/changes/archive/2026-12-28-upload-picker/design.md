# Design

## Context

A form's `ChoicePicker` has at most 30 options, all written by the AI, with words only. A list shows small pictures from `GET /api/uploads/picture`, which makes each one anew with mpv, one at a time, and refuses when 16 wait.

## Goals / Non-Goals

**Goals:** pictures in place of names; no upload left out; no limit of 30; nothing deleted without **Yes**.

**Non-Goals:** pictures of GitHub's videos in a form; taking `upload` off a photo; keeping small pictures on the card.

## Decisions

- **A part of its own, `UploadPicker`: `{ label, path, tag, checks }`.** The AI says where it goes, and the box puts in every upload, newest first, when the form is shown. With `tag`, those that have it start ticked. The alternative, pictures on a `ChoicePicker`'s options, still has the AI copy every name, at a cost for each, and an upload it forgets would look as if it had lost the tag.
- **It starts from `tag` or empty, never from `data`,** so what is ticked is what is so.
- **The AI is told what changed.** With `tag`, the answer gives how many are ticked, those newly ticked and those no longer. The whole list would cost for every upload and says nothing more. `tag: upload` is refused, as unticking there could mean nothing.
- **`tag_upload` takes a list of names,** in one save, all or none. One call for each would stop partway: an answer and a question both have limits. `name` becomes `names`, as in the other tools for uploads.
- **One such field in a form,** so there is no doubt which one the changes are from. With a `length` check of at most 1 it picks just one.
- **A `ChoicePicker` with uploads in it is refused,** and the AI told of `UploadPicker`: a rule in words alone gets forgotten.
- **What is sent back is checked against what was shown,** as for a `ChoicePicker`.
- **The page shows each as a tile:** the tick, the picture, and `Video` on a video. The name shows until the picture is there, and stays if there is none. It is also what a screen reader says.
- **Pictures load one after the other, and only those scrolled to,** where the browser can tell. The box makes each with mpv while the TV plays. Those of an open form go before a list's, one scrolled past is dropped, and they stop when the form closes.
- **The conversation says how many were ticked,** such as `2 photos and 1 video`, not the names.
- **`upload` keeps its name and stays on every upload.** Its **Edit** opens a form with a `FilePicker`, a tag for the new ones that may be left empty, and an `UploadPicker` with nothing ticked, for those to delete. Unticking to delete was turned down: in every other tag's form it leaves the photo on the box. The owner chose this on 2026-12-28.
- **A form may be 200,000 letters when it is sent back,** not 40,000, for every upload ticked.
- **`remove_uploads` asks as it does now,** with the pictures of the first eight.

## Risks / Trade-offs

- [Hundreds of uploads make a long form] → the tiles are three across, the pictures load as they are scrolled to, and the names cost the AI nothing before some are ticked.
- [An upload is deleted by someone else while the form is open] → the tool that is then used refuses and names it.
- [Two forms for one tag, open on two phones] → only what changed in each is saved.

## Design review

One blocking point, taken: tagging one upload in a call would have stopped partway through many. Also taken: the size of what is sent back, refusing `tag: upload`, the pictures' order, `add_uploads` with an empty tag and when it fails partway, one field in a form, and changing the requirement for a list's buttons, not adding beside it. That requirement is copied from `tag-lists`, so `tag-lists` is archived first.

A review of the code found five smaller points, all taken: a picture that didn't come is asked for again, a form whose main button would drop the ticks is refused, at most 100 names go in one call as an answer has a limit, a path called `constructor`, and gaps in the tests.

## Getting it onto the box

Setup on both boxes. Going back is setup on the commit before.
