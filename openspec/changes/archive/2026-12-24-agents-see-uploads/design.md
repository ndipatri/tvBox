# Design

## Decisions

**mpv makes the picture.** The box already has it, it reads everything the box plays, and it turns a phone's photo upright. The website sends whole files to a browser, which shrinks them itself; an agent can't take in 5 MB of photo, let alone a video.

**A separate mpv, run for the one picture,** never the one on the TV. It runs at low priority, without the Pi's video hardware, one at a time, and is stopped after 10 seconds. At most 16 wait, for 30 seconds each, so nobody can pile up work.

**512 pixels on the longer side.** Enough to tell who or what is in it.

**A video gives the frame a tenth of the way in.** The first is often black or a blur.

**Nothing is kept.** Each is made when asked and deleted, so removing an upload leaves no copy behind on the box.

**Up to 8 at a time, none started after 45 seconds,** so the answer comes before the website closes a silent connection (2 minutes). One that can't be made says so and the others still come. A wrong name refuses the lot, as in `remove_uploads`.

**A playlist isn't opened.** mpv would open the files it names, so a text file named `x.jpg` could show another picture on the box. A file that starts with text is refused.

## Risks

- **The pictures go to the agent's AI service,** as the TV's picture does with `see_tv`. These may be family photos. The tool tells the agent to look only when what was asked needs it.
- **It uses the Pi's processor while the TV plays.** On the boxes' Pi 5s a picture took 0.2 to 0.6 seconds, with no more frames skipped on the TV than before.
