---
name: espresso-station
description: Set up and look after a "Now Serving" espresso sign for someone who isn't technical - their own two-coffee sign, kept on their tvBox (a Raspberry Pi) and shown on a TV beside their espresso machine. Use when someone wants a sign like this for their own espresso or coffee station, is part-way through setting one up, has switched beans or grind settings, wants to change the sign's name, picture or hours, wants a backup of it, or says the sign or its TV isn't right.
---

# Espresso station

One Raspberry Pi does everything:

- **The box:** a tvBox, plugged into a TV. Its guide is this repo's [README](../../../README.md). Read it before helping with the box, and trust it over this file if they differ.
- **The sign:** a page the box keeps and shows, with two coffees (photo, name, roaster, tasting notes, grind setting). Its files are in this repo, `pages/espresso-station/`; the person's own coffees, name and pictures are only on their box.
- **The phone app:** a second page beside the sign, which changes it from a phone on the same Wi-Fi.

Nothing goes on the internet, and no account is needed. It also means the sign can only be changed at home, and that the box's SD card holds the only copy until you make a backup (step 6).

## How to help

The person may never have used a terminal.

- **One step at a time.** Say what to do and what they should see, then wait. No jargon without a plain word for it.
- **Do what you can yourself.** If you can run commands on a computer on the same Wi-Fi as the box, do the work and show the result. If you can only chat, give one command to paste at a time. Some parts are always theirs: plugging things in, typing passwords.
- **Never ask for, accept or type a password or Wi-Fi password.** They type those straight into the program that asks. If one is pasted into the chat, tell them to change it.
- **Check, don't assume.** After each part, look at the real page or the box's status before calling it done.
- **Ask before** anything gets bought or erased.

Start by finding out where they are: nothing yet, a box but no sign, or all working and something to change. `curl -s http://tvbox.local/api/pages` lists the pages on a box.

## 1. Plan (nothing yet)

Ask, a few at a time: the cafe's name; a picture for the top (their machine, a pet, anything of theirs); the two coffees; whether there's a TV or monitor to stand **upright** beside the machine (the poster is tall, so on a wide TV it's small, with dark sides); and which computer they have (a Mac makes the box's card most easily).

What to have:

- a TV or monitor with HDMI, and a stand or mount that holds it upright. The sign needs it to itself: while the sign is on, the box turns the TV back on and back to the sign within 2 minutes if someone turns it off or watches something else;
- a Raspberry Pi 5, its official 27 W power supply, a microSD card of 32 GB or more, a micro-HDMI to HDMI cable;
- a computer with an SD card slot or reader, with Git and Node.js 18 or later;
- Wi-Fi where the station is.

Check today's prices rather than quoting from memory. Keep screens and cables clear of water and steam.

## 2. The box

Follow **Set it up** in the README. In short:

1. **Make the card.** On a Mac, the README's commands ask for the Wi-Fi, a username and password for the box, and the time zone, then write the card. They run it themselves in Terminal, since it asks for passwords. It **erases the card it writes to**: unplug other drives first, and have them check the size and name it shows before they type it.
   On Windows or Linux, that program can't write cards. Use [Raspberry Pi Imager](https://www.raspberrypi.com/software/) to write **Raspberry Pi OS Lite (64-bit)**, filling in its settings: hostname `tvbox`, a username and password, the Wi-Fi, and SSH on. Start the Pi with the card, wait a few minutes, then `ssh <username>@tvbox.local` and, with their own time zone:
   ```bash
   sudo apt-get update && sudo apt-get install -y git
   git clone https://github.com/ndipatri/tvBox.git ~/tvBox
   cd ~/tvBox && sudo TVBOX_TIMEZONE=America/Chicago bash scheduler/setup.sh
   ```
   This runs the same setup the card does, but it's the less-travelled way: tell them so.
2. **Plug in:** card in the Pi, Pi to the TV, then power. The first start takes 10 to 20 minutes.
3. **Check it:** `http://tvbox.local/` opens on the same Wi-Fi. If it doesn't, look for the box in the router's list of devices, or scan the QR code on the TV (there is none while the TV is black): many Android phones can't open `.local` names. Use that address wherever `tvbox.local` is written here.
4. **Connect yourself to the box** if you can use MCP tools, as the [tvbox-use](../tvbox-use/SKILL.md) guide says, and use its tools for the rest of this guide. Its curl commands do the same.
5. **Turn the picture** to match the TV: ask which way it hangs and whether it's upside down, then set it (`set_tv_setting`).

Tell them the box has no password: anyone on their Wi-Fi can use and change it, and nobody outside can. The same goes for the sign, though a change to it can be undone. If customers or guests they don't trust use the same Wi-Fi, help them put the box on a separate one.

## 3. Their sign

**With the box's agent tools** there is no need for a copy of this repo: `make_page` with their page name and the design `espresso-station` makes the sign and its playlist at once. Then check it with `see_page`, and fill it in with `put_picture` and `change_page_data`: `list_pages` says what goes in each part. The box's own chat does the same, with a form on their phone. If the tools have no designs, the box's software is older: update it (step 6), or go on as below.

**Without them**, on a computer on the same Wi-Fi as the box, in a copy of this repo (`git clone https://github.com/ndipatri/tvBox.git && cd tvBox`). Agree a short page name, small letters, digits and dashes, like `harbor-coffee`. Change the first line (use the box's number address for `BOX` if its name doesn't answer). On Windows, use Git Bash:

```bash
BOX=tvbox.local; PAGE=harbor-coffee
curl -sS -X POST -d "{\"name\":\"$PAGE\",\"hideAddressCode\":true}" http://$BOX/api/pages
node scheduler/page-copy.js put pages/espresso-station http://$BOX:8090/$PAGE/
```

`hideAddressCode` is because the sign has its own QR code, for the phone app, in the same corner as the box's. It should end `Put 8 files on harbor-coffee.` If the second line says there's already a page of that name, stop and pick another, unless it's theirs. If it says `That key can't change the page`, or the box has no `/api/pages`, its software is older than this guide: update it (step 6).

**Check it.** Open `http://tvbox.local:8090/harbor-coffee/`: a sign with two plain paper bags, both "Coming soon", and a QR code. That's a new sign. Show them.

## 4. Put the sign on the TV

Agree the hours the sign should be on. Hours are better than always on: the same still picture all day and night can mark some screens, and outside them the box goes black and asks the TV to turn off (a computer monitor usually stays on, showing black).

The page came with a playlist named after it, like **Harbor Coffee**: all day, every day, at the top of the list, and turned off. (If the first line of step 3 answered with no `filter`, the box's software is older: update it, step 6, and make the playlist by hand.)

1. Give the playlist its hours, like `06:00-21:00` (`save_playlist`), and another name if they want one. For all day, skip this.
2. Turn it on (`switch_playlist`). It takes effect at once.
3. Tell them about the playlists from GitHub: tvBox's holiday window videos, some made to be scary, which would otherwise play in their seasons whenever the sign is off. With their yes, turn each off.
4. Go back to the schedule (`back_to_schedule`).

**Check it:** during the hours, `see_tv` shows the sign and names the cafe (the first picture can take half a minute). Outside the hours black is right: play the cafe's playlist for 15 minutes to see it. To use the TV for something else during the hours, they ask you to make it black (or unplug the box), and to go back to the schedule afterwards.

**Extras, if they want them:** the time and weather in the corner, and turning the box's QR code off everywhere (`set_tv_setting`). A TV that follows the coffee machine's power needs roboPower, a home-made device wired to mains power: don't suggest building one to a beginner.

## 5. The phone app: their coffees, name and picture

They scan the QR code on the sign (bottom right) with a phone on the same Wi-Fi. It opens the phone app.

1. To keep it like an app: on an iPhone, **Share → Add to Home Screen**; on Android, Chrome's menu, **Add to Home screen → Create shortcut** (it opens in Chrome; **Install** refuses, as the box has no encrypted address).
2. For each coffee: **New photo**, **Change words** (name, roaster, tasting notes), − or + for the grind, or **Not dialed in yet**.
3. **The cafe's name and picture**, closed at the bottom, changes the top of the sign.
4. **Save.** The TV shows it within about a minute.

- **Name:** the board suits about five letters a line. Longer ones are made smaller to fit, so past about twelve letters they get hard to read.
- **Picture at the top:** a little wider than tall (about 6:5), with nothing important in the top left, where the board sits. A still or a GIF under 8 MB. The TV shows a still of a GIF. With no picture, that space is plain green.
- **Photos:** the app shrinks each one and removes where it was taken. Anyone on the Wi-Fi can see them.
- A new sign's picture and words are theirs to choose: the Mochi Cafe pictures in this repo's `docs/images/` aren't for reuse.

Anyone on the Wi-Fi who opens the app can change the sign; nothing has to be set up on the phone.

## 6. Looking after it

The files on the page: `beans.json` (the slots `regular` and `decaf`, each `name`, `roaster`, `notes`, `grind`, `photo`), `cafe.json` (`top`, `bottom`, `line`, `picture`, and `position`, which part of the picture shows: 0 the top or left, 100 the bottom or right), and `photos/`. Anything missing or `""` is left off; a coffee with no name reads "Coming soon". With `BOX` and `PAGE` set as in step 3:

| They say | Do |
|---|---|
| "I opened a new bag", "I changed the grind", "Change the name or picture" | Their phone app is quickest. To do it for them: **Changing it by command**, below |
| "That was a mistake", "Put it back" | `list_pages`, then `restore_page`; or see **Undo** in the [tvbox-use](../tvbox-use/SKILL.md) guide. The box keeps the last ten changes |
| "Different hours" | The playlist's times (`save_playlist`) |
| "Turn the sign off for a while" | `switch_playlist` off, and on to bring it back. Something picked by hand still goes first, and one picked until the schedule changes stays on while an all-day playlist is on: `back_to_schedule` ends it |
| "Keep it on late tonight" | `play` the cafe's playlist for the minutes they need. It then goes back to the schedule by itself |
| "Show our photos too" | They add them at `http://tvbox.local/` under a name, which becomes a playlist. Put its photos in the cafe's playlist (`change_playlist_items`), then `back_to_schedule`: the sign takes turns with them |
| "Back it up" | `node scheduler/page-copy.js save http://$BOX:8090/$PAGE/ ~/tvbox-backups/$PAGE-$(date +%Y-%m-%d-%H%M)`. A new folder each time, outside any repo. Offer one after setting up, after a big change, and before an update |
| "Put a backup back" | The `put` line from step 3, with the backup's folder instead of `pages/espresso-station`. On a new card, make the page first |
| "Get the newest sign" | A backup, `git pull`, then the `put` line from step 3. It never touches their coffees, name or pictures: those files aren't in `pages/espresso-station/` |
| "Update the box" | `ssh <username>@tvbox.local`, then `cd ~/tvBox && git pull && sudo bash scheduler/setup.sh`. Only when there's a reason, and not while they need the sign. If the box isn't on US Eastern time, put `TVBOX_TIMEZONE=<theirs>` right after `sudo`, or setup changes its clock. The sign stays |

**Changing it by command.** From a copy of this repo, on a computer on the same Wi-Fi. It follows the phone app's rules: it leaves the other coffee alone, never writes over someone else's change, and removes the photo a new one replaces.

```bash
node scheduler/sign.js http://$BOX:8090/$PAGE/ regular '{"name":"Hologram","roaster":"Counter Culture","notes":"berry · chocolate","grind":12}' bag.jpg
node scheduler/sign.js http://$BOX:8090/$PAGE/ cafe '{"top":"HARBOR"}'
```

Give only what changes; the photo at the end is optional. A **new coffee** changes all of it: the old tasting notes and bag photo stay on the sign unless you give new ones, so ask for them, or clear the notes with `"notes":""` and say the old bag's photo is still there. Save a copy of `beans.json` first (`curl -sS http://$BOX:8090/$PAGE/beans.json -o beans-before.json`), to put back if they change their mind. `grind` is a number, or `""` for not dialed in yet: a new coffee starts at `""` unless they give a number, since the old one was for the old coffee. Read the name, roaster and notes off the bag if they send a photo, and have them check it before you save. It prints the sign's coffees as they are now.

With only the box's agent tools, `read_page` gives `beans.json` or `cafe.json` as it is, and `change_page_data` changes words and the grind in it, and won't undo anyone else's change either. Check the coffee's `name` in the same call. It doesn't know a sign's rules: use only the fields above, and a grind from 0 to 50. For a photo that is already an upload on the box, `put_picture` puts it on the page under a new name in `photos/`, and `change_page_data` then names it in the coffee's `photo`, without `photos/` in front. The photo before stays on the page. If `beans.json` isn't there (a sign put on by hand and never saved), one **Save** in the phone app makes it. Look at the result with `see_page`.

Shrink a photo to 1600 px or less first, and take out where it was taken, since anyone on the Wi-Fi can see it. On a Mac, going through BMP does that (a straight `sips` to JPEG keeps the place):

```bash
sips -Z 1600 -s format bmp photo.heic --out /tmp/bag.bmp && sips -s format jpeg -s formatOptions 85 /tmp/bag.bmp --out bag.jpg
```

## 7. When something's wrong

Work from the page to the TV, and stop at the first thing that's wrong:

1. **Open the sign on a phone** (`http://tvbox.local:8090/<page>/`, or the box's number address). Wrong there too? Then it's the sign.
   - "Couldn't read beans.json" (or `cafe.json`): it was changed by hand and a quote or comma went missing. Fix it, or put that file back from a backup.
   - A plain paper bag instead of the photo: `photo` doesn't match the file's name exactly (`curl -s http://$BOX:8090/$PAGE/.files` lists them).
   - `Not found`: the page was removed, or the name is wrong. `/api/pages` lists them.
2. **Right on the phone, wrong on the TV?** Wait a minute, then look with `see_tv` (or `GET /api/tv`), which shows what the box is sending, and read its log (`read_log`). If that's right, the trouble is the TV: its input, power or cable.
3. **Nothing opens?** Same Wi-Fi? Try the address from the QR code. Then unplug the box, plug it back in and wait two minutes.
4. **The internet is down?** The sign and the phone app still work. Only the board's chalk lettering may look plainer.

In the phone app:

- **"Open the box by its own address to change it":** they opened it by another name. Scan the sign's QR code instead.
- **"Couldn't reach the box":** the phone is on mobile data or another Wi-Fi, or the box's number address has changed: scan the sign's QR code again, then add it to the home screen afresh.
- **"The coffees changed since this page opened":** someone else changed them. It now shows theirs: make the change again.

For anything else, use **If something's wrong** in the README.
