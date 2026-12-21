## Why

On tvbox2, "Christmas no village" lost its days. The page loads the box's filters once, when it is opened, and **Save filters** sends back all of them, so saving anything from a page opened earlier (on another phone, or in a forgotten tab) quietly undoes every change made since. Whether that is what happened there isn't confirmed, but nothing stops it.

## What Changes

- **A save from an out-of-date page is refused.** The box gives the page a version with the filters, and the page sends it back with a save. If the box's filters have changed since, nothing is saved, and the page says so and to reload it.
- **The page saves one thing at a time.** Save filters waits for the box's answer, which now has the saved list, so the page no longer reads the list again after a save (which could undo a change made meanwhile).
- **The box logs a refused save**, so it can be seen later.
- **BREAKING** for anything else that saves filters through `POST /api/filters`: it has to send the `version` from `GET /api/filters`. A page still open from before the update doesn't, so it is told to reload too.

## Capabilities

### Modified Capabilities

- `filters`: the website saves the filters only from an up-to-date list.
- `override-website`: the page sends the version it was given, and shows the refusal.

## Assumed product decisions

- **Refused, not merged.** Rejected: putting the two lists together, which would have to guess what was meant when both changed the same filter or the order.
- **A change in GitHub's filters counts too.** Otherwise a page opened before it would save the old version as this box's own, which then stops following GitHub.
- **Sending what is already saved is fine.** If the answer to a save is lost on the Wi-Fi, tapping Save again isn't refused, unless something else changed the filters since.
- **The refused edit stays on the page** until it is reloaded, so it can be read and typed again. Rejected: reloading by itself, which would lose it without a word.
- **If something else is changed after a lost answer**, instead of tapping Save again, the page may be told to reload although only it saved. Rejected: working out by itself whether the box took the first one, which review showed could undo someone else's change.
- **Filters put back exactly as they were count as unchanged**, as the version is made from what they are. So if this page adds Party and the answer is lost, another phone deletes Party, and this page then saves something else, Party comes back.
- **One rare loss is accepted:** an answer is lost, GitHub changes a filter this box has its own copy of, and the person taps Use GitHub's version while the second try is being answered. GitHub's older version is then saved as the box's own.

## Impact

- **Code:** `scheduler/website.js` (`GET` and `POST /api/filters`, the page's Filters section).
- **Tests:** `website.test.js`; the rehearsal's filter saves.
- **Docs:** README, the tvbox-schedule skill.
- **Boxes:** needs an update (setup, with sudo) on each box. Nothing saved on a box changes.
- **No design.md:** one part of the website, no new dependency, nothing stored.
