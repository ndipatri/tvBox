---
name: "tvbox-video"
description: "Make a new video for the tvBox portrait TV with the Higgsfield MCP: prompt, generate, finish with ffmpeg, add to a season's folder, update the README."
---

# tvBox video

Videos for ndipatri/tvBox play on a portrait TV (1080 × 1920). The first tvBox stands in an upstairs window, seen from the street at night, which is what the figure framing and black backgrounds below are for; ask where a new video will be seen if it isn't that window. A Raspberry Pi box ("the box") plugged into the TV plays videos through mpv, chosen by the box's playlists: each names folders in one word (`playlists/halloween/` is `halloween`, `playlists/halloween/grownup/` is `halloween-grownup`) and plays what is in them. It syncs videos from the repo a minute after boot and then hourly. For seasons, playlists or schedules, use the tvbox-schedule skill.

## 1. Agree the idea and the cost

- Pin down: subject, mood (kid-friendly vs grownup/scary), season, which folder (the season folder is in both GitHub Halloween playlists; `grownup/` only in Halloween grownup; check the box's playlists for anything else), length.
- Check the balance (`balance`) and quote the cost before generating: Seedance 2.5 at 1080p is **16 credits per second** (20 s = 320, 15 s = 240, 10 s extension = 160). Give it in credits and in USD from how the credits were bought (rates below). If credits are short, say so and wait for the person to buy more; `transactions` shows what was bought.

Credit rates paid so far (USD):

| Credits from | Price | Per credit |
|---|---|---|
| Plus plan | $49 a month for 1,200 | ~$0.041 |
| 1,000-credit top-up | $55.56 | ~$0.056 |
| 500-credit top-up | $29.41 | ~$0.059 |

Cost ledger (each generation, credits from which pack, USD). Add a row for every new generation, including discarded tries:

| Generation | Credits | Pack | USD |
|---|---|---|---|
| Woman walking, first try (too small, discarded) | 320 | Plus | $13.07 |
| Woman walking, second try | 320 | Plus | $13.07 |
| Woman, hand on the glass (12 s) | 192 | Plus | $7.84 |
| Neon monster | 320 | Plus | $13.07 |
| Fuzzy creatures | 320 | 1,000 top-up | $17.78 |
| Mochi the ghost-dog | 320 | 1,000 top-up | $17.78 |
| Jump scare | 320 | 1,000 top-up | $17.78 |
| Mochi the pilgrim | 320 | 500 top-up | $18.82 |
| Fall dusk (15 s) | 240 | 500 top-up | $14.12 |
| Fall dusk night extension (10 s) | 160 | 500 top-up | $9.41 |
| Mochi, Santa's helper (160 credits back as cashback) | 320 | Plus | $13.07 |
| Snowy village (160 credits back as cashback) | 320 | Plus | $13.07 |
| Snowy window, first try (sky in the top third, replaced) | 320 | Plus | $13.07 |
| Snowy window, second try (15 s) | 240 | Plus | $9.80 |
| Mochi's New Year (party hat) | 320 | Plus | $13.07 |
| New Year, Mochi with fireworks (made to choose from, not used) | 320 | Plus | $13.07 |
| New Year, Mochi with a ball drop (made to choose from, not used) | 320 | Plus | $13.07 |
| **Total** | | | **$230.95** |

## 2. Write the prompt

Figure videos (the person, creature or pet appears in the window) use this frame:

> Static locked-off camera, vertical frame, pure black background, no environment, no floor, no light sources. The camera is right at a window looking into a dark room. The video begins on an empty, fully black frame. … [subject appears far back in the darkness, comes forward and arrives right at the glass, extremely close to camera, filling the entire height of the frame / face filling most of the frame; does its action; retreats into the darkness and dissolves into the black] … The final seconds are an empty, fully black frame, identical to the opening. [mood], high contrast, [colours] on pure black, no text, no [humans / other animals], no camera movement.

- Starting and ending on black is what makes it loop without a jump. Say both explicitly.
- Say the figure is huge and at the glass; otherwise it comes out small in the middle of the room (the first woman try was discarded for this).
- Kid videos: "playful, funny, kid-friendly". Scary: describe the scare concretely, and add "no blood, no gore, no wounds".
- Scenery videos (e.g. the fall dusk): describe the landscape directly. Do NOT write "as if looking out of a window": the model draws a window frame.
- The README's "The prompts" section has every prompt in use; start from the closest one.

## 3. Generate (Higgsfield MCP)

- `generate_video`, model `seedance_2_5`, aspect ratio 9:16, resolution 1080p, `generate_audio: false`, duration 12–20 s.
- Always pass `declined_preset_id: "24bae836-2c4a-48e0-89b6-49fcc0b21612"` (the "IN THE DARK" preset the person declined).
- A real pet or person: upload the photo (`media_upload`, PUT, `media_confirm`) and use omni-reference mode with it as an image reference. Start the prompt with a precise description: "The dog is the small white fluffy dog from the reference image: curly bright white coat, … Keep his exact look and breed. Ignore the room, couch and poster in the reference." Mochi's photo is media `adbb07ac-e9ee-4faa-9d59-2eceea64b79a`.
- To continue a clip (e.g. dusk into night): video-extension mode, `extension_mode: forward`, with the finished job id as the video reference; prompt "Continue the same shot exactly: the same static locked-off camera, the same …, the same framing." The result is only the new part; join it to the original yourself.
- Wait with `jobs_wait` (timeout ≤ 15 s per call), repeating until done.

## 4. Check it

In `sandbox_exec` (Higgsfield's cloud sandbox has ffmpeg), download the raw result and pull a strip of frames (e.g. 10 timestamps, scaled to 108 px wide, labelled, `hstack`) returned via `image_paths`, and print mean brightness (`signalstats` YAVG) for the first and last second. Confirm: the subject fills the frame, it starts and ends on black, and nothing unwanted was drawn (frames, text). Show the person and iterate. Prefer an ffmpeg edit over a new generation when the fix is framing or timing.

## 5. Finish with ffmpeg (in the Higgsfield sandbox)

The local workspace cannot download from Higgsfield storage, so finishing happens in `sandbox_exec`. Always encode with:

```
-c:v libx264 -preset veryfast -crf 16 -profile:v high -r 24 -pix_fmt yuv420p -movflags +faststart -an
```

Output 1080 × 1920. Optional filters, by video type:

| Video | Filters |
|---|---|
| Full-height figure that should stand at window height (woman, monster) | 20% drop: `crop=iw:ih*0.8:0:0,pad=iw:ih/0.8:0:oh-ih:black`, plus a fade mask on the top edge if the figure fills the frame |
| Scary/eerie (woman, monster) | flicker and glitch flashes: `eq=eval=frame:brightness='-0.05*(0.5+0.5*sin(t*23)*sin(t*7.1+1))-0.45*lt(mod(t*1.3+3*sin(t*0.7),5),0.09)'` |
| Jump scare | no flicker (it would spoil the build-up), no drop |
| Kid / fills the frame (fuzzy creatures, Mochi) | no drop, no flicker |
| Cozy seasonal (Thanksgiving) | no flicker |
| Scenery with a drawn frame | crop 14%: `crop=iw*0.86:ih*0.86:(iw-iw*0.86)/2:(ih-ih*0.86)/2,scale=1080:1920:flags=lanczos` |
| Scenery that doesn't start/end on black | `fade=t=in:st=0:d=1` and a 1.5 s `fade=t=out` at the end |
| Two clips (original + extension) | same filters on both, then `xfade=transition=fade:duration=0.25:offset=<len1-0.25>` |

Keep the script in the sandbox so it can be rerun identically. `video/build_loop.sh` in the repo builds the woman's loop the same way (her two clips: lowered 20%, flicker, joined, trimmed of dead space from 4:20 to 1:33).

Settings each current video was finished with:

| Video | Drop 20% | Flicker | Other |
|---|---|---|---|
| The woman | yes | yes | two clips joined by `video/build_loop.sh` |
| Neon monster | yes | yes | top edge faded |
| Fuzzy creatures, Mochi ghost-dog, Mochi pilgrim | no | no | |
| Snowy village | no | no | fade in 1 s / out 1.5 s (scenery that doesn't start or end on black) |
| Mochi, Santa's helper | no | no | the raw clip opens on the lights and the window ledge and cuts to black: trimmed to 19.5 s, fade in 1.2 s, fade out 1.6 s from 17.1 s |
| Mochi's New Year | no | no | the raw clip up to frame 414 (fade in 0.6 s), then `video/new_year_ending.py` draws the fireworks and HAPPY NEW YEAR over its last confetti, fade out 1.1 s. Words are drawn, not generated: they come out sharp and spelled right, and cost nothing |
| Snowy window | no | no | crop 1030x1832 at 42,0 (drops the drawn window frame at the left and bottom), fade in 1 s / out 1.5 s |
| Jump scare | no | no | |
| Fall dusk | no | no | 14% crop (drawn frame), joined with its night extension, fade in 1 s / out 1.5 s |
| Steady fall sun | no | no | no generation: `video/build_steady_sun.py` takes fall_dusk.mp4's steady 1.0–7.0 s, holds the light and the sun, crossfades it into a 4.5 s loop, repeats it to 22.5 s, fade in 1 s / out 1.5 s |

## 6. Deliver

1. `media_upload` (filename e.g. `fall_dusk.mp4`), then in the SAME `sandbox_exec` command `curl -X PUT -H "Content-Type: video/mp4" -H "If-None-Match: *" --data-binary @file '<upload_url>'` (expect 200).
2. `media_confirm` (type video), then `show_result` with the media id so the person can watch and download.
3. Ask the person to download it from the card and attach it to the chat.
4. If they attach the raw generation instead, rerun the same ffmpeg locally with identical settings (the output matches byte for byte). A joined video needs both raw clips, so for those ask for the finished version.

## 7. Add it to the repo

- Branch from `origin/main`; copy to `playlists/<season>/` (named `<season>`) or a subfolder like `playlists/<season>/grownup/` (named `<season>-grownup`) with a snake_case name. Under 100 MB (GitHub limit). Files play in name order.
- Add the video to `playlists/videos.json` (`title`, `shows`, `length`): it is how someone finds it by asking the box. `title` and `length` are the ones in the README's table; a test fails without them.
- Update `README.md`. It is a plain, non-technical guide for the person: no costs, model names, settings, credits, ffmpeg, file paths of videos or anything else in this skill. Only:
  - "What's playing": the playlist's Plays column (by name, e.g. "the fall sunset");
  - "The videos": a row in the season's table: **Name:** one plain sentence of what you see | Kid and grownup hours / Grownup hours / All evening | m:ss;
  - "The prompts": the full prompt, word for word, under a plain heading like **Mochi the pilgrim (20 s)**, only for videos that are in `playlists/`; a video made of two clips gets one entry per clip;
  - the opening paragraph, if the new video is worth a mention.
- Commit, push, open a PR with `gh api repos/ndipatri/tvBox/pulls -f title=… -f head=<branch> -f base=main -F body=@file` (GraphQL is blocked, so no `gh pr create`). Merge only when asked: `gh api -X PUT repos/ndipatri/tvBox/pulls/<n>/merge -f merge_method=merge`.
- Tell the person the box picks it up within the hour (or now: `ssh tvbox.local`, then `sudo systemctl start tvbox-sync.service`), and how to see it: ask their assistant to play it by its title, or a playlist that names its folder (e.g. Halloween grownup), for some minutes. To play on a schedule, a video in a new folder needs a playlist that names that folder (in `playlists/filters.json` in the repo, which every box picks up with its next sync).
