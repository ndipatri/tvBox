// The box's settings. After changing them, rerun setup on the box:
//   cd ~/tvBox && git pull && sudo bash scheduler/setup.sh
'use strict';

module.exports = {
  // What plays when is no longer set here: filters (tags to play, and days
  // and times) come from the repo's playlists/filters.json (copied to each box
  // by sync), plus each box's own custom filters, edited under Filters on its
  // website (~/video-scheduler/filters.json). Videos get a tag from their folder in
  // playlists/ (halloween/kid -> halloween-kid).

  videoExtensions: ['mp4', 'm4v', 'mov'],
  checkSeconds: 1,

  // Photos and videos added from a phone on the website. They live in
  // ~/video-scheduler/photos on the box (never in the repo), are all tagged
  // `upload`, and play from that tag under Play on the website, or in any
  // filter with one of their tags. A repo folder called photos is left alone by sync.
  photoSeconds: 10, // how long each photo stays on screen
  photoExtensions: ['jpg', 'jpeg', 'png'], // photo files, which only uploads can be
  uploads: {
    maxBytes: 1024 ** 3, // at most 1 GB a file
    keepFreeBytes: 2 * 1024 ** 3, // refuse an upload that would leave under 2 GB free
  },

  // Pages the box hosts (scheduler/pages.js), at http://<the box>.local:8090/<page>/,
  // in ~/video-scheduler/pages: each file saved there by the page's key holder.
  pages: {
    maxFileBytes: 20 * 1024 ** 2, // at most 20 MB a file
    keepFreeBytes: 2 * 1024 ** 3, // refuse a save that would leave under 2 GB free
  },

  // A QR code of the website's address (http://<the box's address>/) kept
  // in the TV's bottom-right corner whenever something plays, so phones
  // that can't open tvbox.local can scan it. Switched on and off under TV
  // on the website.
  addressCode: {
    size: 120, // at most this many pixels square
    margin: 24, // pixels from the edges
  },

  box: {
    // Videos, the status file, the override and the log live here. Default:
    // ~/video-scheduler for the user setup.sh was run for.
    videoRoot: null,
    // How far mpv turns the picture for a TV standing on its side (portrait,
    // as chosen under TV on the website, and with nothing chosen): 90 or
    // 270 (0 for a TV the normal way up). If it comes out upside down, tap
    // Flip the picture under TV on the website (saved on the box, in
    // ~/video-scheduler/flip.json) rather than changing this.
    rotate: 270,
    // The same, for when the TV is turned to landscape on its mount (chosen
    // under TV on the website): 0. Upside down: Flip the picture, as above.
    landscapeRotate: 0,
    // The pin a tilt switch on the back of the TV is wired to, between it
    // (GPIO17, pin 11) and ground (pin 9), so the box notices by itself when
    // the TV is turned (see the README). Whether a box has one, and which way
    // it reads, is switched on that box's website (under TV, saved in
    // ~/video-scheduler/tilt.json), and is off until then.
    tiltGpio: 17,
    // roboPower (hardware/roboPower), plugged into the box by USB, says how
    // much a device draws: above this number the TV is on, until another is
    // set on that box's website (under TV, saved in
    // ~/video-scheduler/power.json, off until switched on there).
    powerThreshold: 1000,
    // The website: http://<the box's name>.local/ (port 80 needs no number).
    webPort: 80,
    // Pages the box hosts: their own server, so a page is never the
    // website's origin and can't change the box.
    pagesPort: 8090,
    // systemd-timesyncd creates this once the clock is set from the network.
    clockFile: '/run/systemd/timesync/synchronized',
    // mpv's control socket (systemd's RuntimeDirectory=tvbox makes /run/tvbox).
    mpvSocket: '/run/tvbox/mpv.sock',
  },
};
