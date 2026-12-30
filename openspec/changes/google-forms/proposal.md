# Forms drawn with Google's A2UI library

## Why

The chat's forms use Google's A2UI format, but tvBox draws them with its own code. Every new kind of field has to be written and kept up here, though Google and others keep a library that draws them. With that library under the forms, tvBox writes only the parts nobody else has, such as picking photos on the box, and new ones such as tabs or pop-ups can be added for little.

## What Changes

- **The phone draws forms with Google's A2UI library**, with tvBox's own parts on top of it.
- **The library is one ready-made file in this repository**, which the box gives the phone. Nothing is fetched from outside the home, and setup on the box installs nothing new.
- **A short choice shows all its answers** to tap, where a needed choice of up to 6 now opens a menu. Longer ones, and ones that may be left empty, stay menus.
- **If the library can't be loaded, the chat still works.** The form says so, and shows when the box can be reached.

What the AI is told, what it may ask for, the box's checks, what is sent, and lists all stay as they are. So do uploads, half-filled forms after a reload, and the wording of what is wrong.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `box-chat`: forms are drawn with A2UI's own library, given by the box; a short choice shows its answers.

## Impact

`chat-page.js`, `website.js` and `setup.sh` (one more file to copy). New: `scheduler/a2ui/` (what the file is made from) and `scheduler/a2ui.js` (the file, about 510 KB, 135 KB as sent). The 34 tests that draw a form move to a real browser. NOTICE and the tvbox-schedule guide are updated. Both boxes need setup.

## Assumed product decisions

- **Forms only, for now.** Lists stay with tvBox's code until forms have been used for a while. Rejected: both at once, which makes a fault harder to place.
- **Nothing new for the AI yet.** Tabs, pop-ups and the rest are each a later change, when there is a use for one.
- **One version, updated by hand.** The library is at 0.17.3 and has a new version every few weeks. It is changed when tvBox gains by it, as a change of its own with every test run.
- **The box's own checks stay.** Google also has code for the box's side. Rejected: it would put outside packages on the box, and its checks aren't as strict.
- **The rest of the page keeps its look.** Forms get the page's colours and sizes, and may look slightly different.
