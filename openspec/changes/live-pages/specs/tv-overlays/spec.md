## MODIFIED Requirements

### Requirement: The strip sits along the viewer's bottom-left and turns with the TV

The box SHALL draw the strip at the bottom-left of the picture as the viewer sees it, 24 pixels in from that corner, in white text (and the icon in its colour) with a dark outline and no band behind it, the text, icon and outline all half see-through (alpha 50%) so the picture shows through them, the text one twenty-sixth of the viewer's width high but no more than one twentieth of the picture's shorter side, never wrapped. It SHALL turn with the picture: when the picture is turned (for the way the TV faces, or turned over), the strip is redrawn straight away in its new place.

#### Scenario: the strip sits bottom-left however the TV faces
- **GIVEN** a 1920×1080 panel
- **WHEN** the picture is turned 0, 90, 180 or 270 degrees
- **THEN** the strip is upright, 24 pixels in from the bottom-left corner as people see it, each time

#### Scenario: the strip lets the picture through
- **WHEN** the strip is drawn
- **THEN** there is no band behind it, and its text, icon and outline are at 50% alpha

#### Scenario: the strip text is sized to the viewer's width
- **GIVEN** a 1920×1080 panel
- **WHEN** the strip is drawn with the TV portrait (the picture turned 90 or 270) and landscape (turned 0 or 180)
- **THEN** its text is 42 pixels high portrait and 54 pixels high landscape
