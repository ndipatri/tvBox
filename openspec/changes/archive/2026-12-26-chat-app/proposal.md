# The chat as an app

## Why

The owner wants the chat page to be an app on their phone. It already opens without the browser's bars from an iPhone's Home Screen, but it has no icon of its own, no manifest, and the same name on every box.

## What Changes

- The chat page has a web app manifest and icons: a play sign in a speech bubble.
- The app is named after its box, such as `Ask tvbox2`, so two boxes can be told apart.
- Opened away from home, it tries again when it is next opened. An app has no button to load the page again.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `box-chat`: the chat can be kept as an app.

## Impact

`chat-page.js`, `website.js`, `setup.sh`, three pictures in `scheduler/icons/`, their tests, the rehearsal and the README. No packages.

## Not in this change

A service worker, which would let the page open with no box in reach. Phones only allow one over HTTPS, and the box is plain HTTP on the home Wi‑Fi. The chat needs the box anyway. For the same reason, Chrome on Android may add a shortcut that opens in the browser, not an app of its own.
