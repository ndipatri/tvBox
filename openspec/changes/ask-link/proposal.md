# A link to the chat on the front page

## Why

The owner wants to reach the chat from the page the TV's QR code opens, as they already can from the cafe's page. Until now that page was kept from linking to the chat, so visitors wouldn't be sent there.

## What Changes

- The front page has a link, **Ask the box**, below **Back to the schedule**. It opens `/chat`.
- It shows only on a box whose chat is set up. Elsewhere it would invite any visitor to set the chat up with a key and a PIN of their own.

Visitors will see the link. The chat still needs the PIN, and still refuses for a while after 5 wrong ones.

## Capabilities

### Modified Capabilities

- `visitor-page`: links to the chat once it is set up.

## Impact

The page in `scheduler/website.js`, its tests, and the README. Both boxes need setup.
