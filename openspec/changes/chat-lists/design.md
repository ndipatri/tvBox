# Design

## Context

See proposal.md for why. The chat has one tool of its own, `show_form` (`chat-form.js`): `form.js` checks what the AI gave and makes an A2UI 1.0 message with the catalog `tvbox:form-1`, and `chat-page.js` draws it with `DRAW`. A form is the open question of a conversation (`talk.asking`): there is one at a time, it stops the loop, and it goes once sent. A list is not a question. It is something said, stays in the conversation, and there can be several.

`FIRST` in `chat.js` holds what waits for a **Yes**, by tool. A tool that deletes and isn't in it is refused. `GET /api/uploads/picture?name=` makes a small picture of an upload or a video from GitHub, and answers 503 when it is busy.

## Goals / Non-Goals

**Goals:** a list of anything, drawn as A2UI; buttons that can do no more than words can; no packages.

**Non-goals:** a list that updates itself; sorting, searching or picking several items; a date or clock field; lists for agents other than the chat's.

## Decisions

**A tool of its own, `show_list`**, in `list.js` beside its checks. The AI gives `{ title, items: [{ name, about, note, picture, buttons: [{ label, asks }] }] }`, and the box makes the A2UI message: `createSurface` with a `List` of `Card`s, each a `Column` of `Text`, `Image` and a `Row` of `Button`s. Rejected: letting the AI give the parts, as for a form. A list always has the same shape, so ids and nesting are only ways to get it wrong, and it would take about three times the words, which are what an answer costs and how long it takes. Rejected: A2UI's list template bound to a data model. The page would need a second way to draw parts, for a list of 30 at most.

**A catalog of its own, `tvbox:list-1`**: `List`, `Card`, `Column`, `Row`, `Text`, `Image`, `Button`, with the names and properties of A2UI's basic catalog. A form's rules (a button is needed, a picture is a page's) don't fit a list. The page's `DRAW` is used for the parts both have. `Image.url` is the box's own `/api/uploads/picture?name=…`, made by the box from the name.

**`show_list` ends the answer** when everything before it in the same answer went well. Its result, `Shown. The person sees it, with its buttons.`, goes in `talk.owed`, which is sent with the next question, as is done now for an answer that was cut off. So a list costs no further answer to say "Here is the list". Words the AI gave with it are shown above it. If something before it failed, or more was asked for after it, the loop goes on: nothing is left undone without a word.

**The list is a message in `talk.messages`**, `{ who: 'box', text: '', list: <A2UI message> }`, with an id from the box and `As of <time>` as a caption. `GET /api/chat/talk` already gives those, so a reload brings it back, and it goes with its conversation.

**A tap is `POST /api/chat/tap` with `{ id, button }`**, and never the words. The box finds the button in that conversation's own lists and passes its `asks` to `ask()`, so a tap has every limit and refusal a question has: the daily limit, one request at a time, 40 questions. It differs in one thing: while a form is open a tap is refused, since one stray tap would lose what was typed. What the AI is sent has a note before it: `[Tapped on a list you showed before. It may be old: look at what is there now before you change anything.]`. The conversation shows only `asks`.

**What a button would do can't be checked by the box**, since `asks` is words. It doesn't need to be. The person sees the words at once as their own, and every delete, replaced playlist and new website still goes through `FIRST`. `asks` is at most 200 letters, and `label` 20.

**The box doesn't add buttons itself.** The AI is told which fit, in the tool's words:

| Item | Buttons |
|---|---|
| A playlist of this box | Play, Edit, Delete |
| A playlist from GitHub | Play, Edit, Turn off or Turn on |
| An uploaded photo or video | Play, Edit, Delete |
| A video from GitHub | Play |
| A page the box hosts | Edit, Delete |

Editing a playlist from GitHub makes this box's own version of it, which **Put the playlist … back as GitHub has it** undoes, as now. `Play` for one photo goes by its tag, or as `play` allows; where it can't be played alone the AI leaves the button out. Rejected: the box putting buttons on by itself from a `kind` the AI gives. It would be surer, but every new kind of thing would need code. The trial says whether the AI's choice is good enough.

**Edit is a rule, not a feature**: for a request to edit something, read it, then `show_form` filled in with what is there, then `save_playlist`, `tag_upload` or `change_page_data`. For a playlist the form has its name, its tags as a `ChoicePicker` of the tags there are, its first and last day, its weekdays and its hours. One with several sets of hours gets a line for each. The question that follows says what would change (`changeInWords`).

**A delete button looks like one.** The page draws a button whose label is `Delete` in red. This is only looks: the **Yes** comes from the tool.

**The page asks for pictures one at a time**, since the box makes only a few at once and answers 503 when busy. After a 503 it tries once more, then leaves that picture out.

**In the log of conversations**, `show_list` is there as a tool used, with its items. `chat-log.js` shows it as `Box showed a list: <title>: <names>`, and a tap as `Person tapped: <asks>`.

## Tests

`list.test.js` loads `list.js` for what a list may be and the message it makes. `chat.test.js` reaches the rest over HTTP with the stand-in AI, as for forms, and the drawing with its stand-in elements. The message is checked once against A2UI 1.0's `agent_to_renderer.json` and `catalog.json`, outside the repo. The rehearsal has no AI, so it checks only that the new file is installed and that a tap needs the PIN. A **Delete** that is tapped, then answered **No** and **Yes**, is tried on a practice box with a stand-in AI.

## Risks / Trade-offs

- [The AI leaves out Delete, or puts it where it can't work] → the tool's words say it for each kind, and the trial counts it. The box refuses a delete that can't be done, in words.
- [A tap costs a few cents and takes some seconds with Opus] → buttons show that they were tapped at once. If it feels slow, a later change can run **Play** with no AI.
- [Deleting makes a list out of date] → its caption says when it is from, and the AI looks again before it acts.
- [Every tap counts towards the 40 questions of a conversation] → **Start again** is there, as now.
- [A long list makes the conversation longer, and each later question dearer] → 30 items at most, two short lines each.

## Migration Plan

Setup on both boxes. Conversations end with the restart, as always. Going back is setup on the commit before.
