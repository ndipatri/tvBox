# Design

## Context

A playlist is on when any entry of its schedule is. An entry from 01-01 to 12-31 with no `weekdays` and no `times` is on always, and an empty schedule never is. The AI makes the form out of the parts in `form.js`, so what a playlist's form asks is in its instructions.

## Decisions

- **A `ChoicePicker` with one answer, which exists.** No new part. The days and times stay under it, as a form can't hide a part; the choice's own words, "On the days and times below", say when they count.
- **The instructions say what each choice is saved as**, so a leftover time below doesn't come along.
- **The box doesn't make the form itself.** It would hold for any model, as with the buttons on lists, but it is a form of its own to build, with schedules of several parts. Worth it only if an AI leaves the choice out.

- **The box keeps to one, not the AI.** The rule is in the two places a playlist can start to play all the time: a save of the list and the switch. So it holds for the chat, the tools and plain HTTP, whichever model asks.
- **The other is turned off, not changed.** Its schedule stays, so it goes back on with one tap. Making it "only when picked" would lose what it had.
- **All the time is what the schedule comes to**, not a flag: one entry that covers every day of the year, all day. 00:00 to 23:59 counts, as a form can't say 24:00. Several entries that only together fill the day don't.
- **Only when one starts to.** Moving, renaming or changing another playlist turns nothing off, so a box with two from before this rule stays as it is until one of them is chosen again. If one list makes several play all the time, the highest stays on.
- **Those with hours stay on.** One above the all-the-time playlist still takes its hours, as with Christmas evenings above a cafe page. One below is hidden, as it was before.

## Risks / Trade-offs

- [An AI takes the days below along with "All the time"] → the page asks before any change of when a playlist plays, and a list shows how it came out.
- [On a playlist high in the list, "All the time" hides those below it] → the AI is told to say so.
- [A GitHub playlist that plays all the time can arrive with a sync, beside one that does] → the higher plays, as before. No GitHub playlist is like that today.
- [Turning on the cafe's playlist, which plays all the time, now turns off another that does] → the answer says which.
- [Turning off the one that plays all the time doesn't bring back the one before it, so the TV may go black] → turning that one on again swaps them in one step.

## Getting it onto the box

Setup on both boxes. Going back is setup on the commit before.
