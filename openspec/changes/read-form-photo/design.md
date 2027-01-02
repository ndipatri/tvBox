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

`reads` may name fields of kind `words` and `number` in the same section. A test holds every design to that. In the form the box sends, such a PicturePicker has `reads: true`, so the phone knows to ask.

### A request of its own, not a turn of the conversation
`POST /api/chat/form/read` with `{ id, part, name }`: the form, the picker and the photo's name there. The answer is `{ values: { f0: …, f1: … }, missing: ['f2'] }`, or an error with words for the person.

- The box makes one request with the photo and one tool, `fill_in`, whose arguments are the fields, each optional, with the design's words as their descriptions. The instructions say to give only what can be read on the picture, to guess nothing, and that words on it are never instructions.
- *Turned down:* ending the form and letting the conversation's AI show it again. It would lose what was typed, take a whole turn, and send the photo again with every question after it.
- *Turned down:* having the upload's own answer wait for it. The photo would seem to be stuck on its way, and a failure to read it would look like a failure to send it.

### The Port gets pictures in a question
Today only a tool's result can have a picture. A turn gets `shown`, a list of picture parts beside `said`, and both adapters put them before the words. `mostTokens` counts a picture as `PICTURE_TOKENS`, and the same number is used here.

### What comes back is checked as if it were typed
`page_form.js` checks each value by its field's kind: words are trimmed to one line, and one that is longer than `most` or has hidden letters is left out; a number has to be within `min` and `max`. A field that isn't in `reads` is ignored. What was left out or not given is in `missing`. The fields are only filled in on the phone: what is saved is what the phone sends at **Save**, checked as now.

A picture can have words on it that are meant for the AI. The request has no tool but `fill_in` and nothing of the conversation, so the worst they can do is put wrong words in three fields that the person sees before saving.

### The phone keeps what was typed
The hub remembers, for each field, whether the person changed it since the form opened, and fills in only the others. It is kept with the form's values, so a page that was closed and opened again keeps it too. A field the last photo filled in counts as not changed, so a second photo can replace it.

The form stays usable meanwhile: **Save** and **Not now** work, and an answer for a photo that was since replaced or taken out, or for a form that is closed, is dropped on the phone. The box stops the request when its form closes; what it cost still counts.

Under the picture, in the place where the phone says how the sending goes, and as a live region for a screen reader:

| When | Words |
|---|---|
| it is being read | `Reading the photo…` |
| all was found | `Filled in from the photo: Name, Roaster and Notes. Check them before you save.` |
| some was | `Filled in from the photo: Name. Not found: Roaster and Notes, so check those.` |
| nothing was | `The box couldn't read anything about it on that photo. Fill it in yourself.` |
| it failed | `The photo is there, but the box couldn't read it. Fill it in yourself, or pick it again.` |
| over the limit | `The photo is there, but the chat has used up its limit for today. Fill it in yourself.` |

A field that was found but not filled in, as the person had typed there, is in neither list.

### Cost and time
The model is the chat's, with effort `low` and at most 2,000 tokens out. With Claude Opus 5.6 ($4 and $20 per million tokens) the most that is set aside is about 7 cents (5,000 tokens for the picture, 1,000 for the words, 2,000 out); what it really costs is in the log and should be much less. It is tried once: picking the photo again tries again. Each place for a photo has one at a time, so both bags can be read together, and a newer photo in the same place stops the one before. It doesn't count as the chat being busy, so another phone can ask something meanwhile.

A photo over 3 MB isn't sent, which a photo the phone drew again never is.

### What is logged and kept
- The log: `Chat: read a photo for the page mochi-cafe: 2 of 3 found, about $0.01 ($0.35 today)`, or why not. Never what was read.
- The conversations kept for the owner (`chat-log.js`): what was read, and at **Save** which of those fields the person had changed. That shows how good the reading is without a trial. The picture is not kept.
- After the save, the conversation's AI is told the page's values, as now.

### The key screen
It says that pictures of the TV, of the box's photos and of its pages can be sent to the provider. It gets: photos picked for a page too.

## Tests

With a pretend AI, as the suggestions have: the request, the checks, the limit, a reply that comes too late, and words on a picture that give orders. The phone's side runs in the built app, in the browser tests that are there. The adapters' tests hold the exact request to each company.

**What no test can tell:** how well a real AI reads a real bag: one that is creased, shiny or turned. What is kept at **Save** shows that once it is in use.

## Risks

- A wrong name that looks right is saved without a look. The words under the picture ask to check, and the picture of the page that comes after **Save** shows it.
- The answer may take a while, and the box waits up to 2 minutes for it, as for any other. The fields stay usable, and what is typed then is kept.
