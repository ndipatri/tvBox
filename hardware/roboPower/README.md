# roboPower for tvBox

roboPower is a box with an outlet that measures how much the device plugged
into it draws (see `schematics/roboPower.jpg` in the
[roboButton](https://github.com/ndipatri/roboButton) repo). With this firmware
on its Particle Photon and a USB cable from the Photon to the tvBox, the TV
turns on while the device draws power and off a minute after it stops.
Switch it on under **TV** on the box's website (advanced page), then set the
threshold there from the number it shows with the device off and on.

This firmware only measures: the outlet always has power. roboPower's
original firmware (daily allowance, Adafruit IO) stays in the roboButton repo.

## Flashing it

On the Mac, once:

```
npm install -g particle-cli
particle login
```

**Over Wi-Fi** (the Photon breathes cyan when it's online). From this repo's
folder:

```
particle list                      # the Photon's name
particle flash <name> hardware/roboPower
```

**Over USB**, when it isn't online: plug the Photon into the Mac, hold SETUP,
tap RESET, and let go of SETUP when it blinks yellow. Then:

```
particle compile photon hardware/roboPower --saveTo /tmp/roboPower.bin
particle flash --usb /tmp/roboPower.bin
```

To check it: plug it into the Mac and run `particle serial monitor`. A line
like `{"power":12}` comes every second, and the number goes up when the device
is on.

Then plug the Photon's USB cable into the tvBox instead.
