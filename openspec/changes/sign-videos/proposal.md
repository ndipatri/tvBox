# Proposal

## Why

Pages on the TV now run live and can play a video, but a cafe sign can only have a picture at its top. Putting a video there by hand took an agent, a computer with ffmpeg, a changed copy of the sign and a page time set to match.

The owner wants to choose a video from their phone, and to change everything on the sign in the box's chat instead of on a page made only for that. The chat can already show forms. What it lacks is a form the box fills in and saves itself.

## What Changes

- The chat gets a tool, `choose_video`: the box shows its videos as small pictures, and a button for one from the phone. The person picks one, and the AI is told which.
- The chat gets a tool, `edit_page`: the box shows a form with everything that can be changed on a page, filled in with what is there now. For a cafe sign that is the two coffees, the cafe's name, and its big picture or video, chosen the same way as above. The box saves it, and then shows how the page looks. What the form asks comes from the page's design, so nothing about a cafe is in the player, the website or the chat.
- **BREAKING** The sign's own phone page (`grind.html`) is removed, with its icons and its saving code. So is the command `scheduler/sign.js`, which saved by that page's rules. The sign's QR code opens the cafe's form in the chat.
- The big picture at the top of a cafe sign can be a video. It plays without sound, round and round.
- The box makes its own copy of a video for a page: small enough, without sound, and without where it was filmed.
- A website in a playlist can have `wholeVideo`: its turn lasts until the video on the page has played once, from its beginning. New pages get it. A page with no video keeps its turn of 10 seconds, or its own time.
- Other agents get `put_video`, which puts a video on a page.
- The pages server gives videos their type, and any part of one that is asked for.

## Capabilities

### New Capabilities
- `page-videos`: how a video gets on a page the box hosts, how it is served, and how a page stays on the TV until its video ends.
- `page-forms`: how a page's design says what can be changed on it, and how the box's chat shows that as a form and saves it.

### Modified Capabilities
- `box-chat`: a form can have a field for one photo or video, from the box or the phone, the AI can have a video chosen, and a page's form is saved by the box and not by the AI.
- `espresso-sign`: the top can be a video; the phone page and the command are gone; the code opens the chat.
- `hosted-pages`: a new page's playlist shows its whole video, and a page's design has fewer files.
- `live-pages`: a video goes on from where it was, unless its website has `wholeVideo`.
- `website-filters`: a website's `wholeVideo`.
- `agent-tools`: a tool that puts a video on a page, and `wholeVideo` on a website.

## Impact

- `scheduler/`: `website.js`, `pages.js`, `logic.js`, `player.js`, `page_slots.js`, `live_page.js`, `in_page.js`, `mcp.js`, `chat.js`, `form.js`, `small_picture.js`, and two new files, for making a video and for a page's form. `sign.js` goes.
- `phone/` (the chat's app): one new field, and opening a page's form from an address. `scheduler/chat-app/` is built again.
- `scheduler/setup.sh` installs `ffmpeg` by name, and copies the two new files.
- `pages/`: `designs.json` and the sign. A sign already on a box keeps its own copies until they are replaced.
- Changing a sign now needs the chat's PIN, so guests no longer can. Asking for it in words also needs the internet and uses the owner's AI account; the sign's code needs neither.
- README and the guides for agents.
- Builds on `live-pages`, which must be archived before this is.
