# The box puts the buttons on lists, and quicker taps

## Why

The cafe's box showed a list of its playlists with no buttons at all (December 28, 2026). The AI is told which buttons go on what, and may leave them out: Opus put them on in a trial, and Haiku, which that box uses, didn't. The box knows what each thing is and what can be done to it, so it shouldn't depend on the AI for that.

Three more things are clumsy. **Play** goes through the AI, about 7 seconds and up to 10 cents for something the box can do at once. A tap on a photo puts `Delete the photo photos/00001-lake.png` in the conversation. And a form asks for days and times as `12-01` and `17:00`, to be typed.

## What Changes

- **The box puts the buttons on a list.** The AI says what the list is of (playlists, photos and videos, pages, or something else) and names each thing. The box looks each one up and adds the buttons that fit, and the small picture. The AI can no longer leave one out, or put one where it can't work.
- **Play is done by the box at once**, with no AI: nothing is spent, and it works at the daily limit and while the internet is down. The conversation shows `Play the playlist Christmas` and `Playing Christmas until 11:00 PM.` The AI is told of it with the next question.
- **Play from a list always ends**: when the schedule next changes, or after 12 hours if that is sooner. Without that, one tap on the cafe's box, whose sign is on all day every day, could last most of a year.
- **Plain names.** The conversation says `Delete the photo lake.png`, and the question before a delete `Delete lake.png?`, with no folder and no number.
- **A time is picked on the phone's own clock**, with A2UI's `DateTimeInput`. The conversation shows `5:00 PM`.
- **A day of the year is picked by month and day**, with no year, as playlists repeat every year. The conversation shows `December 1`.

Everything but **Play** still goes through the AI, and every delete still waits for **Yes**.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `box-chat`: the box puts the buttons on a list, **Play** needs no AI, taps and questions use plain names, and forms can have pickers for days and times.

## Impact

`chat.js`, `list.js`, `form.js`, `chat-form.js`, `chat-page.js`, `chat-log.js`, `website.js` and `logic.js`; their tests, the rehearsal, the README and the tvbox-schedule guide. No new files on the box and no packages. The tools other agents have stay as they are. Both boxes need setup.

## Assumed product decisions

- **Which buttons:** this box's own playlist has Play, Edit and Delete, and Turn on as well when it is off. One from GitHub has Play, Edit, and Turn off or Turn on. An uploaded photo or video has Play, Edit and Delete; a video from GitHub has Play; a page has Edit and Delete. What has nothing to show on the TV as it faces has no Play.
- **A list of something else has no buttons**, such as the coffees on a sign. Rejected: letting the AI make up buttons there, which is what failed.
- **12 hours is the most a Play tap lasts.** Asking in words still allows any length. Rejected: only until the schedule changes, as the AI does now, for the reason above. Rejected: always one hour, too short for an evening.
- **Only Play skips the AI.** Turn off and Turn on could too, and are tapped less. Edit needs the AI for its form, and Delete keeps the path that asks for **Yes**.
- **Play needs no Yes.** It deletes nothing, and asking to go back to the schedule undoes it.
- **A day has no year.** Rejected: the phone's calendar, which always shows a year. `December 1, 2026` would look like a playlist for this year only.
- **February 29 can't be picked.** A playlist that starts or ends on it doesn't play in 2027, 2029 or 2030, which have no such day. The last day to pick is February 28.
- **Days such as Thanksgiving stay typed**, as `11-4thu`: a month and a day can't say them.
