## Why

Someone who changes the cafe sign picks a photo of the coffee bag, and then types what is printed on that bag. The chat's AI can read pictures, so the box can fill that in.

## What Changes

- When a photo from the phone arrives in a page's form, the box has the chat's AI read it and fills in the fields that go with that photo. On the cafe sign **The bag** fills in **Name**, **Roaster** and **Notes** of the same coffee.
- The form says `The AI is reading the photo…` meanwhile, and then what was filled in and what the photo didn't show. Everything can still be changed, and nothing is on the sign until **Save**.
- What the person typed since the form opened is never replaced.
- A page's design says which fields a photo fills in, so other designs can have it too. Nothing in the box's code knows of coffee.
- Each photo is one more request to the AI, within the chat's daily limit.

## Capabilities

### New Capabilities

- `photo-reading`: what a photo picked in a page's form fills in, and when it doesn't.

### Modified Capabilities

None. `page-forms`, which it builds on, is still in the change `sign-videos`, and its rules stay as they are: saving a form sends nothing to the provider.

## Impact

`pages/designs.json`, `scheduler/page_form.js`, `scheduler/form.js`, a new `scheduler/photo_reading.js`, `scheduler/chat.js`, the Port and both adapters, the phone app's forms and text fields, `setup.sh`'s list of files, the README and the skills. Setup has to be run on a box to get it. It is archived after `sign-videos`.

## Assumed product decisions

- **Grind is not filled in.** It is the grinder's setting, which no bag has. *Turned down:* a guess from the kind of roast.
- **What was on the sign before is replaced, what the person typed is not.** A new bag is mostly a new coffee. *Turned down:* filling in only empty fields, which would do nothing on a sign that is in use.
- **A field the photo doesn't show stays as it is, and is marked `Not on the photo. Check this.`** With a new coffee it may be the old one's, so it can't be missed. *Turned down:* emptying it, which would lose what is right when the same coffee gets a better photo.
- **Only a photo from the phone is read.** *Turned down:* also one picked from those on the box, where each tap on a small picture would cost a request.
- **A photo that is taken out again leaves what it filled in.** *Turned down:* putting the old words back, as the person may have gone on from the new ones.
- **It happens by itself.** *Turned down:* a button for it, which is one more thing to find.
- **The model is the one the chat is set to.** *Turned down:* a cheaper one picked by the box.
