# Spec Delta

## Purpose
What a photo picked in the form of a page on the box fills in by itself, read by the chat's AI, and what it never does.

## ADDED Requirements

### Requirement: A photo fills in the fields that go with it
When a photo from the phone has arrived in a field of a page's form whose design says what it tells, the box SHALL have the chat's AI read that photo and SHALL fill in those fields of the open form. The form SHALL say so while it goes on, and then which were filled in and which weren't found, those also marked at the field itself. The page SHALL stay as it is until **Save**.

#### Scenario: a photo of a bag fills in the coffee
- **GIVEN** the form of `mochi-cafe`, with the regular coffee `Fast Forward` by `Counter Culture`
- **WHEN** a photo is picked for the regular bag, and the AI reads `Hologram`, `Counter Culture` and `fruit, chocolate` on it
- **THEN** the form has those as the regular coffee's name, roaster and notes, its grind and the decaf are as before, and it says first `The AI is reading the photo…` and then `Filled in from the photo: Name, Roaster and Notes. Check them before you save.`
- **AND** the page's data is as it was

#### Scenario: the form says what the photo didn't show
- **GIVEN** the same form
- **WHEN** the AI reads only the name `Hologram`
- **THEN** the roaster and the notes are as before, and it says `Filled in from the photo: Name. Not found: Roaster and Notes, so check those.`
- **AND** both have `Not on the photo. Check this.` below them, and the form can still be saved

#### Scenario: a photo with no such thing on it fills in nothing
- **GIVEN** the same form
- **WHEN** the AI finds none of them on the photo
- **THEN** every field is as before, the photo is still chosen, and it says `The box couldn't read anything about it on that photo. Fill it in yourself.`

#### Scenario: only a photo from the phone is read
- **GIVEN** the same form
- **WHEN** a photo that is on the box is picked for the bag, or one from the phone for the big picture of the cafe
- **THEN** nothing is sent to the provider

### Requirement: What the person typed is kept
A field the person changed since the form opened SHALL NOT be filled in from a photo. One that a photo filled in and the person left alone MAY be filled in again by the next photo.

#### Scenario: a name typed by hand stays
- **GIVEN** the form, with `Mine` typed as the regular coffee's name while the photo is being read
- **WHEN** the AI reads the name `Hologram` and the roaster `Counter Culture`
- **THEN** the name is `Mine`, the roaster is `Counter Culture`, and the name isn't said to be filled in

#### Scenario: a second photo fills in the coffee again
- **GIVEN** the form, with the name `Hologram` filled in from a photo
- **WHEN** another photo is picked for that bag, and the AI reads `Big Trouble` on it
- **THEN** the name is `Big Trouble`

#### Scenario: what is read from a photo since replaced is dropped
- **GIVEN** a photo that is still being read
- **WHEN** another is picked in its place, and the answer for the first comes after that
- **THEN** only what was read from the second is filled in

#### Scenario: a photo that only tells what was typed changes nothing
- **GIVEN** the form, with the regular coffee's name, roaster and notes all typed
- **WHEN** a photo is picked for that bag, and the AI reads all three
- **THEN** all are as typed, and it says `What you typed was kept.`

### Requirement: A photo is read once
A photo SHALL be read, and paid for, at most once, however often it is asked about. What was read SHALL be there for a phone that lost its connection or opened the page again while the form is still open.

#### Scenario: a photo asked about twice is read once
- **GIVEN** a photo that is being read
- **WHEN** the same phone asks about it again, and once more after it was read
- **THEN** one request was sent to the provider, and all three have the same answer

#### Scenario: a page opened again still gets what was read
- **GIVEN** a photo that is being read, and the page closed meanwhile
- **WHEN** the page is opened again in the same conversation
- **THEN** the form has the photo and what was read from it, and one request was sent

### Requirement: The form doesn't wait for the reading
**Save** and **Not now** SHALL work while a photo is being read. When it can't be read, for whatever reason, the photo SHALL stay chosen, the form SHALL say so, and the page's form SHALL still be saved as before.

#### Scenario: a form is saved while its photo is being read
- **GIVEN** a photo that is still being read, and a new grind
- **WHEN** **Save** is tapped
- **THEN** the page has the photo and the grind, its names are as before, and an answer that comes later changes nothing

#### Scenario: a photo that can't be read is still used
- **GIVEN** a provider that can't be reached
- **WHEN** a photo is picked for the bag, and the form is saved
- **THEN** the form had said `The photo is there, but the box couldn't read it. Fill it in yourself, or pick it again.`, and the page has the photo

### Requirement: Reading a photo stays within the daily limit
The most a reading can cost SHALL be set aside from the chat's daily limit before the photo is sent, and put right after it. When that isn't left, the photo SHALL NOT be sent. The same holds while the box doesn't know the date. The log SHALL say how many fields were found and what it cost, without what was read.

#### Scenario: a photo is not read over the daily limit
- **GIVEN** a daily limit that is used up
- **WHEN** a photo is picked for the bag
- **THEN** nothing is sent to the provider, the photo is chosen, and the form says `The photo is there, but the chat has used up its limit for today. Fill it in yourself.`

#### Scenario: the log says what a reading cost
- **GIVEN** a reading that found the name `Hologram` and no more, and cost a cent
- **WHEN** it is done
- **THEN** the log has `Chat: read a photo for the page mochi-cafe: 1 of 3 found, about $0.01`, what was spent today has that cent, and no line of the log has `Hologram`

### Requirement: A photo can only fill in its own fields
What is sent SHALL be the photo, which fields to look for and how to answer, and nothing of the conversation. The AI SHALL have one tool there, to give those fields. What it gives SHALL be checked as if it were typed, and what doesn't fit its field, or is for another one, SHALL be left out.

#### Scenario: words on a photo that give orders do nothing
- **GIVEN** a photo that says to delete every playlist, and an AI that asks for `remove_playlist` and for a grind of 50
- **WHEN** it is read
- **THEN** no tool of the box is used, the grind is as before, and the form says that the box couldn't read the photo

#### Scenario: a value that doesn't fit its field is left out
- **GIVEN** an AI that reads a name of 200 letters and the roaster `Counter Culture`
- **WHEN** it is read
- **THEN** the roaster is filled in, the name is as before, and it is said not to be found

#### Scenario: a photo is only read for the form it was picked in
- **GIVEN** a photo picked in one phone's form
- **WHEN** another phone asks to have it read, or the same phone after the form is closed
- **THEN** it is refused, and nothing is sent to the provider

### Requirement: A page's design says what a photo tells
A design's form SHALL be able to say, for a photo, which fields of the same section it fills in and what to look for. The box's code SHALL NOT name any design or what is in one.

#### Scenario: every design's photos fill in fields of their own section
- **WHEN** the designs are read
- **THEN** each field a photo fills in is in the photo's section, is for words, and has words on what to look for

#### Scenario: another design's photo fills in its fields
- **GIVEN** a made-up design of a plant sign, whose photo tells the plant's name and how to water it
- **WHEN** a photo is picked, and the AI reads `Fern` and `Once a week`
- **THEN** the form has both

### Requirement: The key screen says that picked photos are sent
Besides what it already names, the key screen SHALL say, before a key is typed, that photos picked for a page can be sent to the provider.

#### Scenario: the key screen names photos picked for a page
- **WHEN** the chat is opened on a box with no key
- **THEN** its key screen says that photos picked for a page can be sent to the company
