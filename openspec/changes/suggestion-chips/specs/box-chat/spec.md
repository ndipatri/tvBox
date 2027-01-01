# Spec Delta

## ADDED Requirements

### Requirement: Only the box's own page can use the chat
The box SHALL refuse every request to the chat, those that only read too, from a page the box hosts, from another website, or by a name that isn't the box's own. So a page open on a phone can't ask, tap **Yes**, or change the setup behind the person's back.

#### Scenario: a page the box hosts can't ask
- **WHEN** a question is sent with the origin of a page the box hosts, or of another site
- **THEN** it is refused with 403, and the provider isn't asked

#### Scenario: another site's name for the box can't read the chat
- **WHEN** how things stand, or a conversation, is asked for at the host `evil.example`
- **THEN** it is refused with 403, with nothing of the setup or of any conversation

#### Scenario: a request that doesn't say which phone it is from is refused
- **GIVEN** a chat that is set up
- **WHEN** a question, a **Yes**, a new setup or a request for the conversation is sent without a phone's own number
- **THEN** each is refused with 400, and the provider isn't asked

### Requirement: The chat opens ready to ask
The website SHALL serve the chat at `/chat`. With no key saved it SHALL show how to set it up, with the providers whose models have been tried with a real key; with one, any phone on the Wi‑Fi SHALL get the conversation, a box to type in, **Ask** and **Start again**, with nothing to type first. Either way it SHALL have the link **Add photos**, which opens the easy page.

#### Scenario: a box with no key shows how to set the chat up
- **GIVEN** a box with no key saved
- **WHEN** a phone opens `/chat` and asks how things stand
- **THEN** it is told that the chat isn't set up, and the page has the companies and models to pick from, a link to each company's page for keys, a field for a key, and one for the most to spend a day, holding 2

#### Scenario: a company that hasn't been tried isn't offered
- **GIVEN** a box with adapters for Anthropic and OpenAI, of which only Anthropic's models have been tried with a real key
- **WHEN** a phone asks how things stand, and then sends a setup for OpenAI
- **THEN** only Anthropic is offered, starting on Claude Opus 5.6, and the setup is refused with `The box doesn't know that AI. Pick one from the list.`, with nothing sent to OpenAI

#### Scenario: a phone that is new to the box can ask at once
- **GIVEN** a box whose chat is set up
- **WHEN** a phone that was never there opens `/chat` and asks something
- **THEN** it is asked for nothing first, and the question is answered

#### Scenario: a guest finds the way to add photos
- **GIVEN** a box whose chat is set up, and one whose chat isn't
- **WHEN** a phone opens `/chat` on each
- **THEN** both have the link **Add photos**, which opens `/`

### Requirement: The chat is set up with a key and a limit
The box SHALL save a provider and model from its own list, a key, and a daily limit from $0.50 to $50, only once the provider has accepted the key. A refusal SHALL say why, and save nothing.

#### Scenario: a key Anthropic accepts is saved
- **GIVEN** a box with no key, and an Anthropic that accepts `sk-ant-test-1234`
- **WHEN** a phone sends Anthropic, Claude Opus 5.6, that key and $2
- **THEN** the chat is set up, any phone can ask at once, and the log says `The chat was set up.`

#### Scenario: a key Anthropic refuses isn't saved
- **GIVEN** an Anthropic that answers 401
- **WHEN** a phone sends a key and $2
- **THEN** it is refused with `Anthropic didn't accept that key. Copy it again, all of it.`, and the chat still isn't set up

#### Scenario: a key can't be checked without the internet
- **GIVEN** a box that can't reach Anthropic
- **WHEN** a phone sends a key and $2
- **THEN** it is refused with `The box can't reach Anthropic right now. Check its internet and try again.`, after 5 tries, and nothing is saved

#### Scenario: a key pasted wrong isn't sent or logged
- **WHEN** the key `sk-ant-SECRET`, a line break and `1234` are sent as one key, with $2
- **THEN** it is refused with `Anthropic didn't accept that key. Copy it again, all of it.`, nothing is sent to Anthropic, and no log line has `SECRET`

#### Scenario: a limit the box can't use is refused
- **WHEN** a key is sent with a limit of $0.10 or $51
- **THEN** each is refused with `Choose a daily limit from $0.50 to $50.`, and no provider is asked

### Requirement: Any phone can change the setup
Any phone on the Wi‑Fi SHALL be able to change the provider, the model, the key or the daily limit, or take the chat off. The key may be left out if the provider stays the same. A new provider, model or key SHALL start every conversation again. The log SHALL say that the key was changed, and a new daily limit with the one before. Taking it off SHALL be asked about first, delete the key and the suggestions, and say that the key is good until deleted at the provider.

#### Scenario: only the limit is changed
- **GIVEN** the chat set up with Anthropic
- **WHEN** a phone sends a limit of $5, and no key
- **THEN** the limit is $5, the key is as it was, and the log has `The chat's daily limit was changed from $2.00 to $5.00.`

#### Scenario: a new provider without a key is refused
- **GIVEN** the chat set up with Anthropic
- **WHEN** a phone changes to OpenAI with no key
- **THEN** it is refused with `Put in a key from OpenAI.`, and nothing is sent anywhere

#### Scenario: another key is noticed in the log
- **WHEN** a phone saves another key
- **THEN** the log has `The chat's key was changed.`, and nothing of either key

#### Scenario: taking the chat off deletes the key
- **GIVEN** the chat set up
- **WHEN** a phone takes it off
- **THEN** the key's file is gone, the chat isn't set up, and the answer has `Delete the key at Anthropic too`

#### Scenario: one stray tap doesn't take the chat off
- **GIVEN** the chat's settings open on a phone
- **WHEN** **Take the chat off this box** is tapped, and then **No**
- **THEN** the page asked `Take the chat off this box? Its key is deleted, and nobody can ask until it is set up again.`, and the chat is still set up

#### Scenario: a box that had a PIN keeps its chat
- **GIVEN** a setup saved by the version before, with a PIN and two phones' passes
- **WHEN** the box starts
- **THEN** the key, the model and the limit are as they were, a new phone can ask, and the file has nothing of the PIN or the passes

### Requirement: A page that was open meanwhile undoes nothing
The setup page of a box without a chat SHALL change nothing once there is one. **Settings** SHALL send only what was changed on it. A page whose chat was taken off SHALL say so and show how to set it up.

#### Scenario: an old page can't set the chat up over another
- **GIVEN** a chat set up with a limit of $10, and a page opened before that
- **WHEN** **Set up the chat** is tapped on that page
- **THEN** it is refused with `The chat was set up meanwhile, so nothing was changed.`, the limit is $10, and no conversation ended

#### Scenario: an old page goes to the chat that was set up meanwhile
- **GIVEN** the setup page open on a phone
- **WHEN** another phone sets the chat up, and the first one is used again
- **THEN** it shows the chat, ready to ask

#### Scenario: settings change only what was changed on the page
- **GIVEN** **Settings** open on a phone, and a limit that another phone then changed to $5
- **WHEN** the number of questions is changed to 20 and saved
- **THEN** the number is 20 and the limit is $5

#### Scenario: a page whose chat was taken off says so
- **GIVEN** the chat open on one phone and **Settings** on another
- **WHEN** a third takes the chat off, and both are used
- **THEN** both show how to set it up, and say `The chat isn't set up yet.`

## MODIFIED Requirements

### Requirement: The key never leaves the box but to its provider
The box SHALL send the key only to the address its own list has for that provider, and SHALL follow no redirect with it. No answer of the website, the pages it hosts or its tools SHALL hold the key, nor SHALL the log. Its file SHALL be readable by the box's own user only. The page SHALL show at most the key's last 4 characters.

#### Scenario: nobody can read the key back
- **GIVEN** the key `sk-ant-test-1234` saved
- **WHEN** a phone asks how things stand, and every tool that only looks is called
- **THEN** no answer and no log line has `sk-ant-test`, and the first gives only `1234`

#### Scenario: only the box's own user can read the key's file
- **WHEN** the chat is set up
- **THEN** the file that holds the key can be read and written by its owner, and by nobody else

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
- **THEN** the AI is given the picture, and the conversation names a picture that only the phone it belongs to can open, with how far to turn it

#### Scenario: a follow-up question remembers the one before
- **GIVEN** `Play Christmas for an hour` asked and answered
- **WHEN** `Make it two` is asked
- **THEN** what is sent to the provider has everything sent and answered before, unchanged, and then the new question

### Requirement: One request at a time
The box SHALL work on one request at a time, and refuse another until it is done or waits for a **Yes**. Each phone SHALL have its own conversation, which no other phone can read, and which goes when **Start again** is tapped, after an hour without a message, when the box restarts, or when it is the longest without a message of more than 50. A question SHALL be 1 to 2,000 characters.

#### Scenario: a second request waits its turn
- **GIVEN** a request being worked on
- **WHEN** another phone asks something
- **THEN** it is refused with `The box is busy with another request. Try again in a moment.`

#### Scenario: a question waiting for Yes doesn't hold up other phones
- **GIVEN** one phone's page asking about a delete, and another phone's request being worked on
- **WHEN** **Yes** is tapped, and again once the other is done
- **THEN** the first is refused as busy with nothing deleted, and the second deletes it

#### Scenario: phones don't see each other's conversations
- **GIVEN** two phones, the first having asked something
- **WHEN** the second reads its conversation
- **THEN** it is empty

#### Scenario: a phone that was locked finds its answer
- **GIVEN** a phone that asked something and went to sleep before the answer
- **WHEN** it reads its conversation afterwards
- **THEN** the answer is there

#### Scenario: a question that is empty or too long is refused
- **WHEN** a question of spaces, or of 2,001 characters, is sent
- **THEN** it is refused with `Type what you'd like first.` or `That's too long. Ask in fewer words.`, and the provider isn't asked

#### Scenario: many phones don't fill the box
- **GIVEN** 50 phones with a conversation, the quietest being worked on, and the next quietest with only a form open
- **WHEN** a 51st phone opens the chat and asks something
- **THEN** it can, the quietest of those with neither a request nor a form starts empty when it is next opened, and the rest are as they were, the form too

### Requirement: The box keeps the conversations for its owner
So the owner can look back at them, the box SHALL keep, apart from its log, what the person and the AI said, each tool used with its arguments and answer, what was tapped, what went wrong, and each request's model, time and cost. Only the box's own user SHALL be able to read it: no web address and no tool SHALL give it, but for the suggestions made from its questions. It SHALL have no picture and not the key. The chat SHALL go on when it can't be written.

#### Scenario: a conversation is kept for the owner
- **GIVEN** `Play Christmas for an hour` was done, and **No** tapped when `Delete the beach` was asked about
- **WHEN** `chat-log.js` is run on the box
- **THEN** it shows both questions, the tools used, the box's question, the `No`, the AI's answers and the cost

#### Scenario: what went wrong is kept too
- **WHEN** the provider refuses a question because the account is out of credit
- **THEN** the question, the kind of error and what the page said are kept

#### Scenario: only the box's own user can read the conversations
- **WHEN** a question has been asked, and no suggestions were made since
- **THEN** its file can be read by the box's own user only, and neither the website nor the box's log has its words

#### Scenario: the log of conversations has no key and no picture
- **WHEN** the person types a key in the chat, and the AI looks at the TV
- **THEN** what is kept has `[the key]` or `[a key]`, and `[picture]`, in their place

#### Scenario: the chat goes on when a conversation can't be kept
- **GIVEN** a card that can't be written
- **WHEN** two questions are asked
- **THEN** both are answered, and the box's log says once that the conversations couldn't be kept

### Requirement: Conversations are kept 90 days, and the page says so
The box SHALL delete a conversation after 90 days, and the oldest sooner when all of them pass 50 MB. The chat page SHALL say that they are kept, that the owner can read them, and that the suggestions everyone sees are made from what was asked.

#### Scenario: a conversation is kept 90 days
- **GIVEN** conversations from 91, 90 and 1 days ago
- **WHEN** the box starts
- **THEN** only the first is deleted

#### Scenario: the page says that conversations are kept
- **WHEN** `/chat` is read
- **THEN** both its setup and its chat say that what is said is kept for 90 days, and that suggestions are made from it

### Requirement: The page says what is sent
The setup page SHALL say, before the key is typed, that what is typed, the last questions anyone asked, what the box answers and pictures of the TV, of the box's photos and of the pages it hosts can be sent to the provider, that the account's owner pays for use, and that a pasted key crosses the home Wi‑Fi once without the web's encryption.

#### Scenario: the setup page says what is sent and who pays
- **WHEN** `/chat` is read
- **THEN** its setup part says that pictures of the TV, photos and the box's pages can be sent to the provider, that the provider charges for use, and that the key should have a limit of its own there

### Requirement: The AI can come from more than one provider
The box SHALL have a list of providers and, for each, the models that passed the box's trial, with their prices. The owner SHALL pick from it on the page. The same request SHALL do the same thing whichever is picked: the same tools, taps, limit and words. What the AI is sent SHALL be the box's own words, put into each provider's by an adapter, and adding one SHALL change nothing else about the chat.

#### Scenario: every provider does the same request the same way
- **GIVEN** in turn each provider in the list, with an AI that asks for `play` with Christmas, then for `see_uploads` with two photos, then says `Christmas is on.`
- **WHEN** `Play Christmas and show me the photos` is asked
- **THEN** each time Christmas is picked, the AI is given both photos, each after its name, the conversation is the same, and the day's sum goes up

#### Scenario: every provider is sent the same context and prompt
- **GIVEN** in turn each provider in the list
- **WHEN** `What's on the TV?` is asked
- **THEN** what is sent has the same instructions, the same tools with the same arguments, and the same words with the date and time

#### Scenario: the chat itself knows no provider
- **WHEN** `chat.js` and `chat-port.js` are read
- **THEN** neither has the name or address of any provider in the list

#### Scenario: every provider's trouble is said in the same words
- **GIVEN** in turn each provider in the list
- **WHEN** it answers, in its own way, that the key is bad, the credit is gone, the box should slow down, it is too busy, it declined, or the answer was cut short
- **THEN** the conversation says the same sentence for each, but for the provider's name

#### Scenario: every provider waits for the same tap
- **GIVEN** in turn each provider in the list, with an AI that asks for `remove_uploads` with `photos/00001-beach.jpg` and for `see_tv` in one answer
- **WHEN** **No** is tapped
- **THEN** each time the photo is still there, and the AI is given both results, in order

#### Scenario: a provider or model that isn't in the list is refused
- **WHEN** a setup is sent with a provider or a model the box doesn't list, or with an address of its own
- **THEN** it is refused with `The box doesn't know that AI. Pick one from the list.`, and nothing is sent anywhere

#### Scenario: changing the provider starts conversations again
- **GIVEN** a conversation with Anthropic
- **WHEN** a phone changes to OpenAI with its key
- **THEN** the old key is gone from the box, the conversation is empty, today's sum is as it was, and the next question goes to OpenAI only

#### Scenario: a request running when the provider changes stops
- **GIVEN** a request waiting for Anthropic's answer
- **WHEN** another phone changes to OpenAI, and then the answer comes, asking for `play`
- **THEN** its cost is counted, nothing is played, nothing of it is sent to OpenAI, and the conversations are empty

#### Scenario: a tool asked for with words the box can't read isn't run
- **GIVEN** in turn each provider in the list, with an AI that asks in one answer for `back_to_schedule` with arguments that aren't an object, and for `see_tv`
- **WHEN** something is asked
- **THEN** the first isn't run and its result is an error, the second is run, and the AI is given both, in order

#### Scenario: an answer cut short does nothing
- **GIVEN** an AI whose answer is cut short while asking for `play`
- **WHEN** something is asked
- **THEN** nothing is played, and the conversation says `That answer was cut short. Try asking for less at once.`

#### Scenario: being told to wait costs nothing
- **GIVEN** a provider that says twice that it is too busy, or a box with no internet
- **WHEN** something is asked
- **THEN** the day's sum is as it was

#### Scenario: a long wait isn't cut short
- **GIVEN** a provider that says to slow down for 60 seconds
- **WHEN** something is asked
- **THEN** it is asked once only, and the conversation says to try again in a minute

#### Scenario: an answer with no words is said so
- **GIVEN** an AI that answers with nothing after a tool has run
- **WHEN** something is asked, and then something else
- **THEN** the conversation says `The AI didn't say anything back. Look at the TV, or ask again.`, and the second question is answered

#### Scenario: the key isn't sent on to another address
- **GIVEN** a provider's address that answers with a redirect
- **WHEN** something is asked
- **THEN** every request sent had `redirect: 'manual'`, nothing goes to the other address, and the conversation says that something went wrong at the provider

#### Scenario: an answer that doesn't say what it used counts in full
- **GIVEN** a request that could cost $0.12, and an answer that doesn't say what it used
- **WHEN** it comes
- **THEN** the day's sum has gone up by $0.12

### Requirement: A form is safe to fill in
The page SHALL put everything in a form on the page as text, never as HTML, and SHALL say on every form that passwords and keys don't belong in one. A form SHALL load nothing from another website.

#### Scenario: a form's words are never HTML
- **GIVEN** a form with the label `<img src=x onerror=alert(1)>`
- **WHEN** the page draws it
- **THEN** the label is those very letters, and no picture or script is made

#### Scenario: a form shows the picture a page has now
- **GIVEN** a form with the picture `mochi-cafe/photos/decaf-1.jpg`
- **WHEN** the phone reads the conversation
- **THEN** that phone opens that picture at the chat's own address, and another phone is refused there

### Requirement: A photo in a form goes to the box
The phone SHALL draw a picked photo afresh at 1600 pixels at most before it is sent, so nothing hidden in the file goes with it. The box SHALL take only a JPEG of at most 3 MB, at most 8 in a form, and only for a form that phone has open. It SHALL forget a photo when another is picked in its place, when its form is closed, and when the conversation ends. With the form the AI SHALL be given a name for each photo, not the photo.

#### Scenario: the AI is given a photo's name and not the photo
- **GIVEN** a form with a photo picked for the decaf
- **WHEN** it is sent
- **THEN** what goes to the AI has a name for the photo and none of its bytes, and `put_picture` with that name puts it on a page

#### Scenario: a photo the box can't take is refused
- **WHEN** a photo is sent for another phone's form, over 3 MB, that isn't a JPEG, or as the ninth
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

### Requirement: Files from the chat have limits
The box SHALL refuse, before reading it, a video over 200 MB, a photo over 20 MB, a file that isn't one it can show, a file past the 20th in a form, and one that would leave less than 2 GB free. The page SHALL say that a video is too big without sending any of it. A file that stops partway SHALL leave nothing.

#### Scenario: a video over 200 MB is refused
- **WHEN** a video of 200 MB and one byte is picked, and when a phone sends one anyway
- **THEN** the page says `Too big: a video here can be at most 200 MB.` and sends nothing, and the box refuses with the same words and keeps nothing

#### Scenario: a file the chat can't take is refused
- **WHEN** a phone sends a text file, a photo that isn't one, a file for a closed form, a file for another phone's form, a 21st file, or one the card has no room for
- **THEN** each is refused with the reason, and nothing is kept

#### Scenario: a file that stops partway leaves nothing
- **WHEN** a phone stops halfway through a video
- **THEN** nothing of it is on the box, and its place in the form is free

### Requirement: The phone keeps the app
The app SHALL be sent compressed, and each of its files SHALL be asked for once and then kept by the phone, until the box has another version. An app that is open when the box gets another version SHALL take it by itself, and SHALL keep words that were typed and not asked yet.

#### Scenario: the app is kept by the phone
- **WHEN** the chat is opened for the first time, and then again
- **THEN** the first time takes under 6 MB, and the second asks for no file of the app

#### Scenario: an address of another version isn't there
- **WHEN** a file of the app is asked for under a version the box doesn't have
- **THEN** it is answered with 404, and nothing says to keep that answer

#### Scenario: an open app takes the new version
- **GIVEN** an open chat with `Play Christmas` typed and not asked, and a box that was set up again with another version of the app
- **WHEN** the phone comes back to the chat
- **THEN** the page is loaded again once, nothing has to be typed to be let in, and `Play Christmas` is still in the field

### Requirement: The app can be used without seeing it
Every button, field, tick and picture in the app SHALL have its name and state for a phone's screen reader from the start, with nothing to turn on. A new message SHALL be read out.

#### Scenario: a screen reader finds everything by name
- **WHEN** the set-up page, a new conversation with its suggestions, a conversation with a list, and a form with every part are each opened
- **THEN** every button, field, tick and picture has a role and a name there, and what is ticked, off or wrong says so

## REMOVED Requirements

### Requirement: Only a phone that gave the PIN can ask
**Reason**: The owner doesn't need a PIN: the rest of the box has none, and the QR code on the TV now opens the chat.
**Migration**: None for the person. A box that had a PIN drops it, and the phones' passes, when it starts. The daily limit, and the key's own limit at the provider, are what bound the cost. "a page the box hosts can't ask" is now under "Only the box's own page can use the chat".

### Requirement: The chat has its own page
**Reason**: No phone is asked for a PIN any more, and the page has a way to the photo page.
**Migration**: See "The chat opens ready to ask".

### Requirement: The chat is set up from the phone
**Reason**: There is no PIN to choose.
**Migration**: See "The chat is set up with a key and a limit".

### Requirement: The setup can be changed or taken off
**Reason**: There is no PIN to give, to change or to lose.
**Migration**: See "Any phone can change the setup".
