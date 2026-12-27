# Design

- **An extension, not remote control.** Chromium takes the picture itself (`--screenshot`), with no way to press anything first. Driving it over its debugging port would replace how every picture is taken. An extension's script runs in the page, in its frames and in closed shadow roots, and the rest stays as it is.
- **Known buttons first, then words.** The common notices' refusing buttons are known by selector, in any language. For others, the button must say only that it refuses (in English), and either name cookies itself or lie in something over the page that is about cookies or consent, or in a frame that is.
- **It looks twice a second** for as long as the page has to draw (8 seconds of the page's own time), as notices come late. Pressing one gives the page time to finish, so the picture is taken after it closes.
- **At most 3 presses a page**, so a notice that won't close can't keep it busy.
