# The box turns down cookie notices

## Why

A filter for a page with a live view of Times Square showed the site's cookie notice across the page. The TV shows a picture of the page, so nobody can press its buttons, and each picture starts with no cookies, so the notice comes back every time.

## What Changes

- Before a page's picture is taken, the box presses the notice's **Deny** or **Reject**.
- It never presses a button that allows. A notice with no button that refuses stays on the picture.

A picture of a page with such a notice takes about a second longer.

## Capabilities

### Modified Capabilities

- `website-filters`: cookie notices are turned down.

## Impact

A small Chromium extension, `scheduler/decline_cookies/`, loaded by `webshot.js` and copied by setup; tests, the rehearsal, the README and the tvbox-schedule skill. Both boxes need setup.
