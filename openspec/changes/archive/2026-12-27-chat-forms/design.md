# Design

## Context

The chat (`chat.js`) sends a question to the AI, runs the tools it asks for, and gives the phone the conversation through `GET /api/chat/talk`, which the phone reads once a second while the box works. A delete already stops the loop: `talk.asking` holds the calls not yet done until **Yes** or **No**. A form is the same kind of stop.

A2UI 1.0 (https://a2ui.org/specification/v1.0-a2ui/, current since June 2026) is a format for an AI to describe a form as data: a flat list of components with ids, values bound to a data model with `{"@path": "/x"}`, and buttons that send a named event with the values. It has no file picker in its basic catalog; an add-on is an open pull request in its repo (a2ui-project/a2ui#3994). It lets an app have a catalog of its own.

## Goals / Non-Goals

**Goals:** a cafe sign made, and any part of its contents changed, from the phone alone. Forms that know nothing of cafes. No packages.

**Non-goals:** changing a design's layout; forms outside the chat (an agent on a computer asks in its own way); A2UI's streaming, templated lists and functions other than the checks below; reading a bag's label from its photo.

## Decisions

**The AI shows a form by calling a tool, `show_form`.** It gives `components`, `data` and nothing else; the box makes the A2UI message round it, with an id of its own. The tool's own words have no `@` (`path`, `checks`), and the box puts them into A2UI's `@path` and `@checks`: AI companies limit which letters an argument's name can have. A tool call is already checked, answered and kept in the conversation, and works with any provider's adapter. Rejected: A2UI written in the AI's words, which has to be found and mended. The tool is the chat's own (`chat-form.js`), added to the ones from `mcp.js`: `/mcp` has nobody to show a form to. `mostTokens`, the look-ups by name and `buildAsk` take the chat's list, not `agents.tools`. `runCalls` takes `show_form` out before `agents.wrong`, which doesn't know it, and `form.js` checks it.

**The box has its own catalog**, `tvbox:form-1`, in `form.js`. Its parts have the names and properties of A2UI's basic catalog, fewer of them, and one of the box's:

| Part | From A2UI's | Kept |
|---|---|---|
| `Column`, `Row`, `Card`, `Divider` | yes | children by id |
| `Text`, `Image` | yes | `Image.url` is only `<page>/<file>` on this box |
| `TextField` | yes | `shortText`, `longText`, `number`; `obscured` is refused |
| `CheckBox`, `ChoicePicker`, `Slider` | yes | |
| `Button` | yes | an `event` only |
| `PhotoPicker` | the box's own | `label`, `value`; close to the add-on's `FileUpload` |

`@checks` takes `required`, `length` and `numeric`. A2UI's number field holds text; `form.js` takes and gives a number, or empty text, since `change_page_data` tells 11.5 from "11.5". A slider can't be empty, so one with nothing to start on is refused. The tool's arguments are described from the same list, so the two can't differ.

**The page draws forms with its own code**, about 200 lines of plain JavaScript. Rejected: `@a2ui/lit`, which needs `lit`, `zod`, `@a2ui/web_core` and four more, a bundler, and updates. The box has no packages, and the chat's page runs only its own script.

**`form.js` runs in both places**, as `store.js` does for the sign: the box checks the AI's form and the phone's answer with it, and the page, which has it written into its own script, for the checks beside each field. The box never trusts the page's check. It has no DOM code, so Node tests reach all of it. The drawing is in `chat-page.js`, tested with stand-in elements, as the sign's phone app is.

**A form is held in `talk.asking`**, as `{ id, form, results, calls }`, and is the last thing done in an answer. Every call after it gets the result `Not done: the form comes first. Ask again once it is filled in.`: it was written before anyone filled the form in. So all that goes to the AI is known when **Save** comes, and the money set aside is right. What differs from a **Yes**:

- It doesn't end after 10 minutes, only with its conversation. A photo sent for it starts the conversation's hour again.
- `POST /api/chat/form` answers it: `{ id, message }`, at most 40,000 characters. It sets the money aside first. At the daily limit, or in a conversation too long to go on, it refuses and the form stays.
- `POST /api/chat/form/close` is **Not now**. It asks no AI, so it works while another phone is being served. `leave()` gets words of its own for a form: `The person closed the form. Nothing was done.`
- `/answer` refuses a form, and `/form` a **Yes** or **No** question, so a chat page left open from before the update can't answer one. A sent form's id is remembered in its conversation, to tell `That form was already sent.` from `That form is closed. Ask for it again.`

**What was typed is kept in the phone's `sessionStorage`** under the form's id. Anything kept for another id is cleared. Opening the camera can make Android drop a page from memory. Photos are on the box by then, so only their names are kept.

**A photo goes to the chat's `/photo` address** as raw bytes, streamed like an upload and counted as it arrives, since the website's other requests are text of at most 10,000 characters. It is kept in memory, by name, in one small store that `website.js` makes and gives to the chat and to `POST /api/pages/picture`. Its place and size count from the moment it starts, at most 8 in a form and 60 MB on the box, and are given back if it fails or its conversation is over when it ends. `drop()` and `leave()` empty them. Its name can show in the log, which anyone on the Wi‑Fi can read, so it is no secret.

**A form's picture is a page's file.** `website.js` gives the chat a function that reads one: only `.jpg`, `.png`, `.gif` or `.webp`, at most 8 MB, when the phone asks, at `/api/chat/form/picture/<n>`. The page can't load it from port 8090, which its own policy forbids. The file itself is open to anyone on the Wi‑Fi, as every page is.

**Pictures put on a page always get a new name**, and nothing is replaced, so `put_picture` needs no **Yes** and the data never names a picture that isn't there: picture first, then `change_page_data`. Both kinds are made afresh by the small-picture maker, at 1600 pixels or their own size if smaller: the box doesn't rely on the phone having taken out where a photo was taken. A photo from the chat is written to a folder of its own in the system's temporary one for that, and removed at once.

**A page starts with its data files, every value empty** (`starts` in `pages/designs.json`), so `change_page_data` works on a new page by its present rules, each value with `was: ""`. Rejected: letting it make files and parts that aren't there, which would hide a mistyped name. The files aren't in the design's folder, because putting a design on a page again, to update it, must not empty its owner's coffees.

**`pages/designs.json`** has, for each design, whether it has its own code, its `starts`, and one plain sentence for each part. The sentence for a photo says to give the name without `photos/`, which the sign adds itself. `list_pages` matches a page to a design by the page's `<meta name="description">`, so the Mochi Cafe page needs no change. A test checks that the sentences name every part `store.js` reads. A sign put on by hand that has never been saved has no data files, so the tools can't fill it in: the AI is to say so, and that one save in the sign's phone app makes them.

**`see_page` runs `takePagePicture` in the website**, for the box's own page only, by the box's number address as the player does for its own pages, one at a time, at the TV's size and way up. It gives the picture as a small-picture JPEG, like the TV's, and removes the file Chromium made, which is on `/run`, in memory. A page that didn't load comes back from `takePagePicture` as a note: `see_page` gives the reason instead. It takes about 10 seconds and is apart from the player's, so two Chromiums can run at once for that long.

**Setup copies `pages/` to `/opt/tvbox/pages`**, and `form.js` and `chat-form.js` with the rest. The box's repo folder could be ahead of its software. The code looks for the designs beside itself, then in the repo's `pages/`, for the tests. The commit noted as the box's software counts `pages/` too, in `setup.sh` and `sync_videos.sh`.

**The AI is told**, in the chat's `RULES`: use a form when several things or a photo are needed, and not for one small change; read the page first and fill the form with what is there; ask only for what may change; put each `was` from that reading, so nobody else's change is lost; look with `see_page` after; leave the TV alone unless asked. The sentence that says photos can't be sent goes.

**Claude Opus 5.6 goes first in Anthropic's list and gets `maxTokens` 8000**, from 4000: its thinking counts too, and a form for a whole sign is long. The most a request can cost, which is set aside first, goes up by 8 cents. A box already set up keeps its model.

## Cost

An estimate, to be measured in the trial. The tools and instructions are about 7,000 tokens, 4 cents the first time and a tenth of a cent or so after. A new sign takes about five answers. I expect 15 to 30 cents with Opus, so a $2 day has room for several.

The setup page says `about 15 cents a request` at most, and the README has a line on cost: both change to what the trial finds.

## Tests

These tests change with it: the list of tools the AI is given, the first model, the commit's folders in `setup.test.js`, and the lists of tools in `mcp.test.js`. The chat's own addresses are kept out of the list of those that need a tool.

Node reaches every scenario: `form.test.js` for `form.js`; `chat.test.js` with its pretend companies; `pages.test.js`, `website.test.js` and `mcp.test.js` with pretend picture makers; `espresso.test.js` for the sign and the designs; `setup.test.js` for the files.

The rehearsal runs `setup.sh`, the website and Chromium, so it gets new checks: the design is on the box, a page made from it is pictured by `see_page` with Chromium and nothing is left in `/run`, and an upload with a place in it is put on the page without the place.

**Trial with a real key**, before the merge and only once the owner says yes to the cost: ten requests to Opus on a practice box, such as a new sign, a new bag, a changed name, a grind (no form), and hours for a filter (a form that isn't a cafe's). It passes when no form is refused twice in a row and the sign ends as asked every time. The owner puts in the key.

## Risks

- **The AI builds a poor form.** → It is told what is wrong and can try again; the trial shows how often. The design's sentences say what each part is.
- **A page's own words lead the AI to show a misleading form.** → No hidden fields, no other websites, a line on every form about passwords, and **Yes** as before.
- **Two people change a sign at once.** → `was` refuses the later one, and the AI reads again and says so. The photo it had already put there stays, unused.
- **Unused pictures add up.** → About half a megabyte each, on a card with room. Said in the guide.
- **A2UI changes.** → The format is only between the box and its own page, so nothing breaks.

## Getting it onto the box

Setup on both boxes: `cd ~/tvBox && git pull && sudo bash scheduler/setup.sh`. Then the first lines of the log, and the visitor page. In the chat, **Settings** shows which Claude is used: pick Opus there on a box set up before this.

Only the real box and phone can show: the camera and photo picker on the owner's Android phone, a form's look on its screen, and the time `see_page` takes on a Pi while a video plays.

## Design review

Done on December 27, 2026 by a separate reviewer, against the code. Two findings were blocking, and both changed the plan:

- **Photos would reach the AI after all**, in the picture `see_page` gives. The proposal, the specs, the setup page and the README now say so.
- **Calls after a form in the same answer** would run on what the AI wrote before it was filled in, and make the money set aside wrong. A form is now the last thing done in an answer.

The warnings, each settled above or in the specs: how a form is closed, and refused where a **Yes** is wanted; that `mcp.js` doesn't know `show_form`; photos that arrive after their conversation has ended; places for photos running out; the box making chat photos afresh too; what `see_page` gives and clears, and what it says of a page that doesn't load; how a form's picture is read; a form that ended being called sent; the price on the setup page; and the page scrolling past the form.
