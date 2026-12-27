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
- **The user's phone app** is `grind.html` on the page; the QR code in the sign's corner opens it. With it they change everything here themselves. Suggest it for quick changes.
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

`cafe.json`: `top` and `bottom` (the board's two lines), `line` (the small line under NOW SERVING), `picture` (a file in `photos/`; a GIF moves in a browser, the TV shows a still) and `position` (0 to 100: which part of the picture shows).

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

From this repo's folder, by the phone app's own rules: give the changed fields, and the photo if there is one. It reads what's on the box first, saves the photo before the coffees, and removes the photo it replaced. Changing only the words is fine: leave out the last argument.

```bash
node scheduler/sign.js $AT/ regular '{"name":"Ethiopia Yirgacheffe","roaster":"Counter Culture","notes":"blueberry · jasmine · honey","grind":""}' "$SCRATCH/bag.jpg"
```

It prints the coffees as they are now. For the cafe's name or picture: `node scheduler/sign.js $AT/ cafe '{"top":"MOCHI"}'`, with a picture's file last if it changes too.

Connected to the box's agent tools and changing only words or the grind? `read_page` with `beans.json` gives the coffees as they are, and `change_page_data` changes them, without this repo. It won't undo anyone else's change: check the coffee's `name` in the same call. It takes any name and number, so get them right. It answers with what changed. `see_page` then shows the sign, whatever the TV is doing. The box's chat (`/chat`) changes the sign too, with a form on the user's phone.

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
- **"The coffees changed since this page opened":** the user saved from their phone in the same moment. Look at what's there now, then ask.

Never put the user's town or family pictures anywhere in this repo.
