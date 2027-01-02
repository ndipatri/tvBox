# tvBox

tvBox turns any TV into a display that runs on its own. A small Raspberry Pi box plugged into the TV shows videos, photos and web pages full-screen, on a schedule or whenever you pick them. One box can be a spooky window at Halloween, a "now serving" sign beside the coffee machine, or a picture frame that visitors add to by scanning a QR code on the screen. You run it by asking an AI assistant, in plain words. Visitors only need their phone's camera.

<table align="center">
  <tr>
    <td align="center"><img src="docs/images/from-the-street.jpg" width="250" alt="At night from the street: an upstairs window glows, with the dark silhouette of a woman standing in it"></td>
    <td align="center"><img src="docs/images/hero.jpg" width="250" alt="Close-up of the video: the woman's silhouette with her palm pressed against the glass"></td>
    <td align="center"><img src="docs/images/cafe-sign.jpg" width="250" alt="A portrait TV showing the Mochi Cafe sign: a man on a recumbent bike holding a small white dog, above the words Now Serving and two bags of coffee, regular and decaf, each with its grind setting"></td>
  </tr>
  <tr>
    <td align="center"><em>A Halloween window,<br>from the street</em></td>
    <td align="center"><em>What's playing<br>on its TV</em></td>
    <td align="center"><em>What's playing<br>at Mochi Cafe</em></td>
  </tr>
  <tr>
    <td align="center" colspan="3"><img src="docs/images/cafe-scene.jpg" width="780" alt="A small portrait TV on a stand beside a coffee grinder and an espresso machine, showing the Mochi Cafe sign with today's two coffees"></td>
  </tr>
  <tr>
    <td align="center" colspan="3"><em>Mochi Cafe: the sign beside the grinder and the espresso machine</em></td>
  </tr>
</table>

**A holiday window.** The first tvBox is a portrait TV behind a sheer curtain in an upstairs window. A shadowy woman wanders past and presses her hand against the glass; fuzzy googly-eyed creatures crowd the window; Mochi the dog turns into a glowing green-eyed ghost-dog. In November an autumn sunset fades into a moonlit night, and in December snow falls on a little village.

**A cafe sign.** Another tvBox runs the sign for Mochi Cafe, a home espresso bar: which two coffees are in the grinders today, what they taste like, and what to set the grinder to. The sign is a small web page the box keeps itself. Change it from a phone, in the box's chat, and the TV catches up within about a minute.

**Contents**

1. [Three ways to use it](#three-ways-to-use-it)
2. [What it does](#what-it-does)
3. [How it works](#how-it-works)
4. [What's playing](#whats-playing)
5. [The videos](#the-videos)
6. [Set it up](#set-it-up)
7. [Using it](#using-it)
8. [If something's wrong](#if-somethings-wrong)
9. [License](#license)

## Three ways to use it

The same box works in three quite different ways, and can switch between them whenever you like.

**As a holiday window display.** The TV faces out of a window, usually standing upright behind a sheer curtain, for people passing in the street. It runs by itself on the shared schedule: Halloween videos in October (gentler ones early in the evening, scarier ones later), Thanksgiving in November, Christmas in December, and a black screen the rest of the time. You set it up once and leave it; new videos and schedule changes arrive from this repo by themselves. This is how the first tvBox is used. See "Placing the TV in a window" for getting it to look right from outside.

**As a sign.** The TV stands in a cafe, a shop, a kitchen or an office, and shows a web page: a menu, today's specials, opening hours, a calendar, the news. You change the page and the TV follows, so there's nothing to update on the box. To set one up:

1. Make your sign a page that fits the TV's shape. It can be any page on the web, or one the box keeps itself (see [Pages the box hosts](#pages-the-box-hosts)). Mochi Cafe's is on its box, and you can have your own like it: ask an AI assistant such as Claude Code to help you set up an espresso station from `github.com/ndipatri/tvBox`. This repo has a guide the assistant follows, from making the box to your first coffee.
2. [Ask your assistant](#ask-an-ai-assistant) to put it on the TV: "Show example.com/menu on the TV every day from 7 to 5, and load it again every 10 minutes". For a page on the box, say its name; a change to it shows within about a minute, however often it's loaded.

A playlist with just the one page keeps it on screen all the time. Put photos and videos in it as well, and the sign takes turns with them: in December, Mochi Cafe's alternates with the snowy village. With [roboPower](#turn-the-tv-on-with-a-lamp-or-another-device-robopower), the TV can come on by itself when the coffee machine is switched on, and go off with it. If the internet goes down, the sign stays up with its last good picture.

The espresso sign is changed in [the box's chat](#ask-the-box-from-your-phone), from a phone on the same Wi‑Fi. Scan the QR code on the sign, which opens the chat, and ask "Change the cafe sign". Its form opens: swap a coffee's photo and words, change its grind setting, or change the cafe's name and the picture or video at the top. Pick a photo of a new bag from your phone, and the AI reads it and fills in the coffee's name, roaster and notes for you to check; the grind you set yourself. Tap **Save**, and the TV follows. The chat has to be set up once. Without the chat, an [assistant](#ask-an-ai-assistant) can change the sign.

<img src="docs/images/sign-form.jpg" width="320" alt="The sign's form in the chat on a phone: the cafe's picture or video, a snowy village cut as the sign will show it, with a button to pick one from this phone and the videos on the box to choose from">

**As a picture frame at home.** The TV sits in a room, portrait or landscape, and shows your own photos and videos. Anyone at home can add pictures whenever they like, straight from their phone, with no app and no password:

- scan the QR code in the corner of the TV, tap **Add photos**, type a name, pick some photos or videos, and tap **Put them on the TV**: they start playing straight away, under that name;
- or ask your assistant to add some from your computer, and to put them in a playlist, like Favorites, Family or Summer 2026.

Then say what the frame should show: "Play our favorites until I say otherwise", or "Show the kids' pictures every morning". If you don't want the QR code on screen, ask for it to be off. While the screen is black, the TV is fully dark, with no QR code; for a frame, ask to keep the code up when the screen is dark, so anyone can always scan it and add a picture.

One thing to know when using it as a sign or a frame: the shared holiday schedule still applies in its season. Anything you pick until you say otherwise stays on regardless, but if you go back to the schedule in October, the Halloween videos take over. A box can happily be a sign or a picture frame most of the year and a window display for the holidays.

## What it does

- **Plays on a schedule.** Videos come in seasons (Halloween, Thanksgiving, …), and **playlists** decide what plays on which days and at which times: gentle "kid" videos early in the evening, scarier ones later, a black screen the rest of the time. A playlist holds photos, videos and web pages, with its days and times. If you like, new ones join it by themselves. You can add your own.
- **Plays what you pick, now.** Play any playlist, photo or video right away, for as many minutes as you like, until the schedule changes, or until you say otherwise. Or show black.
- **Shows web pages.** Put a menu, a sign, the news or any other page on the TV, on its own or taking turns with photos and videos. The box loads it again as often as you say.
- **Shows your own photos and videos.** Add them from your phone's camera roll. Put them in playlists, like Favorites, and play those whenever you like or on a schedule.
- **Lets visitors add theirs.** A small QR code in the corner of the TV opens the box's chat on their phone. **Add photos** there opens a simple page: they type their name, pick photos or videos, and tap **Put them on the TV**. Their pictures play straight away, under their own name. Each thumbnail shows whether it's portrait or landscape, with a warning if none fit the way the TV faces.
- **Works portrait or landscape.** Turn the TV on its mount and tell your assistant (or fit a tiny tilt switch so the box notices by itself). The picture turns to match, and the box plays only what fits that shape.
- **Shows the time and weather, if you like.** Ask for them, and say your town (e.g. *Portland, OR*, or a ZIP code). The time and today's weather show in the bottom corner of the TV over whatever plays, and go away when the screen is dark. Your town stays on the box.
- **Keeps itself up to date.** New videos and shared playlists come from this repo; every box picks them up within the hour.
- **Is easy to set up, many times over.** One command on a Mac writes ready-to-go SD cards, one per box; each box sets itself up the first time it's plugged in.
- **Does what you ask.** An AI assistant on your Wi‑Fi has the box's own tools: it can look at the TV, play something, change the schedule, look after your photos and change a sign.
- **Takes requests from your phone, if you like.** With a key from Anthropic, the box has a chat page of its own: type "Play Christmas for an hour", or tap one of its suggestions, with no computer needed.
- **No passwords on the home Wi‑Fi.** The box is open to anyone on your Wi‑Fi, and only to them. That goes for the chat too, so its owner sets the most it may spend a day.

## How it works

![Side view of the first tvBox: viewer on the street, window, sheer curtain, portrait TV, Raspberry Pi box](docs/images/physical-setup.svg)

A Raspberry Pi box, plugged into the TV's HDMI, shows videos, photos and web pages full-screen. What's on screen is decided by **playlists**:

- **What's in one:** the photos and videos you pick, and any web pages. The same photo can be in several. A playlist can also take everything in one of this repo's folders of videos, such as `christmas`, or every photo and video people add from now on: those join by themselves. A visitor's pictures go in a playlist with their name.
- **When it plays:** on the days and at the times you give it. Where two overlap, the higher one wins. When no playlist is on, the screen is black.

The box has a web page, **http://tvbox.local/**, where anyone can add pictures from their phone. Everything else is done by asking: an assistant that's connected to the box, or the box itself on [its chat page](#ask-the-box-from-your-phone). The videos are kept in this repo, and the box picks up the latest by itself every hour.

## What's playing

What plays is chosen by **playlists**. These come from GitHub, so every box has them; a box can have its own too (see "Change what plays when" below):

| Playlist | Plays | When |
|---|---|---|
| Halloween kid | The fuzzy creatures and Mochi the ghost-dog | Every day in October, 5–7 am and 5–7:30 pm |
| Halloween grownup | Those two plus the monster, the jump scare and the woman | Every day in October, 7:30–11 pm |
| Thanksgiving | The fall sunset, Mochi the pilgrim and the steady fall sun | Fridays and Saturdays in November until Thanksgiving, then the day before and Thanksgiving Day itself, 5–11 pm |
| New Year | Mochi's New Year | December 31, 5 pm–1 am, and January 1, 5–11 pm |
| Christmas | Mochi, Santa's helper, the snowy window and the snowy village | Every day in December, 5–11 pm, except when New Year is on |

At any other time the screen stays black. You can also ask for a playlist of your own, such as Favorites, or a visitor's, by their name. Any one video can be played by itself too: "Play Mochi, Santa's helper for 10 minutes".

## The videos

**Halloween**

| Video | Plays | Length |
|---|---|---|
| **Fuzzy creatures:** a gang of shaggy, googly-eyed creatures runs around the room, then crowds the window, faces pressed to the glass | Kid and grownup hours | 0:20 |
| **Mochi the ghost-dog:** Mochi, a real fluffy white dog, trots up to the window and turns into a friendly ghost-dog with glowing green eyes and little horns, then floats away | Kid and grownup hours | 0:20 |
| **Neon monster:** a glowing neon monster comes right up to the glass and stares out | Grownup hours | 0:20 |
| **Jump scare:** a pale, gaunt figure stands motionless far back in the dark for a long moment, then suddenly charges and slams against the glass, its screaming face filling the window. No blood | Grownup hours | 0:20 |
| **The woman:** a shadowy woman walks past, presses her hand to the glass, and keeps coming back | Grownup hours | 1:33 |

**Thanksgiving**

| Video | Plays | Length |
|---|---|---|
| **Fall sunset:** the sun sinks into the hills behind red maples losing their leaves, wind blows leaves across the window, then the sky fades through purple to deep blue and a pale moon rises over the field | All evening | 0:25 |
| **Mochi the pilgrim:** Mochi trots up in a little pilgrim hat, gazes out at the street, then spots a floating roast drumstick and chases it out of frame | All evening | 0:20 |
| **Steady fall sun:** the same sunset, but calm: the sun stays just above the hills, the light never changes, and red and orange leaves keep drifting past the window the whole time | All evening | 0:23 |

**Christmas**

| Video | Plays | Length |
|---|---|---|
| **Mochi, Santa's helper:** Mochi trots up through the Christmas lights in a little Santa hat with a present in his mouth, sets it down on the window ledge, grins out at the street as snow drifts past, then bounds off into the dark | All evening | 0:20 |
| **Snowy window:** looking in from the street through a wet, misted window at a blurry, glowing room with a lamp and a lit Christmas tree, as big snowflakes fall, drips run down the glass and snow piles up deep against it | All evening | 0:15 |
| **Snowy village:** a little New England village on a snowy night, its cottages glowing with Christmas lights, a church steeple and a lit tree in the square, chimney smoke rising and big snowflakes falling under a full moon | All evening | 0:20 |

The snowy village is in its own folder, `christmas/village/`. To keep it off one box, ask for it to be taken out of Christmas there. Or ask for a playlist of your own, say "Christmas no village", with everything in `christmas` but not `christmas/village`, every day in December, 5–11 pm, above Christmas. It then plays Mochi and the snowy window, but not the village.

**New Year**

| Video | Plays | Length |
|---|---|---|
| **Mochi's New Year:** Mochi trots up in a sparkly gold party hat and a bow tie, blows a party blower and sets off a burst of gold confetti, then bounds off into the dark as fireworks go up and HAPPY NEW YEAR lights up in gold | All evening | 0:25 |

The videos play one after another and start over, each fading in from black and back out, so there's no visible jump between them.

### How they were made

The first season's videos were made in a conversation with [Claude](https://claude.ai), Anthropic's AI assistant, connected to [Higgsfield](https://higgsfield.ai), an AI video service. The ideas were described in plain words ("a woman who's just a dark silhouette, walking in and out of the window"); Claude wrote the detailed prompts, made the videos on Higgsfield, and edited them (making her bigger, lowering her to window height, adding a flicker to make it scarier) until they looked right. For the Mochi videos, a photo of the real dog was used so the video shows him rather than any white dog.

### The prompts

What was asked for, word for word. The woman's video is two clips joined together, and so is the fall dusk. The steady fall sun has no prompt of its own: it's made from the first few seconds of the fall dusk clip, with the sun and the light held still and those seconds looped.

**Fall dusk (15 s)**

> Static locked-off camera, vertical frame, a classic New England autumn landscape at dusk, seen as if looking out of a window. In the foreground and middle ground, tall old maple and oak trees in full fall color, deep red, burnt orange and gold, already half bare, with dark branches showing through. Beyond them a gently rolling field of long golden grass and a distant line of hills. The sun is low and failing, a large soft orange disc sinking toward the hills, casting long shadows and a warm red-orange glow across the horizon, the sky fading from amber near the horizon to deep violet and dusky blue above, a few streaky clouds lit pink and orange. A steady autumn wind blows: branches sway, leaves loosen and break away from the trees, and many red, orange and yellow leaves drift, flutter and tumble through the air across the frame, some passing close to the camera, the long grass ripples in waves. Slowly, over the clip, the light dims a little as the sun sinks lower. Peaceful, nostalgic, cinematic, rich warm colors, photorealistic, no people, no animals, no buildings, no text, no camera movement.

**Fall dusk, continuing into night (10 s)**, carrying on from the end of the dusk clip

> Continue the same shot exactly: the same static locked-off camera, the same autumn landscape with the red maples, the rolling golden field and the distant hills, the same framing. The sun keeps sinking and slips completely below the hills; the last sliver of orange disappears. The red-orange glow on the horizon fades to a thin band of deep amber, then to dusky purple and finally deep navy blue night. The trees and hills turn into dark silhouettes against the sky. Stars slowly appear and twinkle across the darkening sky, and a soft pale moon glows low in the sky, casting faint silver light on the field. The wind keeps blowing: branches sway, and leaves keep drifting and tumbling through the air, now catching faint moonlight. Ends on a calm, peaceful, dark autumn night. Smooth, gradual, photorealistic, no people, no animals, no buildings, no text, no camera movement.

**Snowy window (15 s)**; a thin strip of window frame was cropped off afterwards

> Static locked-off camera, vertical frame. Extreme close-up of a single sheet of fogged window glass that fills the entire frame from edge to edge, top to bottom, looking straight into a warm, softly lit living room at Christmas. The room fills the whole picture behind the glass: its warm amber walls and glowing ceiling reach all the way to the very top of the frame. There is no sky, no horizon, no house exterior, no roof, no window frame and no window bars anywhere. The glass is hazy with condensation, so the room is only a deep, creamy blur: large soft out-of-focus Christmas lights in warm gold, red, green and blue, strings of them draped high across the ceiling at the top of the frame and across the middle, and the tall blurry glow of a lit Christmas tree on the right reaching nearly to the top. The room is empty and still, with no people and no figures. The lights twinkle gently. Beads of water cover the glass, and drips of melted snow slowly run down it, leaving thin wet streaks. In front of the glass, close to the camera, very big, fluffy, soft white snowflakes fall steadily and thickly, drifting in the wind, clearly larger than the water drops. Fresh white snow piles up quickly against the bottom of the glass: at the start only a thin dusting along the very bottom edge of the frame, then growing fast and continuously into a deep, thick, soft, rounded snowdrift that covers the bottom quarter of the glass by the end. The snow reaches the bottom edge of the frame, with no wood, no sill and no ledge visible. Cozy, magical Christmas mood, warm golden light glowing through the whole frame, the snow softly lit by it, photorealistic, high contrast, no text, no camera movement.

**Snowy village (20 s)**

> Static locked-off camera, vertical frame, a cozy snowy New England village at night on Christmas Eve. Small old wooden cottages and a white church steeple on a gentle hillside, their roofs thick with fresh snow, every window glowing warm golden yellow, strings of colored Christmas lights along the eaves and porches, wreaths on the doors, a decorated Christmas tree glowing in the little village square, wisps of smoke curling up from the chimneys. Tall snow-covered pine trees around the village, a deep blue night sky with soft clouds and a pale glowing moon. Large soft snowflakes fall slowly and steadily the whole time, drifting gently across the frame, some close to the camera, softly lit by the warm light. A calm, peaceful, magical mood, nothing else moves except the snow, the chimney smoke and the gently twinkling lights. Warm golden and red light against cool blue snow and night, cinematic, photorealistic, no people, no animals, no cars, no text, no camera movement.

**Mochi's New Year (20 s)**, with a photo of Mochi; the fireworks and the words were drawn and added afterwards

> The dog is the small white fluffy dog from the reference image: curly bright white coat, round fluffy head, floppy ears, dark round eyes, black button nose, plumed curly tail. Keep his exact look and breed. Ignore the room, couch and poster in the reference. Static locked-off camera, vertical frame, pure black background, no environment, no floor, no window frame, no window ledge. The camera is right at a window looking into a dark room. The video begins on an empty, fully black frame. The little white dog appears far back in the darkness, warmly lit by a soft golden glow, wearing a small sparkly gold cone party hat and a little black bow tie, holding a small rolled-up gold party blower in his mouth, and happily trots toward the window, tail wagging, ears bouncing. He arrives right at the glass, extremely close to camera, his fluffy face filling most of the frame under the little gold party hat. He puffs his cheeks and blows the party blower: the striped gold paper tube unrolls straight out toward the camera, then curls back up. At that moment a big burst of shimmering gold and silver confetti explodes all around him and flutters down through the frame. The blower drops away and he gives a goofy happy grin with a few pieces of confetti stuck on his nose and fur, tilts his head, and wags excitedly. Then he spins around and bounds off back into the darkness, the last confetti drifting down and fading out, until he dissolves completely into the black. The final seconds are an empty, fully black frame, identical to the opening. Joyful New Year's Eve party mood, playful and funny, kid-friendly, sparkling gold and silver on pure black, high contrast, no text, no numbers, no humans, no other animals, no camera movement.

**Mochi, Santa's helper (20 s)**, with a photo of Mochi

> The dog is the small white fluffy dog from the reference image: curly bright white coat, round fluffy head, floppy ears, dark round eyes, black button nose, plumed curly tail. Keep his exact look and breed. Ignore the room, couch and poster in the reference. Static locked-off camera, vertical frame, pure black background, no environment, no floor. The camera is right at a window looking into a dark room. The video begins on an empty, fully black frame. The little white dog appears far back in the darkness, warmly lit by a soft glow of red and green Christmas lights, wearing a small red Santa hat with a white fluffy trim and a white pom-pom, carrying a small wrapped present with a shiny red bow in his mouth, and happily trots toward the window, tail wagging, ears bouncing, the pom-pom bouncing. He arrives right at the glass, extremely close to camera, his fluffy face filling most of the frame under the little Santa hat, the present held proudly in his mouth. He sets the present down just below the glass, looks out at the street with big happy eyes, tilts his head, wags excitedly and gives a goofy happy grin, nose squishing against the glass and fogging it with a breath. A few soft snowflakes drift past in front of him. Then he spins around and bounds off back into the darkness, the pom-pom bouncing, shrinking until he dissolves completely into the black. The final seconds are an empty, fully black frame, identical to the opening. Warm cozy Christmas mood, playful and funny, kid-friendly, warm red, green and golden light on pure black, high contrast, no text, no humans, no other animals, no camera movement.

**Mochi the pilgrim (20 s)**, with a photo of Mochi

> The dog is the small white fluffy dog from the reference image: curly bright white coat, round fluffy head, floppy ears, dark round eyes, black button nose, plumed curly tail. Keep his exact look and breed. Ignore the room, couch and poster in the reference. Static locked-off camera, vertical frame, pure black background, no environment, no floor. The camera is right at a window looking into a dark room. The video begins on an empty, fully black frame. The little white dog appears far back in the darkness, warmly lit by a soft golden autumn glow, wearing a small black pilgrim hat with a shiny gold buckle, and happily trots toward the window, tail wagging, ears bouncing. He arrives right at the glass, extremely close to camera, his fluffy face filling most of the frame under the little pilgrim hat, nose pressed to the glass, big hopeful eyes, tilting his head at the street, adorable and funny. Then a golden roasted turkey drumstick floats slowly through the air just in front of him. His eyes lock onto it, his ears perk up, and he spins around and bounds off after it, chasing it excitedly out of frame. The frame fades back into darkness. The final seconds are an empty, fully black frame, identical to the opening. Warm cozy Thanksgiving mood, playful and funny, kid-friendly, warm golden and amber light on pure black, high contrast, no text, no humans, no other animals, no camera movement.

**Jump scare (20 s)**

> Static locked-off camera, vertical frame, pure black background, no environment, no floor, no light sources. The camera is right at a window looking into a pitch-dark room. The video begins on an empty, fully black frame. Slowly, far at the very back of the darkness, a tall pale gaunt figure becomes barely visible, standing perfectly still, arms hanging limp, head slightly tilted, faint cold grey light on its pale skin, so faint you are not sure it is there. It stays completely motionless for a long, tense moment. Then, without warning, it suddenly sprints straight at the camera at terrifying, unnatural speed, jerky and twitching, and SLAMS against the glass, extremely close to camera: its face fills the entire frame, an emaciated ash-white face with cracked dry skin, completely black hollow eyes with no pupils, jaw stretched impossibly wide open in a silent scream, stringy dark hair, long bony spidery fingers splayed and slapping against the glass on both sides of the face. It stays pressed against the glass, twitching violently, head jerking, staring straight into the viewer. Then it snaps backward into the darkness in an instant and is gone, leaving pitch black. The final seconds are an empty, fully black frame, identical to the opening. Horror jump scare, terrifying, sudden, cold desaturated grey tones on pure black, high contrast, no blood, no gore, no wounds, no text, no other people, no camera movement.

**Mochi the ghost-dog (20 s)**, with a photo of Mochi

> The dog is the small white fluffy dog from the reference image: curly bright white coat, round fluffy head, floppy ears, dark round eyes, black button nose, plumed curly tail. Keep his exact look and breed. Ignore the room, couch and poster in the reference. Static locked-off camera, vertical frame, pure black background, no environment, no floor, no light sources. The camera is right at a window looking into a pitch-dark room. The video begins on an empty, fully black frame. The little white dog appears far back in the darkness, small, softly lit, and happily trots toward the window, tail wagging. As he gets closer he magically transforms into a friendly cartoon ghost-dog: his white fur becomes softly translucent and glows a gentle pale blue-white with wisps of ghostly mist trailing off his fur, his eyes light up bright glowing green, and two small rounded stubby horns sprout on top of his head. Cute and funny, not scary. He arrives right at the glass, extremely close to camera, his fluffy glowing ghost face filling most of the frame, green eyes glowing, tilting his head curiously, nose squishing against the glass and fogging it with a breath, giving a goofy happy grin. He holds there, peering out at the street. Then he floats backward into the darkness of the room, his glow fading and shrinking until he dissolves completely into the black. The final seconds are an empty, fully black frame, identical to the opening. Playful, funny, gently spooky Halloween for kids, high contrast on pure black, no text, no humans, no other animals, no camera movement.

**Fuzzy creatures (20 s)**

> Static locked-off camera, vertical frame, pure black background, no environment, no floor, no light sources. The camera is right at a window looking into a pitch-dark room. The video begins on an empty, fully black frame. A gang of six shaggy, fuzzy, handmade puppet-like creatures appears in the darkness of the room: long wild shaggy fur in vivid saturated colors, one lime green, one hot pink, one electric blue, one bright orange, one purple, one yellow; big round googly eyes with small black pupils, wide floppy felt mouths, some with little horns, antennae or droopy ears, gangly arms. They are lit only by soft colored rim light against pitch black. They scamper and run around the room behind the glass, tumbling, bouncing, chasing each other and bumping into one another, playful and chaotic. Then all at once they notice the window, freeze, and rush forward together, converging on the glass and crowding against it, extremely close to camera: their fuzzy faces fill the entire frame from edge to edge, squished together, fur pressed against the glass, big googly eyes peering out at the street, blinking, mouths agape, jostling for space, mischievous and curious. They hold there, staring out. Then they slowly back away together, retreating into the darkness of the room, shrinking and fading until they dissolve completely into the black. The final seconds are an empty, fully black frame, identical to the opening. Handcrafted fuzzy puppet aesthetic, playful but eerie Halloween mood, high contrast, saturated colors on pure black, no text, no humans, no camera movement.

**The woman, walking (20 s)**

> Static locked-off camera, vertical frame, pure black background, no environment, no floor, no light sources. The camera is right at a window looking into a dark room, and the woman stands directly against the glass, extremely close to camera. Her figure is huge and fills the entire height of the frame: the top of her head touches the top edge of the frame and her body extends down past the bottom edge. She is a solid jet-black silhouette, a featureless dark shape with only a faint soft grey rim of backlight tracing her outline: long hair, shoulders, a long dress. No face, no eyes, no details, no color. The video begins on an empty, fully black frame. She slowly steps in from the left edge, close to the glass and still filling the full frame height, drifts across, stops in the center facing the viewer as if pressed to the window staring out, sways slightly and tilts her head, then slides out of frame on the right. She re-enters from the right, again full height and close to the glass, then turns and slowly walks back into the darkness of the room, shrinking and fading until she dissolves into the black. The final seconds are an empty, fully black frame, identical to the opening. Slow, eerie, ghostly, unhurried, smooth movement. Minimal, haunting, high contrast, no text, no other people, no camera movement.

**The woman, hand on the glass (12 s)**

> Static locked-off camera, vertical frame, pure black background, no environment, no floor, no light sources. The camera is right at a window looking into a dark room. The video begins on an empty, fully black frame. A woman slowly emerges out of the darkness and stops directly against the glass, extremely close to camera, her figure huge and filling the entire height of the frame: the top of her head touches the top edge of the frame and her body extends past the bottom edge. She is a solid jet-black silhouette, a featureless dark shape with only a faint soft grey rim of backlight tracing her outline: long tangled hair, shoulders, a long dress. No face, no eyes, no details, no color. She stands perfectly, unnaturally still. Then her head slowly tilts downward, as if she has noticed someone on the street below. She slowly raises one hand and presses her palm flat against the glass, fingers spread, the hand silhouette large in the frame. She holds there, motionless. Suddenly her head snaps sharply to one side with a jerky, unnatural movement. Then she slowly sinks backward into the darkness and dissolves completely into the black. The final second is an empty, fully black frame. Eerie, unsettling, horror, high contrast, no text, no other people, no camera movement.

**Neon monster (20 s)**

> Static locked-off camera, vertical frame, pure black background, no environment, no floor, no light sources. The camera is right at a window looking into a pitch-dark room. The video begins on an empty, fully black frame. A tall, gaunt, terrifying monster slowly steps in from the left edge, directly against the glass, extremely close to camera. It is huge and fills the entire height of the frame: the top of its head touches the top edge of the frame and its body extends down past the bottom edge. The monster is vividly colorful against the blackness: slick iridescent skin shifting from toxic green to deep violet and magenta, glowing bioluminescent orange stripes and spots pulsing along its ribs and long arms, a crest of jagged cyan spines down its back, a wide mouth of crooked needle teeth, and two large glowing yellow eyes. Long spindly fingers with hooked claws. It is lit only by its own glow and a faint colored rim light, everything around it pitch black. It moves slowly and unnaturally, with jerky, twitching steps. It drifts across, stops in the center facing the viewer as if staring out the window, cocks its head, slowly breathes, then slides out of frame on the right. It re-enters from the right, close to the glass and still filling the full frame height, then turns and slowly retreats backward into the darkness of the room, shrinking as its glow dims until it dissolves completely into the black. The final seconds are an empty, fully black frame, identical to the opening. Eerie, menacing, horror, high contrast, saturated neon colors on pure black, no text, no other creatures or people, no camera movement.

## Set it up

### What you need

- A TV or monitor. The box starts set up for one standing upright (portrait, like the first tvBox's 1080 × 1920); it can be turned to landscape any time (see "Turn the TV" below).
- A Raspberry Pi 5 with its power supply, a microSD card (32 GB or more) and a micro-HDMI to HDMI cable. The first tvBox uses [this Raspberry Pi 5 from Amazon](https://www.amazon.com/dp/B0CRSPKPNG); before you order, check the listing for which of the other parts come with it, and buy the rest separately. Use the official 27 W USB‑C power supply or one as strong: a weaker one makes the Pi slow down or restart.
- A computer on the same Wi‑Fi with an AI assistant such as [Claude Code](https://claude.com/claude-code): it's how you change what plays (see "Ask an AI assistant" below).
- For a window like the first tvBox: a sheer white or grey curtain.
- Optional, so the box notices by itself when the TV is turned: a tilt switch ([these, from Amazon](https://www.amazon.com/dp/B00R2MQD1Y)) and two jumper wires. See "Let the box notice by itself: a tilt switch" below.
- Optional, to have the TV turn on and off with something else in the room, like a lamp or a fan: roboPower, the home-made box with an outlet that measures what's plugged into it, and its USB cable. See "Turn the TV on with a lamp or another device: roboPower" below.

### The boxes

Each box is a Raspberry Pi with an SD card made on your Mac. One run makes as many cards as you like.

1. On your Mac, in Terminal (this needs Node.js and xz; if they're missing, `brew install node xz` first):

   ```sh
   git clone https://github.com/ndipatri/tvBox.git ~/tvBox
   cd ~/tvBox && node cards/make-cards.js
   ```

   It asks once for your Wi‑Fi (its name, password and country), a username and password for the boxes, and your time zone. If your Mac has an SSH key, it offers to let it log in to the boxes without a password: say yes, so the `ssh` commands below just work. It also asks which repo the boxes play from; the one it suggests is right. Then, for each card:
   - it asks the box's name (`tvbox`, then `tvbox2`, …);
   - it finds the SD card and asks you to type its name (like `disk4`) so nothing else gets erased;
   - it writes the card, which takes a few minutes. It asks for your Mac password to do this, and if macOS offers to initialise the card, choose **Ignore**.
2. Put the card in the Pi, plug the Pi into the TV, and power it on.
3. Wait 10–20 minutes. The first time, the box connects to your Wi‑Fi, downloads what it needs, and sets itself up. Then open **http://tvbox.local/** (or `tvbox2.local`, …) on your phone: it's the page for adding pictures.
4. Connect an assistant to the box, so you can change things on it: see [Ask an AI assistant](#ask-an-ai-assistant).

From then on, each box starts by itself whenever it's plugged in. The screen stays black for a moment after it starts, until the box has the right time from the internet.

Whenever something starts playing, the box also asks the TV, through the HDMI cable, to turn on and switch to the box, so a TV left asleep or on another input comes back by itself. For the first few minutes it checks that the TV really came on, and asks again if not. After that it checks every 2 minutes for as long as the show plays: it tells the TV again to show the box, and turns it back on if it went off. So while something is playing, the TV belongs to the box: turned off or switched to another input, it comes back within 2 minutes. When the window goes black, the box turns the TV off, whatever it is showing. If yours doesn't, turn on HDMI control in the TV's settings (it may be called HDMI-CEC, Anynet+, SimpLink or Bravia Sync). (With roboPower switched on, the TV turns on and off with a device instead; see below.)

If the picture comes out upside down, tell your assistant: "The picture on the TV is upside down". It turns over within a second, and the box remembers it.

### Placing the TV in a window

Anywhere a TV can stand or hang works. For a window seen from outside, as with the first tvBox:


- **Hang the sheer curtain between the glass and the TV.** It hides the screen's edges and turns what's playing into a blurry shape behind fabric. This helps more than anything else.
- **Turn every light in the room off** so nothing gives away that it's a screen.
- **Turn the TV's brightness down** until it's only just visible from the street. A dim figure reads as real; a bright one reads as a TV.
- **Turn off the TV's auto power-off.** Many TVs switch off after about 4 hours without a remote button press. Look for "Auto Power Off", "Eco" or "4-hour off" in the TV's settings.
- Check it from the street after dark and adjust.

## Using it

You ask an AI assistant for what you want, and it uses the box's own tools. Visitors, and anyone adding pictures from a phone, use the box's web page.

### Ask an AI assistant

It has to run on a computer on the same Wi‑Fi as the box, as Claude Code does. Assistants on a phone, and those that run on a company's own computers, can't reach a box in your home (for a phone, see [Ask the box from your phone](#ask-the-box-from-your-phone)). Connect Claude Code to the box once:

1. If the computer doesn't have [Claude Code](https://claude.com/claude-code) yet, install it and sign in. It needs a Claude account.
2. Find the box's address: open http://tvbox.local/ on the computer. If the page opens, the address is `http://tvbox.local`. If it doesn't, scan the QR code in the corner of the TV: the address is what the phone opens, such as `http://10.0.0.25`. (No code on a black TV? Your router's list of devices has the number, next to `tvbox`.)
3. In a terminal on the computer, run this with your box's address, then `/mcp`:

   ```bash
   claude mcp add --scope user --transport http tvbox http://tvbox.local/mcp
   ```

4. Start Claude Code and ask "What's on the TV?".

Then just say what you want, for example:

- "What's on the TV, and why?" It can see the screen, and read what the box has been doing.
- "Which Christmas videos do you have?" "Play just the snowy village for 10 minutes."
- "Play Halloween grownup for 30 minutes." "Make the TV black until 9." "Go back to the schedule."
- "Show me the photos on the box, and put the beach ones in a playlist called Summer."
- "Put the photos in my Downloads folder on the TV."
- "Play Summer every morning from 7 to 9." "Turn the Christmas schedule off on this box."
- "Set the decaf grind to 7" on a sign, and "Undo that".
- "I turned the TV to landscape." "Show the time and the weather for Portland, OR."
- "Check for new videos now." "When did you last check GitHub, and does the box need an update?"
- "How do I add a tilt switch?" It can read this guide.

It asks you before it deletes anything. Something you pick stays on for as long as you say, even overnight if you say until you change it. Several things picked together play as one mix, everything once, round and round.

If you have two boxes, connect the other with another name in place of `tvbox`. If the box's address changes, run `claude mcp remove --scope user tvbox` and add it again. No keys or passwords are needed, so anyone on your Wi‑Fi can connect one: in a cafe or shop, keep the box off the customers' Wi‑Fi.

An assistant that can run commands but can't be connected can still do it. Point it at this repo: "Read `github.com/ndipatri/tvBox`, then put our beach photos on the TV until 9". The repo tells it how to talk to a box, what to ask you first, and how to undo a change.

### Ask the box from your phone

The box can take requests in your own words by itself, at **http://tvbox.local/chat**, with no computer switched on. It passes what you type to an AI, Claude from Anthropic, and does what the AI asks for with the same tools an assistant has. You need an account on Anthropic's Claude Console, with some credit on it. This is separate from a Claude subscription.

To set it up, on your phone at home:

1. Type the box's address, then `/chat`: `http://tvbox.local/chat`, or its number, such as `http://10.0.0.25/chat`.
2. Follow the link to Anthropic's page for keys. Make a key for the box alone, with a monthly limit of its own, and copy it.
3. Read the box's PIN. Setup made it, and only you can see it, on a computer:

   ```bash
   ssh tvbox.local cat video-scheduler/chat-pin
   ```

4. Back on the box's page, paste the key, type the PIN, and tap **Set up the chat**.

It starts with Claude Opus 5.6 and at most $2 a day. To change that, ask it: see [Changing its settings](#changing-its-settings).

The chat is an app that the box itself gives your phone, about 4 MB, so its first opening takes a few seconds longer. After that the phone keeps it. A box that was updated gives a new one the next time you open it. It needs a browser of the last few years.

Every QR code the box shows on the TV opens the chat. The page for [adding photos](#put-photos-and-videos-on-the-tv) has a link to it at the bottom, **Ask the box**, and the chat has the link **Add photos**.

**Anyone on your Wi‑Fi can use the chat**, with no password, up to your daily limit. Only someone with the PIN can change its settings. Nobody can see the key. Give the key a limit of its own on Anthropic's page too.

To keep it as an app, with its own icon and named after the box (such as **Ask tvbox**):

- **iPhone:** in Safari, tap **Share**, then **Add to Home Screen**. Opened from there, it has a conversation of its own.
- **Android:** in Chrome's menu, tap **Add to Home screen**, then **Create shortcut**. **Install** says the app can't be installed, as the box has no encrypted address. The shortcut opens the chat in Chrome.

The app works only on your home Wi‑Fi.

**It suggests what to ask.** Before you type, there are up to five buttons with things people often ask of this box, such as "Change the decaf grind size". Tap one, and it is asked:

<img src="docs/images/chat-suggestions.jpg" width="320" alt="The chat on a phone before anything is asked: five suggestions above the box to type in, such as Change the decaf grind size, and the link Add photos">

Once you have asked something, they stay in one row above the box to type in. Swipe it sideways to see them all.

The AI makes them from the last 50 questions anyone asked. It does that once nobody has asked anything for 10 minutes, if there was a new question, and each time costs about a cent with Claude Opus 5.6. Everyone on your Wi‑Fi sees the same ones. The AI is told to leave out names and anything private, but it can get that wrong, so don't type in the chat what nobody else at home should see. A new box shows five of its own. You can change how many questions they are made from: 10 to 200, or 0 for no suggestions.

#### Changing its settings

Ask "Change the model", "Change the daily limit" or "Show me your settings". The box shows a form with the model, a place for a new key, the most to spend a day, and how many questions the suggestions are made from. Change what you want, type the PIN, and tap **Save**. To switch the chat off, ask "Take the chat off this box", then delete its key on Anthropic's page too.

The box checks the PIN itself. The AI never gets it, so it can't tell anyone. After five wrong tries, the box makes everyone wait before the next one: a minute at first, up to an hour. The PIN crosses your Wi‑Fi without encryption, like the key, so type it only at home.

#### What you can ask for

**It can show you a list.** Ask "Show me all playlists" or "What photos are on the box?", and you get a list with buttons on each thing:

<img src="docs/images/chat-list.jpg" width="320" alt="The chat on a phone: a list of playlists. Family, playing now, and Party each have Play, Edit and Delete. Halloween kid, from GitHub, has Play, Edit and Turn off">

- **Play** puts it on the TV at once, until the schedule next changes, and for 12 hours at most. The box says until when. Playing costs nothing, and works after the day's limit is reached. A photo or video that doesn't suit the way your TV faces has no **Play**.
- **Edit** opens a form with what it is now, so you can change it. For a playlist: its name, its photos and videos, its web pages, whether new photos join it by themselves, and when it plays (**All the time**, on the days and times you set, or only when you pick it). The photos and videos on the box show as small pictures to tick, in two parts you can open and close: those added on this box, and those from GitHub. For a photo: which playlists it is in, and its orientation. For a page: what it says. Only one playlist plays **All the time**: choosing it for one turns off the one that did, after you tap **Yes**. Playlists with their own hours stay on.
- **Delete** takes it off the box, after you tap **Yes**. A playlist from GitHub can't be deleted, so it has **Turn off** instead. A playlist that is off has **Turn on**. If a playlist has photos of yours in it, the box asks whether they go too: tap **Only the playlist** to keep them on the box, or the button that says how many go with it. It says if any of them is in another playlist as well. A video from GitHub has only **Play**.

A tap on any button but **Play** is the same as typing the request, so it takes a few seconds and costs about as much. A list says when it was made, and doesn't change by itself: ask again for a new one.

**It can show you a form.** Ask "Make a sign for my cafe" or "Change the decaf on the cafe page", and the box puts the boxes to fill in right in the chat: the cafe's name, each coffee's name, roaster and notes, the grind setting, and a button to pick or take a photo. What's on the sign now is filled in already, so you change only what you want. A time is picked on a clock, and a day by its month and number. Tap **Save**, and the box does the rest and looks at how the page came out. **Not now** closes a form with nothing done.

**A page's own form.** The cafe sign comes with a form for everything on it, which the box fills in and saves by itself. Ask "Change the cafe sign". If someone else changed the same thing meanwhile, the box says so and nothing is lost.

**You can choose a video.** Ask "Let me choose a video for the cafe page", or ask to change the sign: tap one of the videos on the box, or pick one from your phone. The box makes its own copy for the page, which can take a few minutes and says how far it is. A page's video has no sound, and nothing in it says where it was filmed. It can be 2 minutes long at most. The video you picked from stays as it was. One that doesn't fit the space is cut off at its edges: **Move the picture** chooses the part that shows. Anyone on your Wi‑Fi can see what is on a page.

**It can add photos and videos.** Ask "Add pictures of the party and play them on Saturday evening". The form has a button to pick them from your phone, several at once, up to 20. Keep the page open while they go. Beside each it says if the picture is the wrong shape for the way your TV faces, and **Take out** drops one. Tap **Save**, and the box adds them and makes the playlist.

- A video here can be at most 200 MB, about one to three minutes from most phones. For a longer one, use the box's own page (see [Put photos and videos on the TV](#put-photos-and-videos-on-the-tv)), where the limit is 1 GB.
- Where a photo was taken isn't kept. A video goes as it is, so it may still say where it was taken.

- **It asks before it deletes anything**, changes a playlist you have, or shows a new website: nothing happens until you tap **Yes**.
- **What it costs:** in a trial of everyday requests, about 0.2 cents each with Claude Haiku 5.5, 3 cents with Claude Sonnet 5.6 and 8 cents with Claude Opus 5.6. With forms and Claude Opus 5.6, a new cafe sign with three photos came to about 16 cents, and a change to one 8 to 13 cents. The page shows about how much went today, and the box stops at your daily limit. Anthropic's own bill is the true one.
- **What is sent:** what you type, what the box answers, what you fill in on a form, and, when a request needs them, pictures of the TV, of the photos on the box and of the pages it hosts. The last questions anyone asked are sent too, to make the suggestions. They go to Anthropic. A photo of a bag you pick for a sign is sent to be read, before you save. So a photo you put on a sign can be seen by the AI, also when it checks the sign. Photos and videos you add for the TV stay on the box, unless the AI needs to look at one to do what you ask. Where a photo was taken is removed before it leaves your phone. The page to set the chat up links to what it keeps. The form for the chat's settings goes only to the box.
- **Where the key is:** on the box only. No page shows it, and the AI isn't given it. It crosses your Wi‑Fi once, when you paste it, without the encryption websites use, which is why it should have a limit of its own.
- **See what was asked:** the box keeps every conversation for 90 days, without the pictures. Only you can read them, on a computer: `ssh tvbox.local 'node ~/tvBox/scheduler/chat-log.js'` shows the last day with a chat; add a date, such as `2026-12-27`, or `all`, at the end for others, and `full` to see everything the box's tools answered.
- **Not from a sign's link.** Anyone on your Wi‑Fi can change a page the box hosts, such as a sign (its address has `:8090` in it), so don't type a key or the PIN after following a link from one. The box's own page, your Home Screen and the address you type are fine.

### When tvbox.local doesn't open

Some phones and computers (many Android phones among them) can't open names ending in `.local`. For those, the TV shows a small QR code with the box's number address, which opens the chat, in its bottom-right corner, the whole time something plays, and also when the screen is black only because there's nothing to play yet (say every photo was removed, or none fit the way the TV faces), so someone can still scan it and add some with **Add photos**: point the phone's camera at it and tap the link. Your assistant can turn the code off and on, and can keep it up even when the TV is dark because nothing is scheduled or black was picked: leave that off for a window (so it goes fully dark at night), and have it on for a picture frame. A web page in a playlist can also hide the code while it shows, for a page with its own QR code.

The router can give the box a new number now and then (the code always shows the current one). To keep it the same, so a bookmark and your assistant keep working, reserve the box's address in your router's settings (often called a DHCP reservation or reserved IP).

### Put photos and videos on the TV

The box's address, **http://tvbox.local/**, opens a page made for someone standing at the TV with their phone. So does **Add photos** in the chat, which the QR code on the TV opens:

1. They type **their name** and tap **Choose photos or videos**. Each one shows as a thumbnail marked **Portrait**, **Landscape** or **Square**. If none of them fit the way the TV faces now (say, all landscape on a portrait TV), the page warns them: those won't show until the TV is turned.
2. They tap **Put them on the TV** and keep the page open until it says **Done**. A long video takes a while. Once they're all added the TV plays their pictures, and only theirs, until someone changes it.

To stop them, tap **Back to the schedule** below. It ends whatever was picked, by anyone, and deletes no pictures.

Everything they add goes in a playlist with their name (`Sue Smith`), so you can ask for "Sue Smith" later. **The same name next time replaces what they added before:** once the new pictures are all on the box, their earlier ones are deleted, so only the latest batch plays. One you have put in another playlist too is kept. To keep the earlier ones, use another name (like `Sue beach`), or ask your assistant to add the new ones from your computer. The name of a playlist that no visitor made, like `Christmas`, is refused: "That name is taken by the box. Try adding your last name."

Good to know:
- They play in the order they were added, round and round: each photo for 10 seconds, each video all the way through. When there's only one photo to play, it just stays on screen.
- A photo the same shape as the screen fills it: the box zooms it until there's no black around it, so whatever doesn't fit is cut off evenly at the edges (for a typical phone photo, about an eighth of its width on each side). To choose what's kept, crop it on the phone to the screen's shape (9:16) before adding it. Any other photo, and every video, is shown whole, with black around it if it isn't the screen's shape.
- Ask for any of them to be put in a playlist, or for a playlist that every new one joins by itself. The playlists from GitHub never show your photos unless you put them in.
- They live only on this box. They aren't in the repo, aren't backed up, and other boxes don't have them. Removing one is for good, and takes it out of every playlist.
- Each file can be up to 1 GB, and the box keeps 2 GB of its card free, so it may say there isn't room.
- There's no PIN: anyone on your Wi‑Fi can add photos.

### Change what plays when: playlists

A playlist plays the photos and videos in it, and its web pages if it has any, on its days and times. Things can join by themselves too: everything in one of GitHub's folders, or every photo and video added from now on. You can still take single ones out. Where two playlists' times overlap, the higher one in the box's list plays. A playlist with no days and times never plays by itself: it's for asking for whenever you like. Ask for a playlist in your own words ("Fridays in December from 5 to 9, play the family photos, ahead of Christmas"), and ask to see the list if you want to check it.

Some playlists are **from GitHub**: the ones every box shares (in the table above). They come with the videos, and follow any change made in GitHub within the hour, until you change one here. Once you've changed one on this box, it's this box's from then on, and changes in GitHub no longer reach it, until you ask to go back to GitHub's version. A GitHub playlist keeps its name and can't be deleted, but any playlist's schedule can be turned off on one box. It can still be picked by hand. You can put your own photos in one, or take a video out, and that counts as a change.

Days can be a date (October 1), a rule like the 4th Thursday in November, only some weekdays, or extra days like the day before Thanksgiving.

Your playlists, and your changes to GitHub's, are kept on this box only, and aren't backed up. A new box starts with just the GitHub ones.

#### Web pages in a playlist

A playlist can have up to 10 web pages, alongside its photos and videos or on their own, each loaded again as often as you say. Each takes its turn on the TV like a photo, for 10 seconds unless you give it a time of its own (up to an hour), spread evenly between the playlist's photos and videos (with 6 photos and 2 pages: 3 photos, the first page, 3 photos, the second). A playlist of just one page keeps it on screen. The page runs on the TV as it does in a browser: what moves on it moves, and videos that start by themselves play, without sound. A video waits while its page is off the TV, and goes on from there at the page's next turn. A page that's due to be loaded again waits for its video to end, for up to an hour. Nothing on a page can be tapped or scrolled: it's for pages that show something by themselves, like the news, the weather or a clock.

The box keeps a picture of each page, and shows it whenever the page itself can't be: while it's still loading, or if it stops. A page that can't be loaded, or only half loads, keeps what was there before and is tried again; the box also keeps a copy of the picture for starting up with no internet, which may be up to an hour older. (With no good picture yet, a page that can't be loaded sits out.) Some sites refuse to show their pages to automated browsers like the box's (CNN does); for those, the TV shows a note saying so instead of the site's error page, and you can pick another site (ABC News and CBS News work).

### Pages the box hosts

The box can host small web pages of its own, such as a sign with a menu. Anyone on the same Wi‑Fi can look at one and change it. Ask your assistant to make one, or to change one: "Make a page with tonight's menu and put it on the TV". A new page comes with a playlist named after it, set for all day, every day, at the top of the list and turned off; your assistant turns it on to show the page. While it's on nothing below it plays, unless you give it hours. When the page changes, the TV follows within a minute.

Changes can be undone. The box keeps the last ten, and counts changes less than five minutes apart as one. A page that's removed can be brought back for 30 days. If the box's card gets nearly full, the oldest of these go first to make room. Pages are kept only on the box's SD card.

### Turn the TV for landscape photos and videos

The TV hangs on its side (portrait), but its mount turns. For landscape photos and videos, turn the TV to landscape, then tell your assistant. The picture turns to match within a second. Tell it again when you turn the TV back. The box remembers which way it's facing, even after it's unplugged.

The box plays only what fits the way the TV faces: out of whatever is playing (the schedule, or what you picked), portrait photos and videos while the TV is portrait, landscape ones while it's landscape. Square ones play either way. When you turn the TV, whatever is on screen moves on at once if it no longer fits. If nothing playing fits (say, the schedule's videos are all portrait and the TV is landscape), the screen stays black, and the box's log says `Nothing in … is landscape. Showing black until something is, or the TV is turned back.` It plays again as soon as something fits: turn the TV back, add something that shape, or set something's orientation.

To have a photo or video of yours play the other way, ask for its orientation to be **portrait** or **landscape**, or pick it under **Edit** in the chat. The box then treats it as that shape in every playlist, whatever shape it really is: a landscape video set to portrait plays while the TV is portrait, shown whole with black above and below. A photo set the other way is shown whole too, not cropped. **Automatic** goes back to its real shape. Something the box can't measure doesn't play until its orientation is set. The videos from the repo always go by their shape.

If the picture is upside down, say so. The box remembers it for each way the TV faces, so portrait and landscape are flipped separately.

#### Let the box notice by itself: a tilt switch

A tilt switch on the back of the TV tells the box which way the TV faces, so you don't have to tell anyone. It's a tiny sealed tube with a metal ball inside and two legs: when the legs point down, the ball rests on them and connects them; when they point up, the ball rolls away. The first tvBox uses [these tilt switches from Amazon](https://www.amazon.com/dp/B00R2MQD1Y) (any "SW-520D" ball tilt switch works).

You also need:

- **Two jumper wires, female at the box end**, long enough to reach from where the switch sits on the TV to the box. If they're too short, join two together, or use any thin two-core wire with female jumper ends on the box side.
- **A way to join the wires to the switch's legs**: solder, or slide a female jumper end straight onto each leg and squeeze it tight (the legs are thin, so wrap the joint in tape or heat-shrink so it can't slip off, and so the two legs can't touch).
- Tape, a dab of hot glue or a small sticky pad to fix the switch to the TV.

**Wiring.** The switch goes between two pins on the Pi's 40-pin header, **pin 9 (ground)** and **pin 11 (GPIO17)**. They sit side by side. Nothing else is needed: no resistor, no power wire. It doesn't matter which leg goes to which pin.

Unplug the Pi before you connect anything. Hold the Pi from above with its USB and network ports pointing towards you. The header is the double row of pins running along the right-hand edge. Pin 1 is at the far end (away from the USB ports), in the row nearer the middle of the board. The odd pins run down that inner row and the even pins down the outer row, along the edge:

```
   far end (away from the USB ports)
      inner  outer
        1      2
        3      4
        5      6
        7      8
   →    9     10
   →   11     12
        …      …
   USB and network ports (towards you)
```

So pins 9 and 11 are the 5th and 6th pins of the inner row, counting from the end away from the USB ports. If your Pi is in a case, you may need to take the lid off, or use a case with an opening over the header. Be careful not to touch the neighbouring pins: pin 1 is 3.3 V and pins 2 and 4 are 5 V, so wire only pins 9 and 11.

**Setting it up.**

1. Connect the two wires to pins 9 and 11 and the other ends to the switch's legs, then plug the Pi back in.
2. Tell your assistant "This TV has a tilt switch". It's off until you do, so a box without one is never fooled by the empty pin.
3. Try it in your hand first: hold the switch with its legs pointing down, wait about two seconds, and ask what the box's log says: it should have `Screen: portrait (from the tilt switch).`; turn it legs up and it has `Screen: landscape (from the tilt switch).` If nothing happens, check that the wires are on pins 9 and 11 and firmly on the legs.
4. Fix the switch to the back of the TV so that its legs point well downward while the TV is portrait, and well upward once the TV is turned to landscape. Slanting it halfway between straight down and sideways, towards the side that goes up when you turn the TV, does both. Run the wire along the TV's edge so it doesn't pull when the TV turns.
5. Turn the TV. About two seconds after it stops moving, the picture turns to match.

If it always gets it the wrong way round, say so (or turn the switch over on the TV). You can still say which way the TV faces: that stays until the TV is next turned. To stop using the switch, ask for it to be off. The setting is kept on the box, so it stays on after the box is unplugged or updated.

#### Turn the TV on with a lamp or another device: roboPower

roboPower is a box with an outlet. It measures how much the thing plugged into it is drawing, and tells the tvBox. The TV then turns on when that thing is switched on, and off about 5 seconds after it's switched off, whatever the box is playing.

With a TV, turn on its HDMI control, as above. A computer monitor has none, and doesn't need it: the box stops sending it a picture, so it goes to sleep, and what was playing carries on when it wakes. It sleeps only for the thing plugged into roboPower: when the schedule says black, it stays on and shows black. roboPower needs tvBox's own software on it, put there once from a Mac: see [roboPower for tvBox](hardware/roboPower/README.md).

1. Plug roboPower into the wall, the lamp (or whatever the TV should follow) into roboPower, and roboPower's USB cable into the Pi. roboPower's outlet always has power, so use the lamp's own switch.
2. Ask your assistant what roboPower reads now, with the lamp off, then with it on. If the two are nearly the same, the lamp uses too little for roboPower to notice (a small LED bulb may): use something bigger.
3. Ask for the TV to follow roboPower, above a number between the two. Leave some room: the number wanders a little. If the lamp is off, the TV turns off right away.

Try it: switch the lamp on and the TV comes on within a couple of seconds. Switch it off, and the TV goes off a few seconds later. (Something that stops drawing power now and then while it's on, like a heater, would turn the TV off each time.)

If roboPower is unplugged, the TV stays as it is until it's plugged back in. To have the TV turn on and off with what's playing again, ask for the TV to stop following roboPower. The setting is kept on the box, so it lasts after the box is unplugged or updated.

### Everyday tasks

The `ssh tvbox.local` commands below log in to the box. They work as written when the username you gave the cards is the same as your Mac's; otherwise put it in front, like `ssh pat@tvbox.local`.

| To | Do this |
|---|---|
| See what's on screen | Ask "What's on the TV?" |
| Get new videos from the repo | Nothing: the box checks every hour. To get them now, ask "Check for new videos now" |
| See whether the box's software is out of date | Ask "Does the box need an update?" |
| Get the latest version of the box's software | `ssh tvbox.local`, then `cd ~/tvBox && git pull && sudo bash scheduler/setup.sh` |
| Show your own photos and videos | Add them at http://tvbox.local/ on your phone, or ask your assistant to add some from your computer (see above) |
| Play just the photos and videos you choose | Ask for them to be put in a playlist called Favorites, then "Play Favorites" |
| Change the dates or times | For every box: in `playlists/filters.json` in GitHub. For one box only: ask your assistant (see above) |
| Turn it off | Unplug the box. It starts again when plugged back in |
| See what it's been doing | Ask "What has the box been doing?" For more: `ssh tvbox.local`, then `tail -50 ~/video-scheduler/scheduler.log` |
| See what it did last week | `ssh tvbox.local`, then `less ~/video-scheduler/scheduler.log.1` (the box keeps about a month of logs) |

Videos removed from the repo aren't deleted from the box; they're moved to `~/video-scheduler/.removed/`.

A box set up before the project was called tvBox keeps its software in `~/HalloweenWindowDisplay`, which keeps working. To move it to the new name once: `ssh tvbox.local`, then `mv ~/HalloweenWindowDisplay ~/tvBox && cd ~/tvBox && git remote set-url origin https://github.com/ndipatri/tvBox.git && sudo bash scheduler/setup.sh`.

### Running it from a Mac instead

Before the box, a Mac ran the first tvBox. That version is kept at the git tag `mac-legacy`: `git checkout mac-legacy`, then follow that version's README.

## If something's wrong

Ask your assistant "What's on the TV, and why?" first. It can see the screen and read the box's log. With no assistant at hand, **Back to the schedule** at http://tvbox.local/ ends anything someone picked, and unplugging the box and plugging it back in is safe.

| Problem | Try |
|---|---|
| The page doesn't open on one phone, but does on another | That phone can't open `.local` names: scan the QR code in the corner of the TV |
| The page doesn't open, or the assistant can't reach the box | The box is off or not on the Wi‑Fi. Unplug it and plug it back in, wait two minutes, and try again. If the page opens but the assistant still can't, the box's address may have changed: connect it again (see "Ask an AI assistant") |
| A new box's page never opens | The first setup takes up to 20 minutes, and needs the Wi‑Fi you typed for the card. If it's longer: `ssh tvbox.local` (your box's name), then `cat /var/log/tvbox-firstboot.log` shows how far it got |
| It says `waiting for the clock to be set` | The box has just started and can't reach the internet to get the time. After 2 minutes it goes by its own clock, which is behind by as long as the power was out, so a show may start late until the Wi‑Fi is back. Something you picked until you say otherwise plays straight away |
| The internet is down | Nothing to do: photos and videos play from the box, and websites keep their last good picture until they load properly again |
| It says `Open the box by its own address to change it.` | Open the box's page by its number address (scan the QR code on the TV) or by `tvbox.local`, not by another name |
| The wrong thing is playing | Ask why it's on, and to see the playlists' days, times and order |
| It says `nothing scheduled` | No playlist is scheduled right now, so black is expected |
| It's not following the schedule | Someone picked something: tap **Back to the schedule** at http://tvbox.local/, or ask for it |
| A new video doesn't play | Ask "Check for new videos now", then whether the log says `Copied` |
| The box has nothing to say about what's on | Unplug it and plug it back in. If that doesn't help, run setup again |
| The picture is upside down | Say so: "The picture on the TV is upside down" |
| The picture is sideways | Say which way the TV faces now |
| The log says `Leaving out … it can't be measured` | That file is probably damaged: have it removed and add it again, or set its orientation to **portrait** or **landscape** to play it that way |
| The log says `Couldn't read the tilt switch` | Check its two wires (pins 11 and 9), then run setup again. No switch on this TV? Ask for the tilt switch to be off |
| The TV keeps going to landscape by itself | The tilt switch is on but there's no switch, or it's loose: ask for it to be off, or check the switch |
| The TV is off but something should be playing | If the TV follows roboPower, it waits for that device: switch the device on, or ask for that to be off. Otherwise turn on the TV's HDMI control (it may be called HDMI-CEC, Anynet+, Bravia Sync or SimpLink) in its settings, so the box can turn it on |
| The screen says `No signal` while the device is off | That's the box putting it to sleep, as it doesn't answer HDMI control. If it's a TV, turn its HDMI control on (see above) and it turns off properly |
| The TV doesn't turn on or off with the device | Ask what roboPower reads with the device on and off, and for a number between the two. If they're nearly the same, the device uses too little for roboPower to notice |
| There's no reading from roboPower | Check its USB cable to the box, and that roboPower is plugged in. A new or different roboPower needs [tvBox's software](hardware/roboPower/README.md) first |
| The screen is black but something should be playing | Ask to see what's on the TV: if that picture isn't black, check the TV's input and brightness, and that the curtain isn't too thick. If the assistant can't see the TV, and the box puts a computer monitor to sleep for roboPower, that's normal while the device is off |
| The TV turns itself off in the evening | Turn off the TV's auto power-off |
| A photo is refused as not a JPEG or PNG | The phone sent it as HEIC. On an iPhone: Settings → Camera → Formats → Most Compatible, then add it again |
| A video of yours stutters on the TV | Share or save it at 1080p (not 4K) and add it again |
| Your photos show black | Nothing has been added yet, or everything was removed: add some at http://tvbox.local/ |
| A website shows a note: the site won't let the box show it | That site refuses automated browsers. Ask for another site in its place (for news, ABC News or CBS News work) |
| A website shows a notice over the page | The box turns down cookie notices by itself, and never accepts one. One with no **Deny** or **Reject** button stays, and so do other pop-ups: nobody can tap the TV. Ask for another page |
| A website stands still, though it moves on a computer | Its picture is showing. The page is loading, or it stopped, and comes back by itself within a minute or two. The log says `The page <address> stopped (<why>)` |
| A video on a website doesn't play | The TV plays only videos that start by themselves, without a tap. Ask for a page whose video does |
| A website shows black, or an old picture | The page can't be loaded: check its address on the box's Wi‑Fi. The log says `Couldn't load <address> for <playlist>: <why>` |
| The chat says it can't reach Anthropic | The internet dropped out for more than a few seconds. It has already tried again for up to a minute: say "Try again" when it's back |
| The chat says the account is out of credit | Add credit on the company's page, or raise the limit you gave the key there |
| The chat says not enough is left of today's limit | It starts again at midnight. To raise it from then on, ask "Change the daily limit". A form you were filling in stays |
| The chat shows **Set up the chat** again | If it says Anthropic no longer accepts the box's key, make a new one there, and put it in with the PIN. Otherwise someone with the PIN took the chat off, or an update of the box no longer has its model: put the key in again |
| It says there were too many wrong PINs | Wait as long as it says, or start the box's player again: `ssh -t tvbox.local sudo systemctl restart tvbox` |
| You forgot the PIN | `ssh tvbox.local cat video-scheduler/chat-pin` shows it. To choose your own, 4 to 12 digits, write it in that file |
| The chat says a form is closed | An hour went by, or someone tapped **Start again**. Ask for the form again |
| A playlist won't start: `Nothing in … yet` | It's empty: ask for something to be put in it |
| Playlists can't be changed: `couldn't change its playlists over from tags yet` | The box's card may be full or damaged. The playlists still play. Its log says why, and it tries again when it starts |

For anything else, the log has the details: `ssh tvbox.local`, then `tail -50 ~/video-scheduler/scheduler.log`.

## License

tvBox is open source. You're welcome to use it, change it and share it, as long as you keep the credit:

- **Code and documentation:** [Apache License 2.0](LICENSE). If you pass it on, or something built from it, keep the [NOTICE](NOTICE) file with it.
- **The videos** in `playlists/`: [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). If you use or share them, credit "ndipatri/tvBox" with a link to this repo.
- **The photographs** in `docs/images/` aren't included. Please use your own.
