## ADDED Requirements

### Requirement: The AI can ask with a form
The AI SHALL be able to show a form in the conversation, made only of the parts in the box's own list: words, a picture from a page the box hosts, a line, a card, rows and columns, fields for text and numbers, a switch, a choice, a slider, a photo from the phone, and buttons. The box SHALL give the page the form as an A2UI 1.0 message, and take what was filled in as one.

#### Scenario: a form is shown in the chat
- **GIVEN** an AI that asks for a form with a field `Name, top line` holding `MOCHI`, a photo and a button `Save`
- **WHEN** `Change the cafe's name` is asked
- **THEN** the conversation gives the phone an A2UI 1.0 `createSurface` message with those parts and `MOCHI`, and the AI isn't asked again until a button is tapped

#### Scenario: a form the box can't show goes back to the AI
- **WHEN** the AI asks for a form with a part the box doesn't have, a hidden field, two parts of the same name, a part that is missing or inside itself, no button, a slider with no number to start on, a picture from another website, or over 60 parts
- **THEN** the phone is shown nothing, and the AI is told which part is wrong and why

### Requirement: A form is safe to fill in
The page SHALL put everything in a form on the page as text, never as HTML, and SHALL say on every form that passwords and keys don't belong in one. A form SHALL load nothing from another website.

#### Scenario: a form's words are never HTML
- **GIVEN** a form with the label `<img src=x onerror=alert(1)>`
- **WHEN** the page draws it
- **THEN** the label is those very letters, and no picture or script is made

#### Scenario: a form shows the picture a page has now
- **GIVEN** a form with the picture `mochi-cafe/photos/decaf-1.jpg`
- **WHEN** the phone reads the conversation
- **THEN** its pass opens that picture at the chat's own address, and that address is refused without the pass

### Requirement: What was filled in goes back to the AI
A tap on a form's button SHALL send the AI what the button names, as filled in. The page SHALL first say, beside the field, what is missing or out of range. The conversation SHALL show what was sent. A form SHALL be sent once.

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
A form SHALL wait as long as its conversation does, and hold up no other phone. Every form SHALL have **Not now**, put there by the page. Tapping it, or asking something else, SHALL close the form with nothing done, and the AI SHALL be told so. What was typed SHALL still be there when the phone loads the page again.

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

### Requirement: A photo in a form goes to the box
The phone SHALL draw a picked photo afresh at 1600 pixels at most before it is sent, so nothing hidden in the file goes with it. The box SHALL take only a JPEG of at most 3 MB, at most 8 in a form, and only from a phone with a pass. It SHALL forget a photo when another is picked in its place, when its form is closed, and when the conversation ends. With the form the AI SHALL be given a name for each photo, not the photo.

#### Scenario: the AI is given a photo's name and not the photo
- **GIVEN** a form with a photo picked for the decaf
- **WHEN** it is sent
- **THEN** what goes to the AI has a name for the photo and none of its bytes, and `put_picture` with that name puts it on a page

#### Scenario: a photo the box can't take is refused
- **WHEN** a photo is sent with no pass, over 3 MB, that isn't a JPEG, or as the ninth
- **THEN** each is refused with a reason, and nothing is kept

#### Scenario: photos go with their conversation
- **GIVEN** a photo sent for a form, and another still arriving
- **WHEN** **Start again** is tapped
- **THEN** `put_picture` with the first one's name is refused, and neither is kept once the second has arrived

#### Scenario: photos go after an hour, with nobody looking
- **GIVEN** a photo picked in a form
- **WHEN** an hour passes with no phone on the chat
- **THEN** `put_picture` with its name is refused

#### Scenario: picking another photo gives back the first one's place
- **GIVEN** a form with 8 photos
- **WHEN** another is picked in place of one of them
- **THEN** it is taken, and the one before is forgotten

#### Scenario: photos picked while one is being sent all go
- **GIVEN** a form with places for two photos
- **WHEN** the second is picked while the first is still on its way to the box, and **Save** is tapped at once and again when both have arrived
- **THEN** the first tap sends nothing, and the second sends the form with both photos

### Requirement: The box keeps what was filled in out of its log
The log SHALL say that a form was shown and whether it was sent, and SHALL NOT have the form's words or what was filled in. What the tools then change is logged as for any agent.

#### Scenario: a form's answers aren't in the log
- **GIVEN** a form with `Hologram` typed in it
- **WHEN** it is sent to an AI that only answers `Thanks.`
- **THEN** the log says that a form was shown and sent, and no line has `Hologram`

## MODIFIED Requirements

### Requirement: The chat has its own page
The website SHALL serve the chat at `/chat`. With no key saved it SHALL show how to set it up, with the providers whose models have been tried with a real key; with a key, a phone that hasn't given the PIN SHALL be asked for it; otherwise it SHALL show the conversation, a box to type in, **Ask** and **Start again**.

#### Scenario: a box with no key shows how to set the chat up
- **GIVEN** a box with no key saved
- **WHEN** a phone opens `/chat` and asks how things stand
- **THEN** it is told that the chat isn't set up, and the page has the companies and models to pick from, a link to each company's page for keys, a field for a key, one for the PIN, and one for the most to spend a day, holding 2

#### Scenario: a company that hasn't been tried isn't offered
- **GIVEN** a box with adapters for Anthropic and OpenAI, of which only Anthropic's models have been tried with a real key
- **WHEN** a phone asks how things stand, and then sends a setup for OpenAI
- **THEN** only Anthropic is offered, starting on Claude Opus 5.6, and the setup is refused with `The box doesn't know that AI. Pick one from the list.`, with nothing sent to OpenAI

#### Scenario: a phone without the PIN is asked for it
- **GIVEN** a box with a key saved and the PIN 482913
- **WHEN** a phone that never gave the PIN asks how things stand
- **THEN** it is told that the PIN is needed, and nothing of any conversation or of the key

### Requirement: The box does what is asked with its own tools
The box SHALL give the AI the same tools as any agent, and one more to show a form, run those it asks for under the same rules and refusals, give back what they answer, pictures included, and show the AI's last words. While it works the page SHALL say what it is doing.

#### Scenario: a question is answered by using a tool
- **GIVEN** Christmas on the box, and an AI that asks for `play` with Christmas for 60 minutes, then says `Christmas is on until 7:00 PM.`
- **WHEN** `Play Christmas for an hour` is asked
- **THEN** Christmas is picked until 7:00 PM, and the conversation has the question and `Christmas is on until 7:00 PM.`
- **AND** the log has `Agent: play {"filters":["Christmas"],"until":60}`

#### Scenario: the AI is given the box's own tools
- **WHEN** something is asked
- **THEN** what is sent to the provider has every tool `/mcp` lists, with the same names, words and arguments

#### Scenario: a refusal by the box goes back to the AI
- **GIVEN** an AI that asks for `play` with Easter, which the box doesn't have
- **WHEN** something is asked
- **THEN** the AI is given `No filter called Easter on the box.`, marked as an error, and nothing is picked

#### Scenario: the picture of the TV shows in the chat
- **GIVEN** an AI that asks for `see_tv`
- **WHEN** `What's on the TV?` is asked
- **THEN** the AI is given the picture, and the conversation names a picture that the phone's pass opens, with how far to turn it, and that nobody without the pass can open

#### Scenario: a follow-up question remembers the one before
- **GIVEN** `Play Christmas for an hour` asked and answered
- **WHEN** `Make it two` is asked
- **THEN** what is sent to the provider has everything sent and answered before, unchanged, and then the new question

### Requirement: The page says what is sent
The setup page SHALL say, before the key is typed, that what is typed, what the box answers and pictures of the TV, of the box's photos and of the pages it hosts can be sent to the provider, that the account's owner pays for use, and that a pasted key crosses the home Wi‑Fi once without the web's encryption.

#### Scenario: the setup page says what is sent and who pays
- **WHEN** `/chat` is read
- **THEN** its setup part says that pictures of the TV, photos and the box's pages can be sent to the provider, that the provider charges for use, and that the key should have a limit of its own there
