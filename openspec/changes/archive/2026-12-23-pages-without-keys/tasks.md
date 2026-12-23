# Tasks

## 1. Archive what this builds on

- [x] 1.1 Archive `box-hosted-pages`, then `espresso-station-on-the-box` (both merged, and running on tvbox since December 22, 2026). Verify `openspec/specs/` has `hosted-pages`, `espresso-sign` and `page-copies`, and `node scheduler/tests/specs.test.js` passes.
- [x] 1.2 Edit two Purposes in the main specs, which a change can't: `hosted-pages` ("anyone on the Wi‑Fi can view and change", and that earlier versions are kept) and `espresso-sign` (no "with which key"). Verify `openspec validate --specs` has nothing new to say about them.
- [x] 1.3 Verify `openspec validate pages-without-keys --strict` no longer says an archive would refuse it.

## 2. Tests first

- [x] 2.1 Write or change one test per scenario, named exactly as it is, in the file given. Give the `pages.test.js` helper a default `Host`, a `now`, a `rename` that can fail, and no key; take the keys out of `hosted_page.js`. Delete the tests of the scenarios removed.

  `hosted-pages`:
  - the website lists the box's pages (`website.test.js`, there already, checked and changed)
  - the website removes a page (`pages.test.js`, there already, checked and changed)
  - a removal that names no page is refused (`pages.test.js`, new)
  - making a page gives its addresses (`pages.test.js`, new)
  - a page name already in use is refused (`pages.test.js`, there already, checked and changed)
  - a bad page name is refused (`pages.test.js`, there already, checked and changed)
  - a file is saved to a page (`pages.test.js`, new)
  - a save that stops partway leaves the old file (`pages.test.js`, there already, checked and changed)
  - a file is removed from a page (`pages.test.js`, new)
  - a site made to look like the box can't change a page (`pages.test.js`, new)
  - another site can't change a page (`pages.test.js`, new)
  - a page and an agent change a page by the box's address (`pages.test.js`, new)
  - a page is kept before it changes (`pages.test.js`, new)
  - changes close together make one version (`pages.test.js`, new)
  - a change after five quiet minutes makes another version (`pages.test.js`, new)
  - only the ten newest versions are kept (`pages.test.js`, new)
  - a version made after the clock goes back is still the newest (`pages.test.js`, new)
  - a page's versions can't be opened as a page (`pages.test.js`, new)
  - a page that can't be kept is still changed (`pages.test.js`, new)
  - a page's versions are listed newest first (`pages.test.js`, new)
  - an earlier version is put back (`pages.test.js`, new)
  - putting a version back can be undone (`pages.test.js`, new)
  - changing a page put back leaves its version as it was (`pages.test.js`, new)
  - a version that isn't there is refused (`pages.test.js`, new)
  - a page that can't be kept isn't removed (`pages.test.js`, new)
  - a page is left as it was when a version can't take its place (`pages.test.js`, new)
  - an old version makes way for a new file (`pages.test.js`, new)
  - a removed page is the last to make way (`pages.test.js`, new)
  - asking whether uploads fit removes nothing (`website.test.js`, new)
  - no version is lost to a file that won't fit anyway (`pages.test.js`, new)
  - a page can't be framed by another site (`pages.test.js`, new)
  - a removed page is brought back (`pages.test.js`, new)
  - a removed page is gone after 30 days (`pages.test.js`, new)
  - a page made again under a removed name starts empty (`pages.test.js`, new)
  - an updated box forgets its pages' keys (`website.test.js`, new)
  - a path out of the page is refused (`pages.test.js`, there already, checked and changed)
  - a file over 20 MB is refused (`pages.test.js`, there already, checked and changed)
  - a save that would leave under 2 GB free is refused (`pages.test.js`, there already, checked and changed)
  - the box's page lists its pages (`website.test.js`, there already, checked and changed)
  - a page never changed has nothing to undo (`website.test.js`, new)
  - Undo changes offers a page's versions by when they were (`website.test.js`, new)
  - the box's page offers a removed page back (`website.test.js`, new)
  - the box's page says when there are no pages (`website.test.js`, there already, checked and changed)
  - a hosted page's request to the box is refused (`website.test.js`, there already, checked and changed)
  - a hosted page's upload is refused (`website.test.js`, there already, checked and changed)
  - the box's own page and curl still change the box (`website.test.js`, there already, checked and changed)

  `override-website`:
  - another site can't change the box (`website.test.js`, new)
  - a site made to look like the box can't change it (`website.test.js`, new)
  - the box is changed by any of its own addresses (`website.test.js`, new)

  `website-filters`:
  - saving to a page on the box takes its picture again (`website.test.js / player.test.js`, there already, checked and changed)
  - a changed page whose picture fails is tried again a minute later (`website.test.js / player.test.js`, there already, checked and changed)
  - saving to another page leaves a website's refresh alone (`website.test.js / player.test.js`, there already, checked and changed)

  `espresso-sign`:
  - a command changes a coffee (`espresso.test.js`, new)
  - a command that saves nothing says why (`espresso.test.js`, new)
  - the phone app says when it can't reach the box (`espresso.test.js`, there already, checked and changed)
  - the phone app says why the box refused a save (`espresso.test.js`, there already, checked and changed)
  - the phone app saves with nothing set up (`espresso.test.js`, new)
  - the phone app forgets the key it kept (`espresso.test.js`, new)
  - the phone app saves a new regular coffee (`espresso.test.js`, there already, checked and changed)
  - the phone app saves the cafe's name and picture (`espresso.test.js`, there already, checked and changed)
  - the sign's template has no cafe's own names or pictures (`espresso.test.js`, there already, checked and changed)
  - the phone app saves the first coffee on a new sign (`espresso.test.js`, there already, checked and changed)

  `page-copies`:
  - putting a folder on a page saves every file (`page-copy.test.js`, there already, checked and changed)
  - files starting with a dot are left out (`page-copy.test.js`, there already, checked and changed)
  - a file the box refuses stops the put and is named (`page-copy.test.js`, there already, checked and changed)

  `agent-guide`:
  - every guide an agent is sent to is there (`agents.test.js`, new)
  - the guide names only what the box answers (`agents.test.js`, new)
  - the guide to using a box is short (`agents.test.js`, new)
  - the guide says what to ask first and how to undo (`agents.test.js`, new)
- [x] 2.2 Run them. Verify each new one fails on an assertion, not a crash (use stand-ins that do nothing), and that `node openspec/check-scenarios.js pages-without-keys` reports none missing.

## 3. The box: who may change it

- [x] 3.1 Add `fromOwnAddress(headers)` to `scheduler/pages.js`; use it in `route()` for `PUT` and `DELETE`, and in `startWebsite`'s server for everything but `GET` and `HEAD`, after the hosted-page check. Send `X-Frame-Options: SAMEORIGIN` with pages. Verify the own-address and framing scenarios pass, with extra cases for IPv6, capitals, a last dot, a default port, no `Host`, and names that only look right (`tvbox.local.example.com`, `10.0.0.25.example.com`).
- [x] 3.2 Open the website, the visitor page and an upload in a real browser on the emulator, by `localhost` and by the Mac's `.local` name. Verify each still saves, and that a page served from another address on the Mac can't change the box.
- [x] 3.3 README's troubleshooting table and `tvbox-schedule`: a line for `Open the box by its own address to change it.`

## 4. Pages without keys, with versions

- [x] 4.1 Take the keys out of `pages.js`, `website.js` and `config.js`'s comment, with `/api/pages/new-key` and the command. `clearLeftovers()` deletes `.keys.json` and `.versions/.new-*`. Verify the making, saving, removing and forgets-keys scenarios.
- [x] 4.2 Versions: `keep()`, pruning, names that stay in order, `versions()`, `restore()`, removal as a version, `removed()`, `forget()` at start and daily, `makeRoom()` for pages and uploads. Verify their scenarios, and that a save under way while its page is put back or removed gets a plain refusal and leaves no part file after the next start.
- [x] 4.3 The routes, and the Pages section: Undo changes, Remove that asks, Bring back. Verify its scenarios, then at phone size in the emulator's browser with no errors in the console.
- [x] 4.4 README ("Pages the box hosts", the sign's steps, keeping the box off a customers' Wi‑Fi) and `tvbox-schedule` (pages, versions, where they are). Verify neither mentions a page's key.

## 5. The sign, copies and the agents' command

- [x] 5.1 `store.js`: no key, `forgetKey`, a 403 shown with the box's reason. `grind.html`: no One-time setup, referrer policy `same-origin`. Verify the `espresso-sign` scenarios, and in the emulator at phone size: open, save the grind, a photo and the name.
- [x] 5.2 `page-copy.js` without a key. Verify the `page-copies` scenarios.
- [x] 5.3 `scheduler/sign.js`. Verify its two scenarios, and by hand with a photo on the emulator.
- [x] 5.4 The `espresso-station` and `mochi-cafe` skills: no key steps, `sign.js` in place of the pasted script, undo. Run every command in them on the emulator as written.

## 6. The front door for agents

- [x] 6.1 Write `AGENTS.md` and `.claude/skills/tvbox-use/SKILL.md`, and point `tvbox-schedule` and the README at them. Verify the `agent-guide` scenarios.
- [x] 6.2 Give a fresh agent only the repo's address and the emulator's, and these five requests, one at a time: what's on the TV; play Christmas for an hour; the regular is now a new coffee at grind 12; undo that; remove the sign. Verify each result on the emulator, and that it asked before the last. Fix the guide where it stumbled, and run it again.

## 7. Verification

- [x] 7.1 Run every test file and `node --check` on every changed `.js` file. Verify all pass.
- [x] 7.2 Run `node openspec/check-scenarios.js pages-without-keys`. Verify every scenario has its test.
- [x] 7.3 Disable check: revert the changed code, not the tests, and rerun this change's tests. Verify each fails; then break the new rules one at a time and verify each is caught.
- [x] 7.4 Table of scenario and test file, for those that passed the disable check.

  Fail without this change:

  | Scenario | Test |
  |---|---|
  | the website removes a page | `pages.test.js` |
  | a removal that names no page is refused | `pages.test.js` |
  | making a page gives its addresses | `pages.test.js` |
  | a file is saved to a page | `pages.test.js` |
  | a file is removed from a page | `pages.test.js` |
  | a site made to look like the box can't change a page | `pages.test.js` |
  | another site can't change a page | `pages.test.js` |
  | a page and an agent change a page by the box's address | `pages.test.js` |
  | a page is kept before it changes | `pages.test.js` |
  | changes close together make one version | `pages.test.js` |
  | a change after five quiet minutes makes another version | `pages.test.js` |
  | only the ten newest versions are kept | `pages.test.js` |
  | a version made after the clock goes back is still the newest | `pages.test.js` |
  | a page's versions can't be opened as a page | `pages.test.js` |
  | a page that can't be kept is still changed | `pages.test.js` |
  | a page's versions are listed newest first | `pages.test.js` |
  | an earlier version is put back | `pages.test.js` |
  | putting a version back can be undone | `pages.test.js` |
  | changing a page put back leaves its version as it was | `pages.test.js` |
  | a version that isn't there is refused | `pages.test.js` |
  | a page that can't be kept isn't removed | `pages.test.js` |
  | a page is left as it was when a version can't take its place | `pages.test.js` |
  | an old version makes way for a new file | `pages.test.js` |
  | a removed page is the last to make way | `pages.test.js` |
  | asking whether uploads fit removes nothing | `website.test.js` |
  | no version is lost to a file that won't fit anyway | `pages.test.js` |
  | a page can't be framed by another site | `pages.test.js` |
  | a removed page is brought back | `pages.test.js` |
  | a removed page is gone after 30 days | `pages.test.js` |
  | a page made again under a removed name starts empty | `pages.test.js` |
  | an updated box forgets its pages' keys | `website.test.js` |
  | a file over 20 MB is refused | `pages.test.js` |
  | a save that would leave under 2 GB free is refused | `pages.test.js` |
  | the box's page lists its pages | `website.test.js` |
  | a page never changed has nothing to undo | `website.test.js` |
  | Undo changes offers a page's versions by when they were | `website.test.js` |
  | the box's page offers a removed page back | `website.test.js` |
  | the box's page says when there are no pages | `website.test.js` |
  | another site can't change the box | `website.test.js` |
  | a site made to look like the box can't change it | `website.test.js` |
  | a command changes a coffee | `espresso.test.js` |
  | a command that saves nothing says why | `espresso.test.js` |
  | the phone app says when it can't reach the box | `espresso.test.js` |
  | the phone app says why the box refused a save | `espresso.test.js` |
  | the phone app saves with nothing set up | `espresso.test.js` |
  | the phone app forgets the key it kept | `espresso.test.js` |
  | the phone app saves a new regular coffee | `espresso.test.js` |
  | the phone app saves the cafe's name and picture | `espresso.test.js` |
  | the phone app saves the first coffee on a new sign | `espresso.test.js` |
  | putting a folder on a page saves every file | `page-copy.test.js` |
  | files starting with a dot are left out | `page-copy.test.js` |
  | a file the box refuses stops the put and is named | `page-copy.test.js` |
  | every guide an agent is sent to is there | `agents.test.js` |
  | the guide names only what the box answers | `agents.test.js` |

  Pass without it too, since they check what stays as it was, or the guide itself: the website lists the box's pages; a page name already in use is refused; a bad page name is refused; a save that stops partway leaves the old file; a path out of the page is refused; a hosted page's request to the box is refused; a hosted page's upload is refused; the box's own page and curl still change the box; the box is changed by any of its own addresses; saving to a page on the box takes its picture again; a changed page whose picture fails is tried again a minute later; saving to another page leaves a website's refresh alone; the sign's template has no cafe's own names or pictures; the guide to using a box is short; the guide says what to ask first and how to undo.

- [x] 7.5 `inside.sh`: take out the keys, and add a page put back, another site's `Origin` refused by the real website, and `.keys.json` gone after setup. Run the rehearsal in the background. Verify 0 failed, and record the result here.
  - December 22, 2026: 177 passed, 0 failed.
- [x] 7.6 Implementation review with the review-orchestrator skill on the whole diff. Fix every BLOCKING finding, and repeat until none remain. Record each round here.
  - Done with two independent reviewers in place of the skill's four: one for the code (correctness, structure, speed, style), one for the tests.
  - Round 1, code: 0 blocking, 3 warnings, 5 suggestions. Fixed: asking whether an upload fits deleted versions; making room deleted versions that freed nothing; a page whose files couldn't be listed was taken for empty; a save that kept failing used up versions; two of `sign.js`'s messages and limits; the guide's promise of 30 days. Accepted: a wrong clock after a month off (in the design's risks), and a part file left in a version until the next start.
  - Round 1, tests: 103 deliberate breaks, 46 real gaps. After new tests, the breaks that still apply to the changed code are all caught but two that change nothing (an empty grind sent as `null`; a photo's name with spaces around it).
  - Fresh agent, twice (6.2): the first couldn't undo a change made minutes after another, had no command to remove a page, and left the old coffee's notes. After the guide's fixes the second did all it was asked and stopped to ask before removing the page.

## Workflow follow-up

- PR 131, merged on the owner's OK on 2026-12-22.
- Setup run on both boxes that day: the players started, the status and the log were right, and `~/video-scheduler/pages/.keys.json` was gone.
- On tvbox: a backup, then `pages/espresso-station/` put on `mochi-cafe`; the coffees, name and pictures were unchanged. A request from another site's address was refused (403). The owner changed the grind in the phone app, with no key.
- `~/tvbox-keys/` on the owner's Mac was deleted, after asking. The owner deleted the `espresso-station` repo; a full copy is kept outside every repo.
- Not yet done on a real box: Undo changes (checked in the emulator and by the tests only). The first version kept there holds the old phone app, so undo a change made more than five minutes after the last one.
