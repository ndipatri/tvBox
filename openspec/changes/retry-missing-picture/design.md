## Context

`keepSitePictures` in `scheduler/player.js` starts Chromium on one site per tick: first a site with no picture at the TV's shape that hasn't been tried at it (`unshaped`), otherwise the site due longest, where due means `tried.at + refreshMinutes` (`tried.at` is when the try started). A site whose only try failed is no longer `unshaped` (it has been tried), so it waits for its full refresh with no picture. See proposal.md for why that matters.

## Goals / Non-Goals

**Goals:** a site with no picture yet is tried again a minute after a failed load ends.

**Non-Goals:** retrying sooner a site that has any picture, including its picture at the TV's old shape after a turn (that picture stays in the round, as now, and the site waits for its refresh); finding why Chromium sometimes saves no picture.

## Decisions

- **A site with no picture is due a minute after its last try ended.** `takePicture` records when Chromium finished (`st.tried.ended`), and `dueAt(site)` becomes `tried.ended + MISSING_RETRY_MS` (60 s) when `playlist.sitePictures[url]` is missing, and `tried.at + refreshMinutes` otherwise, as now. A refresh is at least a minute (`logic.js` allows 1–1440), so the retry is never slower than the refresh. Counting from the end, not the start, keeps a page that times out after 60 s from being started again at once: Chromium rests a minute between tries.
  Alternatives: back off (1, 2, 4… minutes), rejected as more to explain for little gain, since Chromium runs one site at a time and "due longest first" already keeps a failing site from starving the others; counting any picture "at the TV's shape" (retrying after a turn too), rejected because the old-shape picture is still showing.
- **`dueAt` stays inline in `keepSitePictures`**, where `playlist`, `states` and `at` are already in scope. The note case ("site refused") is a picture, so it waits for its refresh as now.

## Risks / Trade-offs

- [A site that never loads is tried every two minutes or so (up to a minute loading, a minute resting) instead of every refresh] → one Chromium at a time, in the background; the warning is still logged once. The Pi ran ABC News on a 1-minute refresh for hours.
- [With two or more sites that never load, the minute rests overlap, so Chromium runs nearly all the time, and healthy sites' refreshes can come later than their `refreshMinutes`] → the same load as several sites on a 1-minute refresh today; the order (due longest first) still gives every site its turn. A shared rest for Chromium or a backoff can come later if a box shows it.

## Testability

The new scenario is a player test using the existing `webBox(refreshMinutes)` helper with `pageFails`, moving `b.now` on. The fake webshot settles at once, so "ended" equals "started" there. The two existing failure scenarios keep their tests (refreshed every minute).

## Rehearsal

The change is in `player.js`, which the rehearsal runs. Its website checks (Weather's picture, the mix of sites) cover that pictures are still taken and shown; a page that fails once can't be made to happen on demand there, so the new behaviour is covered by the player test only.

## Text that changes

- `player.js` comments over the Websites section and `keepSitePictures` ("tried again on the refresh").
- The tvbox-schedule skill's "Websites in filters" (`due longest on tried.at + refreshMinutes`).
- README: nothing the person sees changes except a shorter black gap, so no change.

## Getting it onto the box

Anything under `scheduler/` changed: after the merge, on each box, `cd ~/tvBox && git pull && sudo bash scheduler/setup.sh`. Then check the website's status line, the first lines of `~/video-scheduler/scheduler.log` after the restart, and that a website filter still shows its page.

## Design review

`review-opsx-design` ran as a read-only subagent: no BLOCKING findings.
- WARNING, a turned TV would retry every minute with a picture on screen: settled by counting any picture (Non-Goals, Decisions); the spec now says "no picture yet (at any shape)".
- WARNING, the minute counted from the start of the try: settled by recording when the try ended (`tried.ended`) and counting from that; spec, proposal and risk reworded.
- WARNING, no review record and no list of text to change: this section and "Text that changes".
- Implementation review (`review-orchestrator`, round 1): no BLOCKING findings. Taken: tests for counting from the end of a try and for the turned TV (two new scenarios), test messages that named the refresh, `ended` declared where `tried` is made with a comment on its fallback, a plainer sentence in the comment and skill, and the risk of several failing sites. Not taken: a backoff (rejected above), working `dueAt` out once per site (a few sites at most), the pre-existing `siteState(playlist);` line (not this change's).
- Suggestions taken: no `min(refreshMinutes, 1)` and no "or on its refresh when sooner" (a refresh is never under a minute); `dueAt` kept inline. The schema's `~/HalloweenWindowDisplay` path is out of date; the box's checkout is `~/tvBox`.
