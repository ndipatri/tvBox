---
name: espresso-station
description: Set up and look after a "Now Serving" espresso sign for someone who isn't technical - their own two-coffee sign, kept on their tvBox (a Raspberry Pi) and shown on a TV beside their espresso machine. Use when someone wants a sign like this for their own espresso or coffee station, is part-way through setting one up, has switched beans or grind settings, wants to change the sign's name, picture or hours, wants a backup of it, or says the sign or its TV isn't right.
---

# Espresso station

One Raspberry Pi does everything:

- **The box:** a tvBox, plugged into a TV. Its guide is this repo's [README](../../../README.md). Read it before helping with the box, and trust it over this file if they differ.
- **The sign:** a page the box keeps and shows, with two coffees (photo, name, roaster, tasting notes, grind setting). Its files are in this repo, `pages/espresso-station/`; the person's own coffees, name and pictures are only on their box.
- **The form:** in the box's own chat, `http://tvbox.local/chat`, which changes the sign from a phone on the same Wi-Fi. The box fills it in and saves it itself, with no AI. Setting the chat up needs a key from Anthropic (see **Ask the box from your phone** in the README). Without one, you change the sign for them.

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

`hideAddressCode` is because the sign has its own QR code, for the chat, in the same corner as the box's. It should end `Put 3 files on harbor-coffee.` If the second line says there's already a page of that name, stop and pick another, unless it's theirs. If it says `That key can't change the page`, or the box has no `/api/pages`, its software is older than this guide: update it (step 6).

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

## 5. The form: their coffees, name and picture

The chat has to be set up first, once: open `http://tvbox.local/chat` on their phone and follow the README's **Ask the box from your phone**. They type the key and the box's PIN there themselves: never ask for either. If they don't want a chat, skip this and fill the sign in for them (step 6).

They scan the QR code on the sign (bottom right) with a phone on the same Wi-Fi. It opens the chat. "Change the cafe sign", typed there, opens the sign's form.

1. For each coffee: **Name**, **Roaster**, **Notes**, **Grind** (empty for not dialed in yet) and **The bag**, a photo from the phone or one on the box. A photo from the phone is read by the chat's AI, which fills in the name, roaster and notes. What they typed stays, and what the photo doesn't tell is marked. They check it before they save. It costs about as much as a question, and a photo that can't be read is still used.
2. **The cafe:** the picture or video at the top, **Move the picture**, the two lines of the name, and the small line.
3. **Save.** The chat shows how the sign came out, and the TV has it within about a minute.

- **A new coffee** is all of it: pick the bag's photo first, check what it filled in, and change the grind too, as the old one was the old coffee's.
- **Name:** the board suits about five letters a line. Longer ones are made smaller to fit, so past about twelve letters they get hard to read.
- **Picture at the top:** a little wider than tall (about 6:5), with nothing important in the top left, where the board sits. With none, that space is plain green.
- **A video at the top** plays round and round without sound, 2 minutes at most. The box makes its own copy, which can take some minutes. A tall one shows about half of its height: the slider chooses which half.
- **Photos and videos:** the box makes each afresh, without where it was taken. Anyone on the Wi-Fi can see them.
- A new sign's picture and words are theirs to choose: the Mochi Cafe pictures in this repo's `docs/images/` aren't for reuse.

Anyone on their Wi-Fi can change the sign this way.

## 6. Looking after it

The files on the page: `beans.json` (the slots `regular` and `decaf`, each `name`, `roaster`, `notes`, `grind`, `photo`), `cafe.json` (`top`, `bottom`, `line`, `picture`, and `position`, which part of the picture shows: 0 the top or left, 100 the bottom or right), and `photos/`. Anything missing or `""` is left off; a coffee with no name reads "Coming soon". With `BOX` and `PAGE` set as in step 3:

| They say | Do |
|---|---|
| "I opened a new bag", "I changed the grind", "Change the name or picture" | The sign's form is quickest: they scan its code. To do it for them: **Changing it yourself**, below |
| "That was a mistake", "Put it back" | `list_pages`, then `restore_page`; or see **Undo** in the [tvbox-use](../tvbox-use/SKILL.md) guide. The box keeps the last ten changes |
| "Different hours" | The playlist's times (`save_playlist`) |
| "Turn the sign off for a while" | `switch_playlist` off, and on to bring it back. Something picked by hand still goes first, and one picked until the schedule changes stays on while an all-day playlist is on: `back_to_schedule` ends it |
| "Keep it on late tonight" | `play` the cafe's playlist for the minutes they need. It then goes back to the schedule by itself |
| "Show our photos too" | They add them at `http://tvbox.local/` under a name, which becomes a playlist. Put its photos in the cafe's playlist (`change_playlist_items`), then `back_to_schedule`: the sign takes turns with them |
| "Back it up" | `node scheduler/page-copy.js save http://$BOX:8090/$PAGE/ ~/tvbox-backups/$PAGE-$(date +%Y-%m-%d-%H%M)`. A new folder each time, outside any repo. Offer one after setting up, after a big change, and before an update |
| "Put a backup back" | The `put` line from step 3, with the backup's folder instead of `pages/espresso-station`. On a new card, make the page first |
| "Get the newest sign" | A backup, `git pull`, then the `put` line from step 3. It never touches their coffees, name or pictures: those files aren't in `pages/espresso-station/`. A sign from before 2027 had its own phone page: take off what `.files` still lists of it, everything whose name begins with `grind` and the `icons` folder (`curl -sS -X DELETE http://$BOX:8090/$PAGE/<file>`) |
| "Update the box" | `ssh <username>@tvbox.local`, then `cd ~/tvBox && git pull && sudo bash scheduler/setup.sh`. Only when there's a reason, and not while they need the sign. If the box isn't on US Eastern time, put `TVBOX_TIMEZONE=<theirs>` right after `sudo`, or setup changes its clock. The sign stays |

**Changing it yourself.** With the box's agent tools: `read_page` gives `beans.json` or `cafe.json` as it is, and `change_page_data` changes values in it, without undoing anyone else's change. Check the coffee's `name` in the same call. `list_pages` says what may go in each part: a grind is a number from 0 to 50, or `""` for not dialed in yet.

A **new coffee** changes all of it: the old tasting notes and bag photo stay on the sign unless you give new ones, so ask for them, or clear the notes with `""` and say the old bag's photo is still there. A new coffee's grind starts at `""` unless they give a number, since the old one was for the old coffee. Read the name, roaster and notes off the bag if they send a photo, and have them check it before you save.

For a photo, `put_picture` puts an upload of the box's on the page under a new name in `photos/`, and for a video `put_video` does, from any video on the box. Then `change_page_data` names it in the coffee's `photo`, or in `picture` in `cafe.json`, without `photos/` in front. One from your computer goes straight on the page, a photo under a name that isn't there yet:

```bash
curl -sS -X PUT -H 'If-None-Match: *' --data-binary @bag.jpg http://$BOX:8090/$PAGE/photos/regular-2.jpg
```

The one before stays on the page: once nothing names it, take it off (`curl -sS -X DELETE http://$BOX:8090/$PAGE/photos/regular-1.jpg`). Look at the result with `see_page`.

A sign put on by hand (step 3, **Without them**) has no `beans.json` or `cafe.json` until its form is first saved. Without a chat, give it its first ones, empty, and then change them as above:

```bash
curl -sS -X PUT -H 'If-None-Match: *' -d '{"regular":{"name":"","roaster":"","notes":"","grind":"","photo":""},"decaf":{"name":"","roaster":"","notes":"","grind":"","photo":""}}' http://$BOX:8090/$PAGE/beans.json
curl -sS -X PUT -H 'If-None-Match: *' -d '{"top":"","bottom":"","line":"","picture":"","position":""}' http://$BOX:8090/$PAGE/cafe.json
```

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
4. **The internet is down?** The sign and its form still work. Only the board's chalk lettering may look plainer.

In the form:

- **It says Set up the chat:** nobody has set the box's chat up yet (step 5).
- **The page has no form:** its `index.html` is from before there was one. Put the newest sign on the page (step 6).
- **"Can't reach the box":** the phone is on mobile data or another Wi-Fi, or the box's number address has changed: scan the sign's code again.
- **It says something changed meanwhile:** someone else changed the same coffee. Open the form again: it has theirs.
- **A video is refused:** it says why. Most often it is over 2 minutes long, or over 200 MB from a phone.

For anything else, use **If something's wrong** in the README.
