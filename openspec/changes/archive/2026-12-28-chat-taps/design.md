# Design

## Context

See proposal.md for why. `list.js` has the tool `show_list`, its checks (`read`, `picturesWrong`), the A2UI message (`message`) and what a button asks (`asksOf`). `showList` in `chat.js` puts the message in `talk.messages`; `tap` finds the button there and gives its `asks` to `ask()`. `form.js` has a form's parts and checks, for the box and the page both, and `chat-page.js` draws them with `DRAW`. `FIRST` in `chat.js` words what waits for a **Yes**.

What Haiku sent on the cafe's box had `name`, `about` and `note` on all eight items, and no `buttons` on any. `buttons` may be left out, so the box took it as right.

## Goals / Non-Goals

**Goals:** the same buttons whichever AI is used; Play at once; names a person would use; days and times that are picked.

**Non-goals:** Turn off, Turn on or Delete without the AI; buttons on lists of other things; a list that updates itself; a date with a year.

## Decisions

**The AI says what a list is of, and the box does the rest.** `show_list` takes `{ title, of, items: [{ name, about, note }] }`, with `of` one of `playlists`, `photos_and_videos`, `pages` or `something_else`, and needed. `buttons` and `picture` go. `name` is the thing's own name, as `get_playlists`, `what_can_play` or `list_pages` gives it. An item with anything more, such as `buttons`, is refused with `The box adds the buttons and pictures itself.` Rejected: `buttons` as needed. A cheap model would still get them wrong at times, and each costs words. Rejected: the box guessing what a list is of by its names. A page and a playlist are often called the same.

**The box looks the things up when it shows the list**, with the tools that only look, as `picturesWrong` does now: `get_playlists` for playlists (`github`, `off`), `what_can_play` for photos and videos (`suits_the_tv`, and whether it is an upload), `list_pages` for pages. One it doesn't have is refused by name. Playlists are matched without regard to capitals, as `FIRST` does, and shown as the box has them.

**`list.js` makes the buttons** from what was found: `buttonsFor(of, thing)` gives `{ label, asks }`, or `{ label, asks, play }` for Play, where `play` is `{ playlists: [name] }` or `{ items: [path] }`. `asks` is the box's own words:

| Item | Buttons and what they ask |
|---|---|
| This box's playlist | Play, Edit, Turn on (when off), Delete: `<label> the playlist <name>` |
| A playlist from GitHub | Play, Edit, and Turn off or Turn on |
| An upload | Play, Edit, Delete: `Play the photo lake.png`, `Edit the tags of the photo lake.png`, `Delete the photo lake.png` |
| A video from GitHub | Play: `Play the video <its title>` |
| A page | Edit, Delete: `<label> the page <name>` |

What has `suits_the_tv` false has no Play, nor has a playlist with nothing in `plays_now` and no website. In the A2UI message Play's button has the event `play` with its `asks`, and the rest keep the event `ask`. What to play, and the exact name of each item, are kept in a map on the conversation by the list's id: `talkNow` sends every message whole to the phone.

**A name for a person**, `calledOf(path, all)` in `list.js`: the path without `photos/` and the number before the first dash; with the number when two uploads would then be the same, and the whole file name if that still isn't enough. A video from GitHub is called by its title, or its file name if it has none or another has the same title. `FIRST.remove_uploads` uses it too. It has the uploads already.

**Play goes round the AI.** `tap` sees `play` and doesn't call `ask()`. It is refused with `BUSY` while anything is worked on, and with `NOT_NOW` while a form is open, as other taps are. An open **Yes** question is left, with `You didn't tap Yes, so that wasn't done.`: no AI answers after it to say so. Then it says `asks` as the person's, runs, and says what came of it as the box's. If writing the pick throws, that is logged and it says `The box couldn't do that.` It counts as use of the conversation (`talk.last`). It needs no money set aside, no clock check and no count of questions, and works in a conversation that is full: the page leaves Play's buttons on there, and turns the others off.

**It runs through a function `createChat` is given**, `playNow({ playlists, items })`, as `pagePicture` is, and not through the `play` tool: that tool has no `schedule, but at most 12 hours`, and shouldn't get one for this. `website.js` gives it: the same checks as `show()`, which is split so both use them, then an override with both `expires`, 12 hours on, and `orSchedule: true`. `decideOverride` ends such a one at whichever comes first, worked out again each time, as it does now. `parseOverride` reads the flag, and an override without it is as before. It gives `{ until }` for the words, or `{ error }`: the box's own words, with the plain name for the path. Rejected: choosing at the tap between 12 hours and `until: 'schedule'`. If the schedule was then edited, the second could last for months, and the first would miss a new change.

**What the AI is told.** `talk.did` holds a line for each Play since the last answered question, at most 5: `[Since then the person tapped Play on your list, and the box did it: Playing Christmas until 11:00 PM.]` `ask()` puts them before the question, inside what is counted for the money. They are a text of their own in the request, not under `BEFORE`, which says that nothing was done, and not in what is kept for `talk.unanswered`. They go only where the turn is kept: `stop()` empties `unanswered` for a declined answer, and must leave these.

**What a tap tells the AI** is now `TAPPED` with the item in it: `It was on lake.png, photos/00001-lake.png.` The conversation shows only `asks`.

**A time is A2UI's `DateTimeInput`** with `enableTime: true`, which the box adds: the AI gives `{ label, path, checks }`. The value is `HH:MM`, as A2UI (ISO 8601) has it. A playlist may have `9:00`, so `startOf` makes that `09:00`. A field with only the hour typed gives an empty value, so the page looks at `validity.badInput` and says `Pick the whole time.` The page draws `<input type="time">`, which is the phone's own clock on Android and iPhone. Rejected: `enableDate` too, since nothing on the box takes a date with a year but a playlist's extra days, which are rare.

**A day is a part of our own, `DayPicker`**, as `PhotoPicker` is, since A2UI has no date without a year: `{ label, path, checks }` and the value `MM-DD`. The page draws a menu of months and one of days. Changing the month keeps the day if that month has it, or leaves it to be picked. A month with no day picked is held as `02-`, so it is kept over a reload as other values are, and `kindWrong` refuses it with `Pick the day too.` on the page and the box alike. February has 28.

**Both take only the check `required`**, start from `data` or empty, and are refused when `data` has something else, with what they take. `inWords` gives `5:00 PM` and `December 1`. `inWords` runs on the box and the page with no locale of the phone's in it, so it does it by hand.

**What the AI is told of forms** changes in `SAYS` and in one line of `RULES`: a time of day with `DateTimeInput`, a day of the year with `DayPicker`, both empty for all day or not set, and a `TextField` for a day such as `11-4thu` or `02-29`.

## How the scenarios are reached

`scheduler.test.js`, where overrides are tested now: `orSchedule`. `list.test.js`: what a list may have, `buttonsFor`, `calledOf`. `chat.test.js`: the rest over HTTP with its stand-in AI, whose box has the real `mcp.js` and `website.js`; Play's ends with its fake clock, and "at that time" by asking `logic` what is on then. The drawing with its stand-in elements. The pickers' checks in `chat.test.js` too, where the form scenarios are. A message with a `DateTimeInput` is checked once against A2UI 1.0's schemas, outside the repo.

## The rehearsal

It has no AI, so it can't show a list. It covers that `website.js` still starts and plays what is picked (`/api/show`), which this splits, that the player ends a pick, and that a tap needs the PIN. One new check: an override with `orSchedule` and an `expires` a few seconds on ends by itself. A tap on Play that changes the TV is tried on a practice box with a stand-in AI, and the pickers on a real phone.

## Risks / Trade-offs

- [A cheap model says `something_else` for playlists, and there are no buttons again] → the tool's words say which is which, and the trial counts it with Haiku, not only Opus.
- [A cheap model names a thing wrong, and a list takes another answer] → the refusal says which name. It costs a second or two, and shows no wrong list.
- [Play is one tap from changing the TV] → it ends by itself, and the conversation says when.
- [Lists in conversations from before the change] → conversations end with the restart.
- [An iPhone may fill in the present time when an empty clock is opened and closed] → not known; tried on a real phone before the merge, with clearing a time.
- [Edit on a playlist such as Thanksgiving, whose last day is `11-4thu`] → the AI has to use a text field for it. The refusal says so, and the trial has one with Haiku.

## Getting it onto the box

Setup on both boxes (`cd ~/tvBox && git pull && sudo bash scheduler/setup.sh`). Then `Show me all my playlists` on the cafe's box, which uses Haiku: each has its buttons. Going back is setup on the commit before.

## Design review

One round, December 28, 2026, by a fresh reviewer against the code. It found no delete without a **Yes**.

- BLOCKING, settled: an edit of the schedule after a tap could make a Play last for months. One override now holds both ends.
- WARNING, all settled: the AI could miss a Play after a declined answer; a playlist with nothing to show had Play; refusals had the folder and number; a month with no day was lost on a reload; a half-typed time went as empty; `9:00` was refused.
- SUGGESTIONS taken: what Play plays isn't sent to the phone; a **Yes** question says when it is left; a full conversation; Play counts as use; names that still clash; the iPhone's clock is tried on a real phone.

## Implementation review

One round, December 28, 2026, by two fresh reviewers. Nothing was blocking. 20,000 random schedules, each also edited after the tap, had no Play that lasted past 12 hours.

- WARNING, all settled, in the tests: which photo a question shows, Play not counted among the 40 questions, and the words on naming things weren't proved.
- SUGGESTIONS taken: a question names an upload as its list does; the AI is told exactly which photo was played; no Play on a GitHub video with ` + ` in its name.
- Left: taps on Play have no limit in a conversation. 500 of them made 56 KB for the page to read. It needs the PIN, and Start again clears it.
