# tv-overlays Specification

## Purpose
What the box draws by itself on top of whatever it plays, kept live by the box rather than by what plays: today, the time and weather strip.

## Requirements

### Requirement: The time and weather strip shows the time, then the weather with an icon

While the time and weather overlay is switched on and has a place, the box SHALL show two lines: first the box's local time in 12-hour form (`7:42 PM`); under it a weather icon, the temperature now in whole °F, the sky in words, and today's high and low in whole °F (`⛅ 38° Partly cloudy · H 45° L 31°`). The sky and its icon SHALL come from the weather code:

| Code | Sky | Icon |
|---|---|---|
| 0 | Clear | ☀ yellow |
| 1 | Mostly clear | ☀ yellow |
| 2 | Partly cloudy | ⛅ white |
| 3 | Cloudy | ☁ light grey |
| 45, 48 | Fog | ☁ grey |
| 51–57 | Drizzle | ☂ light blue |
| 61–67 | Rain | ☂ light blue |
| 71–77 | Snow | ❄ white |
| 80–82 | Showers | ☂ light blue |
| 85, 86 | Snow showers | ❄ white |
| 95–99 | Thunderstorms | ⚡ yellow |

Any other code SHALL leave out both the sky and the icon. With no usable weather the strip SHALL be the time line alone.

#### Scenario: the strip reads the time, then the icon, temperature, sky, high and low
- **GIVEN** the box's clock at 7:42 PM, and weather now 38.4 °F with code 2, today's high 44.6 °F and low 31.2 °F
- **WHEN** the strip's text is made
- **THEN** its first line is `7:42 PM` and its second is `⛅ 38° Partly cloudy · H 45° L 31°`

#### Scenario: the strip names the sky and its icon from the weather code
- **GIVEN** the weather codes 0, 3, 48, 63, 75, 81, 86 and 95
- **WHEN** the sky and icon are named
- **THEN** they are Clear ☀, Cloudy ☁, Fog ☁, Rain ☂, Snow ❄, Showers ☂, Snow showers ❄ and Thunderstorms ⚡, each in the colour the table gives

#### Scenario: an unknown weather code leaves out the sky and icon
- **GIVEN** weather now 38 °F with code 7, a high of 45° and a low of 31°
- **WHEN** the strip's text is made at 7:42 PM
- **THEN** its lines are `7:42 PM` and `38° · H 45° L 31°`

### Requirement: The strip keeps the time current

The box SHALL redraw the strip within 2 seconds of each new minute by its clock, and when the weather it shows changes. It SHALL NOT redraw it as each item starts.

#### Scenario: the time changes on the minute
- **GIVEN** the strip up at 7:42:30 PM
- **WHEN** the clock reaches 7:43:00 PM
- **THEN** the strip reads 7:43 PM within 2 seconds
- **AND** it is drawn once for that minute, however many items start in it

### Requirement: The box fetches the weather every 15 minutes and copes without it

While the overlay is on with a place, the box SHALL fetch the weather for that place when switched on, when the box starts, when the place changes, and 15 minutes after each try, whether it worked or not, one at a time; a weather answer for a place no longer set SHALL be thrown away. When fetches fail, the box SHALL keep showing the last weather it got for up to 3 hours after it was fetched, showing the high and low only while it is the same day as that fetch, and after 3 hours show the time alone, until a fetch works again. It SHALL log `WARNING: Couldn't fetch the weather: <why>` on the first failure after a success (or after starting), and `Weather is back.` on the first success after failures.

#### Scenario: the weather is fetched every 15 minutes
- **GIVEN** the overlay on with a place, fetched at 7:00 PM
- **WHEN** the clock passes 7:15 PM
- **THEN** the weather is fetched again, and the strip uses the new numbers

#### Scenario: a failed fetch keeps the last weather for 3 hours
- **GIVEN** the weather fetched at 7:00 PM, and every fetch after it failing
- **WHEN** the strip is drawn at 9:59 PM and at 10:01 PM
- **THEN** at 9:59 PM it shows that 7:00 PM weather
- **AND** at 10:01 PM it shows only the time line, `10:01 PM`
- **AND** fetches were tried at 7:15, 7:30 and every 15 minutes after, no more often
- **AND** the log has one `WARNING: Couldn't fetch the weather: ` line, however many fetches failed

#### Scenario: the weather coming back is logged once
- **GIVEN** fetches failing since 7:15 PM
- **WHEN** the fetch at 8:00 PM works
- **THEN** the log says `Weather is back.` once, and the strip shows the new weather

#### Scenario: yesterday's high and low are not shown after midnight
- **GIVEN** the weather fetched at 11:00 PM with a high of 45° and a low of 31°, and every fetch after it failing
- **WHEN** the strip is drawn at 12:30 AM
- **THEN** its second line has the icon, temperature and sky but no high and low

#### Scenario: the strip shows only the time before any weather arrives
- **GIVEN** the overlay just switched on, and no fetch has worked yet
- **WHEN** the strip is drawn at 7:42 PM
- **THEN** it is the time line alone, `7:42 PM`

#### Scenario: a weather answer for an old place is thrown away
- **GIVEN** a fetch for Portland started, and the place changed to Salem before it answers
- **WHEN** the Portland answer arrives
- **THEN** the strip doesn't use it, and Salem's weather is fetched

### Requirement: The strip sits along the viewer's bottom-left and turns with the TV

The box SHALL draw the strip at the bottom-left of the picture as the viewer sees it, 24 pixels in from that corner, in white text (and the icon in its colour) with a dark outline and no band behind it, the text, icon and outline all half see-through (alpha 50%) so the picture shows through them, the text one twenty-sixth of the viewer's width high but no more than one twentieth of the picture's shorter side, never wrapped. It SHALL turn with the picture: when the picture is turned (for the way the TV faces, or turned over), the strip is redrawn straight away in its new place.

#### Scenario: the strip sits bottom-left however the TV faces
- **GIVEN** a 1920×1080 panel
- **WHEN** the picture is turned 0, 90, 180 or 270 degrees
- **THEN** the strip is drawn 24 pixels in from the panel's bottom-left, top-left, top-right or bottom-right corner, in that order, with its text turned the same as the picture

#### Scenario: the strip lets the picture through
- **WHEN** the strip is drawn
- **THEN** there is no band behind it, and its text, icon and outline are at 50% alpha

#### Scenario: the strip text is sized to the viewer's width
- **GIVEN** a 1920×1080 panel
- **WHEN** the strip is drawn with the TV portrait (the picture turned 90 or 270) and landscape (turned 0 or 180)
- **THEN** its text is 42 pixels high portrait and 54 pixels high landscape

### Requirement: The strip is up while something plays and hidden on black

The box SHALL keep the strip up while it is switched on, has a place, and an item is on screen, left up from item to item. It SHALL take it away whenever the screen is black: black chosen on the website, nothing scheduled, or nothing picked that is there or fits the TV. It SHALL put it back as soon as an item is on screen again, or within 2 seconds of being switched on while something plays.

#### Scenario: the strip stays up while items play
- **GIVEN** the overlay on with a place, playing the uploads a and b, 10 seconds each
- **WHEN** a starts, and a minute passes with a and b taking turns
- **THEN** the strip is up every second of that minute

#### Scenario: the strip goes away on black
- **GIVEN** the strip up while a playlist plays
- **WHEN** the schedule ends that playlist and nothing else is scheduled
- **THEN** the strip is taken away with the picture
- **AND** it is not drawn again until an item is on screen

#### Scenario: the strip goes away when nothing fits the TV
- **GIVEN** the strip up while a playlist plays, the TV portrait
- **WHEN** the TV is turned landscape and none of the playlist's items is landscape
- **THEN** the strip is taken away

#### Scenario: switching the overlay off takes the strip away at once
- **GIVEN** the strip up while a playlist plays
- **WHEN** the overlay is switched off on the website
- **THEN** the strip is taken away within 2 seconds, and is not drawn again while it is off

#### Scenario: the overlay without a place shows nothing
- **GIVEN** the overlay switched on but no place saved
- **WHEN** a playlist plays
- **THEN** no strip is drawn
