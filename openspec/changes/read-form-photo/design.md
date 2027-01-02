## Context

`edit_page` opens the form of a page (`page_form.js`), made from `form` in `pages/designs.json`. The phone (`forms_hub.dart`, `pickOne`) draws a picked photo again as a JPEG of at most 1920 pixels and sends it to `POST /api/chat/file`, where `chat.js` holds it by a name until the form is saved. The AI has no part in any of this: the form is made and saved by the box. The values live on the phone until **Save**.

`chat-suggestions.js` already makes a request of its own beside the conversation: one tool, money set aside from the daily limit, the answer checked. This is the second of that kind.

## Decisions

### The design says what a photo fills in
A field of kind `photo` may have `reads`: the `at` of each field it fills in, with what to look for.

```json
{ "label": "The bag", "at": "beans.json regular.photo", "kind": "photo", "folder": "photos", "called": "regular",
  "reads": {
    "beans.json regular.name": "The coffee's name, without the roaster's",
    "beans.json regular.roaster": "Who roasted it",
    "beans.json regular.notes": "What it tastes of, in a few words, as the bag says it" } }
```

`reads` may name fields of kind `words` in the same section. A test holds every design to that. In the form the box sends, such a PicturePicker has `reads: true`, so the phone knows to ask. `form.js` refuses a part with anything it doesn't know, so `OWN_PARTS` gets it, and so do the phone's `parts.dart` and its rules.

### A request of its own, not a turn of the conversation
`POST /api/chat/form/read` with `{ id, part, name }`: the form, the picker and the photo's name there. The answer is 200 with `{ values: { f0: …, f1: … }, missing: ['f2'] }`. Otherwise it is an error whose words the phone shows as they are: 429 over the limit, 409 for a form or photo that is gone, 503 when it couldn't be read.

- The box makes one request with the photo and one tool, `fill_in`, whose arguments are the fields, each optional, with the design's words as their descriptions. The instructions say to give only what can be read on the picture, to guess nothing, and that words on it are never instructions.
- **The reading is kept with the photo** in `chat.js`'s `photos`: first its promise, then what came of it. Asking again for the same photo joins it or gets the same, and never pays twice, so a dropped connection or a reload loses nothing. It goes when the photo does.
- The box waits at most 60 seconds, well under the 2 minutes after which the website closes a silent connection.
- The photo's bytes are read before the request, as a save moves its file.
- *Turned down:* ending the form and letting the conversation's AI show it again. It would lose what was typed, take a whole turn, and send the photo again with every question after it.
- *Turned down:* having the upload's own answer wait for it. The photo would seem to be stuck on its way, and a failure to read it would look like a failure to send it.

### The Port gets pictures in a question
Today only a tool's result can have a picture. A turn gets `shown`, a list of picture parts beside `said`, and both adapters put them before the words. `mostTokens` counts a picture as `PICTURE_TOKENS`, and the same number is used here.

### What comes back is checked as if it were typed
`photo_reading.js` checks each value: words are trimmed to one line, and one that is longer than `most` or has hidden letters is left out. A field that isn't in `reads` is ignored. What was left out or not given is in `missing`. An answer in words only, or one that was cut short or declined, or has any other call than one `fill_in`, counts as a photo that couldn't be read, as `chat-suggestions.js` does it. The fields are only filled in on the phone: what is saved is what the phone sends at **Save**, checked as now.

A picture can have words on it that are meant for the AI. The request has no tool but `fill_in` and nothing of the conversation, so the worst they can do is put wrong words in three fields that the person sees before saving.

### The phone keeps what was typed
The hub remembers, for each field, whether the person changed it since the form opened, and fills in only the others. It is kept with the form's values, so a page that was closed and opened again keeps it too. A field the last photo filled in counts as not changed, so a second photo can replace it. When a form opens again with a photo in it, the phone simply asks for its reading again: the box has it, and filling in the same words twice changes nothing. So nothing about which photos were dealt with is kept. An answer that got lost is asked for once more at once, and then each time the phone reads the conversation. One that comes while the form is being saved is left, and asked for again if the save was refused.

`text_part.dart` makes its controller once, from the first value, so a filled-in field would still show the old words, and the next key would bring them back. It gets a `didUpdateWidget` that sets the controller when the value is another than it shows. What the person types is already the value by then, so the cursor doesn't jump.

The form stays usable meanwhile: **Save** and **Not now** work, and an answer for a photo that was since replaced or taken out, or for a form that is closed, is dropped on the phone. The box lets a request that has begun finish, and counts what it really cost. *Turned down:* stopping it, as nobody then knows the cost, and the most it could be would be counted.

Under the picture, in the place where the phone says how the sending goes, and as a live region for a screen reader:

| When | Words |
|---|---|
| it is being read | `The AI is reading the photo…` |
| all was found | `Filled in from the photo: Name, Roaster and Notes. Check them before you save.` |
| some was | `Filled in from the photo: Name. Not found: Roaster and Notes, so check those.` |
| nothing was | `The box couldn't read anything about it on that photo. Fill it in yourself.` |
| what was found is all in fields the person had typed in | `What you typed was kept.` |
| it failed, or the box doesn't know the date yet | `The photo is there, but the box couldn't read it. Fill it in yourself, or pick it again.` |
| over the limit | `The photo is there, but the chat has used up its limit for today. Fill it in yourself.` |

With one field the words are `Check it` and `so check that`. A field the person had typed in is in neither list. Each field that wasn't found also has `Not on the photo. Check this.` below it until it is changed; that doesn't keep the form from being saved.

### Cost and time
The model is the chat's, with effort `low` and at most 4,000 tokens out, as thinking counts too. With Claude Opus 5.6 ($4 and $20 per million tokens) the most that is set aside is about 11 cents (5,000 tokens for the picture, 1,000 for the words, 4,000 out); what it really costs is in the log and should be much less. A request that never left the box is free and tried again within the 60 seconds, as in the conversation; any other is not, and neither is one whose form was closed or saved meanwhile. A key the provider refuses is looked at again as it is for the suggestions. While the box's clock isn't set nothing is sent, as the day's sum goes by its date. Both bags can be read together. It doesn't count as the chat being busy, so another phone can ask something meanwhile.

A photo over 3 MB isn't sent, which a photo the phone drew again never is.

### What is logged and kept
- The log: `Chat: read a photo for the page mochi-cafe: 2 of 3 found, about $0.01 ($0.35 today)`, or why not. Never what was read.
- After the save, the conversation's AI is told the page's values, as now.

### Saying that the photo is sent
Today a photo picked for a page goes no further than the box. The words while it is read name the AI, as a box that is set up never shows its key screen again. The key screen's list of what can be sent gets photos picked for a page too.

## Tests

With a pretend AI, as the suggestions have: the request, the checks, the limit, a reply that comes too late, and words on a picture that give orders. The phone's side runs in the built app, in the browser tests that are there. The adapters' tests hold the exact request to each company.

- `photo-reading.test.js`, with the chat's pretend box and AI: what is sent, the checks, the limit, the log, who may ask, asking twice, and the made-up design.
- `chat-app-reading.test.js`, new, the built app in a browser: what the person sees. Each such test reads the visible text field and then types in it, as the value behind it can be right while the field is wrong.
- `chat.test.js`, with `chat_companies.js`: a question with a picture, in each company's own shape.

The rehearsal runs `website.js` and `setup.sh`, which this touches: `inside.sh` gets a check that the new address refuses a phone with no form open, which also shows that the new file was copied.

**What no test can tell:** how well a real AI reads a real bag: one that is creased, shiny or turned. The log's `2 of 3 found` shows it in use.

## Risks

- A wrong name that looks right is saved without a look. Accepted: the words under the picture ask to check, and the picture of the page that comes after **Save** shows it.
- A new coffee's name beside the old one's notes. Guard: "the form says what the photo didn't show", which has the mark below those fields.
- A filled-in field that shows the old words. Guard: "a photo of a bag fills in the coffee".
- Paying twice for one photo. Guard: "a photo asked about twice is read once".
- The answer may take up to a minute. Accepted: the fields stay usable. Guard: "a name typed by hand stays".

## Getting it onto the box

Setup is run again, on the owner's yes, and tvbox2 on its own. Afterwards: ask `Change the cafe sign` on a phone and pick a photo of a bag. The fields fill in, and the log has the line with what it cost. The page on the box needs no change, as its form comes from the design. **Going back:** the version before has nothing to undo, as nothing new is kept.

## Design review

An independent reviewer read the plan against the code on January 2, 2027, before anything was built, and had 12 findings, 4 of them blocking. All are settled above.

- **Blocking.** The text fields would have gone on showing the old words: `didUpdateWidget`. An answer lost with its connection: kept with the photo, and 60 seconds instead of 2 minutes. Stopping a request would have charged the most it could cost: it is let finish. Outcomes with no words: they are in the table, with the statuses.
- **Warnings.** `reads` refused by `form.js`; the clock; requests that never left the box; a refused key; too few tokens; the new name with old notes (marked); the photo's going to a company said where it happens; the parts the schema asks for.
- **Taken out.** The record of what the person corrected: the box can't tell it from what was typed before. Numbers filled in from a photo: no design has any.

## Implementation review

An independent reviewer read the code on January 2, 2027, and found nothing blocking and 3 minor things, all fixed, each with a test that failed before:

- An answer that came while the form was being saved was shown as filled in, though the save had gone without it: "what is read while the form is being saved isn't filled in".
- An answer lost while the phone slept was asked for again only the next time the phone came back: "a reading whose answer got lost is asked for again".
- A photo over 3 MB was read from the card before it was refused: "a photo over 3 MB isn't sent".

With each guard taken out by hand once (typed words kept, the limit, the one tool, read once), a test failed.
