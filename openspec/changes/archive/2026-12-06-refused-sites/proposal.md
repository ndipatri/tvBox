## Why

Some sites refuse automated browsers like the box's. CNN, for one, answers a headless browser with a 13-byte page saying only "Unknown Error". Chromium takes a picture of that as if it were the site, so the TV shows a white screen with "Unknown Error", and the log says the page was shown. Nobody watching can tell the site refused the box, or what to do about it.

## What Changes

- **The box first checks whether a site lets it in.** Before each picture, it asks for the page as itself (identifying as headless Chrome, as Chromium does), reading only the start of the answer. The site counts as refusing the box when it answers with an error status (400 or above), or with a tiny page that isn't HTML (like CNN's "Unknown Error").
- **When a site refuses, the TV shows a note** instead of the site's error page. The note is drawn at the TV's size, on a dark background, and says which filter it is, which site, and what the site answered, and to pick another site under Filters. The log warns once: `WARNING: <host> won't let the box show it (<what it answered>); showing a note on the TV instead.`
- **Other failures are unchanged:** no network, a page too slow, or Chromium failing still keep the last picture.
- This PR also archives the finished `filters-without-days` change.

## Capabilities

### Modified Capabilities

- `website-filters`: a site that refuses the box gets a note on the TV, and a warning, instead of a picture of its error page.

## Impact

- **Code:** `scheduler/webshot.js` (`checkSite`, `takeNote`, and `takePagePicture`, which ties them together), `scheduler/player.js` (shows a note, warns once).
- **Tests:** `webshot.test.js` (against a small local web server), `player.test.js`, `inside.sh`.
- **Boxes:** an update (git pull and setup, with sudo) on each.
