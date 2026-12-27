## ADDED Requirements

### Requirement: The box turns down cookie notices
Before taking a page's picture, the box SHALL press the button that refuses in a cookie or consent notice on it, or the one that keeps to necessary cookies. It SHALL NOT press a button that allows more, nor one that isn't part of such a notice. A notice with no such button SHALL stay on the picture.

#### Scenario: a cookie notice is declined
- **GIVEN** a page with a notice about cookies over it, with **Allow all** and **Deny**
- **WHEN** the box takes its picture
- **THEN** **Deny** is pressed, and at most 3 times if the notice stays

#### Scenario: a cookie notice in a part of the page of its own is declined
- **GIVEN** a page whose notice is in a frame or a shadow root
- **WHEN** the box takes its picture
- **THEN** the notice's button that refuses is pressed

#### Scenario: a cookie notice is never accepted
- **GIVEN** a notice with only buttons such as **Accept all**, **Allow selection**, **OK** and **Manage choices**
- **WHEN** the box takes the page's picture
- **THEN** none of them is pressed

#### Scenario: nothing else on a page is pressed
- **GIVEN** a page with a **Decline** button in its text, a newsletter offer over it with **No thanks**, and a **Reject all** that links to another page
- **WHEN** the box takes its picture
- **THEN** none of them is pressed
