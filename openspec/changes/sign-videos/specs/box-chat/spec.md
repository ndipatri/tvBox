# Spec Delta

## ADDED Requirements

### Requirement: The box's own forms can have one photo or video chosen
A form the box makes itself SHALL be able to have a field for one photo or video. It SHALL show what is there now, those on the box as small pictures in the two sections any pictures to pick from have, and a button for one from the phone. It SHALL take photos, videos or both. Choosing another SHALL take the place of the one before, and choosing none SHALL leave things as they are. The AI SHALL NOT be able to put this field in a form of its own.

#### Scenario: one video is chosen from the box
- **GIVEN** a form with that field, for videos, and a box with 3 videos and 5 photos
- **WHEN** one video is tapped, and then another
- **THEN** the 3 videos are shown and no photo, and only the second is chosen

#### Scenario: a video from the phone takes the place of one from the box
- **GIVEN** a form with that field and a video on the box chosen
- **WHEN** one is picked from the phone, and then another from the phone
- **THEN** only the last is chosen, and the box has let go of the one before

#### Scenario: a choice the form didn't offer is refused
- **WHEN** a phone sends that field with a video that wasn't in it, a photo where only videos are taken, or two
- **THEN** it is refused with 400, and the form is still there

### Requirement: A chosen picture is shown as it will be cut
Where the page gives a picture less room than it needs, the field SHALL show the picture in that room's shape, moved as the form's slider says, so that the person sees what will show. For a video on the box or the page it SHALL show a still of it, and for one from the phone its name. Where the picture shown has the room's shape already, the form SHALL say `This fits the space exactly.` in place of the slider, and keep the slider's value.

#### Scenario: moving the slider moves the picture
- **GIVEN** a cafe sign's form with a tall picture chosen for its top
- **WHEN** **Move the picture** goes from one end to the other
- **THEN** the field shows first the top of the picture and then its bottom, in the shape of the sign's top

#### Scenario: another picture starts in the middle
- **GIVEN** a form with a picture moved to 20
- **WHEN** another picture is chosen
- **THEN** **Move the picture** is where the design starts it, and the field shows the new picture so

#### Scenario: a picture that fits has nothing to move
- **GIVEN** a cafe sign whose picture has the shape of the sign's top, moved to 20
- **WHEN** its form is opened
- **THEN** it says `This fits the space exactly.` and has no slider, a save leaves the 20, and the slider is there once a tall picture is chosen

### Requirement: The AI has the person choose a video
The chat's AI SHALL have a tool, `choose_video`, for which the box shows a form with the videos on the box and one from the phone. The AI SHALL give only what the video is for, in words. Once one is chosen the AI SHALL be given its name, and what it can be used with: put on a page, or played on the TV.

#### Scenario: a video is chosen in the chat
- **GIVEN** an AI that uses `choose_video` for `the page harbor`
- **WHEN** the person taps Snowy window and **Use this video**
- **THEN** the AI is given the video's name as `what_can_play` has it, and `put_video` with that name puts it on the page

#### Scenario: a video from the phone is chosen in the chat
- **GIVEN** the form of `choose_video`
- **WHEN** a video is picked from the phone and **Use this video** is tapped
- **THEN** the AI is given a name for it and none of its bytes, and both `put_video` and `add_uploads` take that name

#### Scenario: no video is chosen
- **GIVEN** the form of `choose_video`
- **WHEN** **Use this video** is tapped with none chosen, and then **Not now**
- **THEN** it first says one is needed, and then the form is gone with nothing done

## MODIFIED Requirements

### Requirement: The box does what is asked with its own tools
The box SHALL give the AI the same tools as any agent, and four more, to show a form, to show a list, to have a video chosen and to show the form of a page, run those it asks for under the same rules and refusals, give back what they answer, pictures included, and show the AI's last words. While it works the page SHALL say what it is doing.

#### Scenario: a question is answered by using a tool
- **GIVEN** Christmas on the box, and an AI that asks for `play` with Christmas for 60 minutes, then says `Christmas is on until 7:00 PM.`
- **WHEN** `Play Christmas for an hour` is asked
- **THEN** Christmas is picked until 7:00 PM, and the conversation has the question and `Christmas is on until 7:00 PM.`
- **AND** the log has `Agent: play {"playlists":["Christmas"],"until":60}`

#### Scenario: the AI is given the box's own tools
- **WHEN** something is asked
- **THEN** what is sent to the provider has every tool `/mcp` lists, with the same names, words and arguments

#### Scenario: a refusal by the box goes back to the AI
- **GIVEN** an AI that asks for `play` with Easter, which the box doesn't have
- **WHEN** something is asked
- **THEN** the AI is given `No playlist called Easter on the box.`, marked as an error, and nothing is picked

#### Scenario: the picture of the TV shows in the chat
- **GIVEN** an AI that asks for `see_tv`
- **WHEN** `What's on the TV?` is asked
- **THEN** the AI is given the picture, and the conversation names a picture that the phone's pass opens, with how far to turn it, and that nobody without the pass can open

#### Scenario: a follow-up question remembers the one before
- **GIVEN** `Play Christmas for an hour` asked and answered
- **WHEN** `Make it two` is asked
- **THEN** what is sent to the provider has everything sent and answered before, unchanged, and then the new question

### Requirement: What was filled in goes back to the AI
A tap on a form's button SHALL send the AI what the button names, as filled in, except on a page's form, which the box saves itself. The page SHALL first say, beside the field, what is missing or out of range. The conversation SHALL show what was sent. A form SHALL be sent once.

#### Scenario: a filled-in form goes to the AI
- **GIVEN** a form for a coffee, and an AI that then asks for `change_page_data`
- **WHEN** the person puts in `Hologram` and 11.5 and taps **Save**
- **THEN** the AI is given both with the button's name, the page's data is changed, and the conversation shows `Hologram` and 11.5 as the person's

#### Scenario: a form with something missing isn't sent
- **GIVEN** a form whose coffee's name is needed and whose grind is 0 to 50
- **WHEN** **Save** is tapped with no name and a grind of 80
- **THEN** the page says what is wrong beside each, and nothing is sent

#### Scenario: a form sent twice counts once
- **WHEN** the same form is sent twice at the same moment
- **THEN** the AI is given it once, and the second is refused with `That form was already sent.`

#### Scenario: an answer that doesn't fit the form is refused
- **WHEN** a phone sends a button the form doesn't have, a value the form didn't ask for, text over 500 characters, or a photo that isn't in this conversation
- **THEN** it is refused with 400, the AI isn't asked, and the form is still there

#### Scenario: a number field gives a number
- **GIVEN** a form with a number field holding 11, and an empty one
- **WHEN** 11.5 is typed in the first and the form is sent
- **THEN** the AI is given the number 11.5, and an empty text for the other

#### Scenario: a form isn't a Yes
- **GIVEN** a form with the button `Delete it`, and an AI that then asks for `remove_page`
- **WHEN** the button is tapped
- **THEN** the page still asks `Take the page menu off the box? It can be put back for 30 days.` with **Yes** and **No**

### Requirement: A form can wait, or be left
A form SHALL wait as long as its conversation does, and hold up no other phone. Every form SHALL have **Not now**, put there by the page. Tapping it, or asking something else, SHALL close the form with nothing done, and the AI SHALL be told so, with the next question when the box showed the form itself. What was typed SHALL still be there when the phone loads the page again.

#### Scenario: Not now closes a form
- **WHEN** **Not now** is tapped
- **THEN** the form is gone, the AI isn't asked, and it is told with the next question that the form was closed and nothing was done

#### Scenario: nothing after a form is done before it is filled in
- **GIVEN** an AI that asks in one answer for a form, then for `change_page_data`
- **WHEN** the form is sent
- **THEN** the AI is told that the second wasn't done and to ask again, and the page's data is as it was

#### Scenario: nothing after a form that is refused is done
- **GIVEN** an answer with a form the box can't show, and then a request to remove an upload
- **WHEN** the form is refused
- **THEN** the page asks nothing, the upload is still there, and the AI is told that wasn't done

#### Scenario: a form that is no longer open says so
- **GIVEN** a form left for over an hour, whose conversation has ended
- **WHEN** **Save** is tapped
- **THEN** it is refused with `That form is closed. Ask for it again.`, and the AI isn't asked

#### Scenario: a form opens at its top
- **GIVEN** a form taller than the phone's screen
- **WHEN** it comes, and the phone then reads the conversation again
- **THEN** the page goes to the form's top the first time, and stays where it is the second

#### Scenario: a form keeps what was typed
- **GIVEN** a form with `Hologram` typed in it and a photo picked
- **WHEN** the phone loads the page again
- **THEN** both are still in it

#### Scenario: a form isn't lost at the daily limit
- **GIVEN** a filled-in form, and nothing left of the day's $2.00
- **WHEN** **Save** is tapped
- **THEN** it is refused with `Not enough is left of today's $2.00. It starts again at midnight.`, and the form is still there with what was typed

### Requirement: Files wait only as long as their form
A picked file SHALL be kept where nothing serves it, and SHALL be deleted when its form is closed, when its conversation ends, when a button that doesn't send it is tapped, and when the box starts, but not while the box is saving a page's form with it. One that can't be deleted SHALL be logged, and the TV SHALL go on. A conversation SHALL NOT end for being idle while a file is on its way.

#### Scenario: picked files go with their form
- **GIVEN** a video picked in a form
- **WHEN** **Not now** is tapped, or the conversation is started again, or an hour passes
- **THEN** the video is gone from the box, and `add_uploads` with its name is refused

#### Scenario: a file taken out as it arrives is let go
- **WHEN** a file is taken out after the box has it, but before the phone is told so
- **THEN** it is gone from the box

#### Scenario: a file that can't be deleted doesn't stop the box
- **GIVEN** a file left in the folder for picked files, which the card won't delete
- **WHEN** the box starts
- **THEN** it starts, and the log says what couldn't be deleted

#### Scenario: a long video can be given up
- **WHEN** **Not now** is tapped while a video is on its way
- **THEN** the form closes, the phone stops sending, and nothing of it is on the box

#### Scenario: picked files are cleared when the box starts
- **GIVEN** a file left from before the power went
- **WHEN** the box starts
- **THEN** it is gone

#### Scenario: a long video doesn't end its conversation
- **WHEN** a video takes over an hour to arrive, and another phone uses the chat meanwhile
- **THEN** the form is still open when it has arrived
