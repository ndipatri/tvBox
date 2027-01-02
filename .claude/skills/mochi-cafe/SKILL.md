---
name: mochi-cafe
description: 'Only for the Mochi Cafe sign itself, on ndipatri''s own tvBox: not for anyone setting up or changing their own sign (that is the espresso-station skill). Update the Mochi Cafe "Now Serving" sign: the regular or decaf bean (photo of the bag, name, roaster, tasting notes, grind setting), or the cafe''s name and picture, shown on the TV by the espresso machine; or back it up. Use when the user says they switched beans, opened a new bag, changed the grind, or wants to change what the cafe sign says, and when they send a photo of a coffee bag for the sign.'
---

# Mochi Cafe: Now Serving

**Only for the owner of `ndipatri/tvBox`, looking after the Mochi Cafe sign.** Anyone else's sign: the `espresso-station` skill.

The sign by the espresso machine is a vintage racing poster, named for Mochi, the dog on the bike. It has two slots, **Regular** and **Decaf**.

- **It is a page on tvbox** (`10.0.0.25`, http://tvbox.local/): `http://tvbox.local:8090/mochi-cafe/`. Its files there are the template, `pages/espresso-station/` in this repo, plus the cafe's own `beans.json`, `cafe.json` and `photos/`, which are **only on the box and in backups**: never commit them here.
- **On the TV:** the website playlist `Mochi Cafe`, which takes turns with the Christmas village videos in season. The TV follows the espresso machine's power (roboPower), so it is off, on purpose, while the machine is.
- **Turn it on and off** with its playlist's switch: `curl -sS -X POST -d '{"name":"Mochi Cafe","on":true}' http://$BOX/api/github-filters`, or the tool `switch_playlist`. It is all day, at the top of the list, so while it is on Christmas doesn't play. Something picked by hand still goes first. If it was picked until the schedule changes, it stays for as long as the sign's playlist is on, since nothing changes: **Back to the schedule** ends it.
- **Nothing the player runs is cafe-specific: keep it that way.** New behaviour for the sign goes in `pages/espresso-station/`, then onto the page (step 5).
- **The user's own way** is the sign's form in the box's chat; the QR code in the sign's corner opens the chat, where "Change the cafe sign" opens the form. With it they change everything here themselves, a video at the top too. A photo of a bag picked there fills in the name, roaster and notes. Suggest it for quick changes.
- It all works only from the home Wi-Fi.

```bash
BOX=tvbox.local; PAGE=mochi-cafe; AT=http://$BOX:8090/$PAGE
```

If `tvbox.local` doesn't answer, use `BOX=10.0.0.25`.

`beans.json`:

```json
{
  "regular": { "name": "", "roaster": "", "notes": "", "grind": "", "photo": "" },
  "decaf":   { "name": "", "roaster": "", "notes": "", "grind": "", "photo": "" }
}
```

`grind` is the grinder's setting, a number shown on a dial over the bag (steps of 0.5), or `""` when the bean isn't dialed in yet. A new bean usually starts at `""` unless the user says otherwise: the old bean's number was for the old bean. `photo` is a file name in `photos/`. An empty field is left off the sign; an empty name reads "Coming soon"; a missing photo shows a plain stand-in bag.

`cafe.json`: `top` and `bottom` (the board's two lines), `line` (the small line under NOW SERVING), `picture` (a `.jpg`, `.gif`, `.mp4` or `.webm` in `photos/`; a video plays round and round, without sound) and `position` (0 to 100: which part of the picture shows).

## 1. Know what changes

Get, for the slot being changed (`regular` or `decaf`; a bag marked decaf goes in `decaf`):

- **photo**: a file path. A photo attached in the chat has its path in the message (an `[Image: source: …]` line); use that. If there's no path, ask for one.
- **grind**: only if the user says it; never guess it.
- **name**, **roaster**, **notes**: read them off the bag photo when you can, then show the user what you read and let them correct it before you change anything. Keep notes short (three or four words, joined with ` · `).

Fields the user doesn't mention stay as they are. Not for a new coffee, though: ask for its notes, or clear them with `"notes":""`, since the old ones are the old coffee's.

## 2. Get the photo ready

A JPEG at most 1600 px on its long side, without the location a phone stores in it: anyone on the Wi-Fi can see the photo. Converting straight to JPEG with `sips` keeps the location without saying so; going through BMP, which can't hold it, drops it. On the Mac (HEIC, WebP and PNG too), with `$photo` the picture's path and `$SCRATCH` any scratch folder:

```bash
sips -Z 1600 -s format bmp "$photo" --out "$SCRATCH/photo.bmp" && sips -s format jpeg -s formatOptions 85 "$SCRATCH/photo.bmp" --out "$SCRATCH/bag.jpg"
```

Look at the result (Read the JPEG) to check it's the bag, the right way up.

## 3. Save it to the box

Put the photo on the page under a name that isn't there yet, then change what names it, then take the old one off. With `$SLOT` the slot (`regular` or `decaf`):

```bash
NEW=$SLOT-$(date +%Y-%m-%d-%H-%M-%S).jpg
curl -sS -X PUT -H 'If-None-Match: *' --data-binary "@$SCRATCH/bag.jpg" $AT/photos/$NEW
```

Then the words, the grind and the photo's name, with the box's agent tools: `read_page` with `beans.json` gives the coffees as they are, and `change_page_data` changes them, only if each is still what you say it was. Check the coffee's `name` in the same call. Without the tools, `POST /api/pages/change` does the same (see the [tvbox-use](../tvbox-use/SKILL.md) guide). It takes any name and number, so get them right.

Once nothing in `beans.json` or `cafe.json` names the old photo: `curl -sS -X DELETE $AT/photos/<old>`.

The cafe's name and picture are in `cafe.json`, changed the same way. For a video on the box, `put_video` puts a copy of it on the page, without its sound.

## 4. Check it

The TV shows it within about a minute, if Mochi Cafe is what tvbox is showing (`curl -s http://$BOX/api/status`) and the espresso machine is on. Look at the sign, whatever the TV is doing: open `$AT/` in a browser, tall (1080 × 1920), and confirm the slot shows the new photo, name, roaster and notes. "Couldn't read beans.json" (or `cafe.json`) means broken JSON: undo the change, or put that file back from a backup. Show the user the picture with what changed.

`curl -o "$SCRATCH/tv.jpg" http://$BOX/api/tv` is what the TV is being sent, sideways on this portrait TV.

## 5. Undo, backups, and a newer sign

The box keeps the page as it was before each of its last ten changes (changes less than five minutes apart count as one, so keep your own copy of `beans.json` from before, too). `curl -sS "http://$BOX/api/pages/versions?name=$PAGE"` lists them, newest first; putting the newest back undoes the last change, and can itself be undone:

```bash
curl -sS -X POST -d '{"name":"mochi-cafe","version":"<version>"}' http://$BOX/api/pages/restore
```

The box's SD card holds the only live copy. Make a backup after a big change, and before putting a newer sign on the page:

```bash
node scheduler/page-copy.js save $AT/ ~/tvbox-backups/$PAGE-$(date +%Y-%m-%d-%H%M)
```

A new dated folder each time, outside every repo. To put the newest `pages/espresso-station` on the page (it never touches the coffees, name or pictures), or a backup, giving its folder instead:

```bash
node scheduler/page-copy.js put pages/espresso-station $AT/
```

## If something's refused

- **"Couldn't reach":** the Mac isn't on the home Wi-Fi, or the box is off.
- **A value isn't what you said it was (409):** the user saved from their phone meanwhile. Look at what's there now, then ask.

Never put the user's town or family pictures anywhere in this repo.
