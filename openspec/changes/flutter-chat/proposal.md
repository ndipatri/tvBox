# The chat as a Flutter web app

## Why

The owner wants the phone side of tvBox written in Flutter, and kept on a phone as a web app that the box itself gives out. Google's A2UI library for Flutter can then draw the forms and lists, so tvBox writes only the parts nobody else has. This takes the place of the plan in PR 173, which would have put Google's web library under today's page.

## What Changes

- **The chat at `/chat` is a Flutter web app.** Setting up, the PIN, the conversation, questions, lists, forms and uploads all move to it. It does what today's page does, with the same words.
- **Google's A2UI library for Flutter draws forms and lists**, with tvBox's own parts on top of it.
- **The box gives out the whole app.** Nothing is fetched from outside the home, and setup installs nothing new on the box.
- **Opening it the first time is slower.** A phone gets a few megabytes once and keeps them. Until then the page says `Opening…`.
- **A time is picked on the app's own clock**, not the phone's.
- **A short choice shows all its answers** to tap, where a needed choice of up to 6 now opens a menu.
- **An open app takes a new version by itself** after setup has been run, and keeps what was typed but not asked yet.

What the AI is told, what it may ask for, the box's checks, what is sent and kept, the PIN and the daily limit stay as they are.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `box-chat`: the page is an app the box gives out whole; how it opens, what it does when it can't, and how times are picked.

## Impact

New: `phone/` (the app's source, in Dart) and `scheduler/chat-app/` (the app as built, which the box gives out). Changed: `chat-page.js` (now only a small page that opens the app), `chat.js` (says which version of the app it has), `website.js`, `setup.sh`, the rehearsal, NOTICE and the tvbox-schedule guide. The tests that use the page move to a real browser. Both boxes need setup. Changing the app needs Flutter on a Mac; running it doesn't.

## Not in this change

- **HTTPS.** The owner chose to stay on plain HTTP. So on Android the chat is a shortcut that opens in the browser, as it is today, and on iPhone it opens from the Home Screen without the browser's bars. It doesn't open with no box in reach.
- Apps for the App Store or Google Play.
- The page visitors use to add photos, and the signs. They stay as they are: a visitor shouldn't wait for an app.
- New kinds of parts for the AI, such as tabs. Each is a later change.

## Assumed product decisions

- **Today's page goes when the app does all it does.** Rejected: keeping both, as each change would have to be made twice. Going back is setup on the commit before.
- **The look stays close to today's**: the same dark colours, order and words. Rejected: a new design at the same time, which makes a fault harder to place.
- **Tried on the owner's phone first.** Typing is the known weak spot of Flutter in a phone's browser. A small version is tried there before the rest is built, and the work stops if it isn't good enough.
- **English letters, most European ones, common signs and emoji can be shown.** Other scripts, such as Chinese, show as empty boxes. Rejected: carrying letters for every script, which is tens of megabytes.
