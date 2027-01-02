# Spec Delta

## ADDED Requirements

### Requirement: The box saves only a setup that works
The box SHALL save a provider and model from its own list, a key, and a daily limit from $0.50 to $50, only once the provider has accepted the key for that model. A refusal SHALL say why, and save nothing.

#### Scenario: a key can't be checked without the internet
- **GIVEN** a box that can't reach Anthropic
- **WHEN** the PIN and a key are sent
- **THEN** it is refused with `The box can't reach Anthropic right now. Check its internet and try again.`, after 5 tries, and nothing is saved

#### Scenario: a key Anthropic refuses isn't saved
- **GIVEN** an Anthropic that answers 401
- **WHEN** the PIN and a key are sent
- **THEN** it is refused with `Anthropic didn't accept that key. Copy it again, all of it.`, and the chat still isn't set up

#### Scenario: a key pasted wrong isn't sent or logged
- **WHEN** the key `sk-ant-SECRET`, a line break and `1234` are sent as one key, with the PIN
- **THEN** it is refused with `Anthropic didn't accept that key. Copy it again, all of it.`, nothing is sent to Anthropic, and no log line has `SECRET`

#### Scenario: a limit the box can't use is refused
- **WHEN** the settings are saved with the PIN and a limit of $0.10 or $51
- **THEN** each is refused with `Choose a daily limit from $0.50 to $50.`, and no provider is asked

#### Scenario: only the limit is changed
- **GIVEN** the chat set up with Anthropic and $2
- **WHEN** a limit of $5 is saved with the PIN, and no key
- **THEN** the limit is $5, the key is as it was, and the log has `The chat's daily limit was changed from $2.00 to $5.00.`

#### Scenario: a new provider without a key is refused
- **GIVEN** the chat set up with Anthropic
- **WHEN** OpenAI is saved with the PIN and no key
- **THEN** it is refused with `Put in a key from OpenAI.`, and nothing is sent anywhere

### Requirement: An update keeps the chat as set up
A box that is set up again SHALL keep its key, model, limit and number of questions, with a PIN made for it if there was none. What was saved of the PIN and passes of earlier versions in the chat's file SHALL go.

#### Scenario: a box that had a PIN keeps its chat
- **GIVEN** a setup saved by a version before, with a PIN and two phones' passes
- **WHEN** the box starts
- **THEN** the key, the model and the limit are as they were, a new phone can ask, and the chat's file has nothing of that PIN or the passes, which isn't taken for the settings

### Requirement: A page follows what another phone set up
A page whose chat was set up, or taken off, on another phone SHALL show what there is now, and SHALL say so.

#### Scenario: an old page goes to the chat that was set up meanwhile
- **GIVEN** the key screen open on a phone
- **WHEN** another phone sets the chat up, and the first one is used again
- **THEN** it shows the chat, ready to ask

#### Scenario: a page whose chat was taken off says so
- **GIVEN** the chat open on one phone and the settings' form on another
- **WHEN** a third takes the chat off, and both are used
- **THEN** both show the key screen, and say `The chat isn't set up yet.`

## MODIFIED Requirements

### Requirement: The chat opens ready to ask
The website SHALL serve the chat at `/chat`. With no key that works it SHALL show the key screen, for the providers whose models have been tried with a real key; with one, any phone on the Wi‑Fi SHALL get the conversation, a box to type in, **Ask** and **Start again**, with nothing to type first. Either way it SHALL have the link **Add photos**, which opens the easy page.

#### Scenario: a box with no key shows how to set the chat up
- **GIVEN** a box with no key saved
- **WHEN** a phone opens `/chat` and asks how things stand
- **THEN** it is told that the chat isn't set up, and the page has a link to the company's page for keys, a field for the PIN and one for a key, and no model, limit or number to set

#### Scenario: a company that hasn't been tried isn't offered
- **GIVEN** a box with adapters for Anthropic and OpenAI, of which only Anthropic's models have been tried with a real key
- **WHEN** a phone asks how things stand, and then sends the PIN and a key for OpenAI
- **THEN** only Anthropic is offered, and it is refused with `The box doesn't know that AI. Pick one from the list.`, with nothing sent to OpenAI

#### Scenario: a phone that is new to the box can ask at once
- **GIVEN** a box whose chat is set up
- **WHEN** a phone that was never there opens `/chat` and asks something
- **THEN** it is asked for nothing first, and the question is answered

#### Scenario: a guest finds the way to add photos
- **GIVEN** a box whose chat is set up, and one whose chat isn't
- **WHEN** a phone opens `/chat` on each
- **THEN** both have the link **Add photos**, which opens `/`

### Requirement: The box does what is asked with its own tools
The box SHALL give the AI the same tools as any agent, and five more, to show a form, to show a list, to have a video chosen, to show the form of a page and to show the chat's settings, run those it asks for under the same rules and refusals, give back what they answer, pictures included, and show the AI's last words. While it works the page SHALL say what it is doing.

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

### Requirement: The box keeps the conversations for its owner
So the owner can look back at them, the box SHALL keep, apart from its log, what the person and the AI said, each tool used with its arguments and answer, what was tapped, what went wrong, and each request's model, time and cost. Only the box's own user SHALL be able to read it: no web address and no tool SHALL give it, but for the suggestions made from its questions. It SHALL have no picture, and neither the key nor the PIN. The chat SHALL go on when it can't be written.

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

### Requirement: The page says what is sent
The key screen SHALL say, before the key is typed, that what is typed, the last questions anyone asked, what the box answers and pictures of the TV, of the box's photos and of the pages it hosts can be sent to the provider, that the account's owner pays for use, and that a pasted key crosses the home Wi‑Fi once without the web's encryption.

#### Scenario: the setup page says what is sent and who pays
- **WHEN** `/chat` is read
- **THEN** its key screen says that pictures of the TV, photos and the box's pages can be sent to the provider, that the provider charges for use, and that the key should have a limit of its own there

### Requirement: The AI can come from more than one provider
The box SHALL have a list of providers and, for each, the models that passed the box's trial, with their prices. The owner SHALL pick from it in the chat's settings, and a provider for the first key on the key screen when there is more than one. The same request SHALL do the same thing whichever is picked: the same tools, taps, limit and words. What the AI is sent SHALL be the box's own words, put into each provider's by an adapter, and adding one SHALL change nothing else about the chat.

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
- **THEN** the conversation, or for the bad key the key screen, says the same sentence for each, but for the provider's name

#### Scenario: every provider waits for the same tap
- **GIVEN** in turn each provider in the list, with an AI that asks for `remove_uploads` with `photos/00001-beach.jpg` and for `see_tv` in one answer
- **WHEN** **No** is tapped
- **THEN** each time the photo is still there, and the AI is given both results, in order

#### Scenario: a provider or model that isn't in the list is refused
- **WHEN** a key is sent with a provider the box doesn't list, or with an address of its own, and the settings with a model it doesn't list
- **THEN** the first two are refused with `The box doesn't know that AI. Pick one from the list.` and the last with `Model: Pick from the list.`, and nothing is sent anywhere

#### Scenario: changing the provider starts conversations again
- **GIVEN** a conversation with Anthropic
- **WHEN** a phone changes to OpenAI in the settings, with its key and the PIN
- **THEN** the old key is gone from the box, the conversation is empty, today's sum is as it was, and the next question goes to OpenAI only

#### Scenario: a request running when the provider changes stops
- **GIVEN** a request waiting for Anthropic's answer
- **WHEN** another phone saves OpenAI in the settings, and then the answer comes, asking for `play`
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
The page SHALL put everything in a form on the page as text, never as HTML, and SHALL say on every form that the AI made that passwords, keys and the PIN don't belong in one. A form SHALL load nothing from another website.

#### Scenario: a form's words are never HTML
- **GIVEN** a form with the label `<img src=x onerror=alert(1)>`
- **WHEN** the page draws it
- **THEN** the label is those very letters, and no picture or script is made

#### Scenario: a form shows the picture a page has now
- **GIVEN** a form with the picture `mochi-cafe/photos/decaf-1.jpg`
- **WHEN** the phone reads the conversation
- **THEN** that phone opens that picture at the chat's own address, and another phone is refused there

### Requirement: The chat says plainly what went wrong
When the provider can't be reached or refuses, the conversation SHALL say why in plain words (for a key that is refused, the key screen), the same for every provider but for its name, and the log SHALL have the kind of error. The TV and the rest of the website SHALL go on as before, and what the tools already did SHALL stay done. A request that never left the box SHALL be tried 5 times at most, and not again once a minute has passed. A question that got no answer SHALL go with the next one.

#### Scenario: the chat says why it can't answer
- **WHEN** something is asked and Anthropic can't be reached, or answers 401, 402, 429 or 529
- **THEN** the page says `The box can't reach Anthropic right now. The TV keeps playing.`, `Anthropic no longer accepts the box's key.` on the key screen, `The Anthropic account is out of credit, or at its own limit. Look there.`, `Anthropic is asking the box to slow down. Try again in a minute.` or `Anthropic is too busy right now. Try again in a minute.`

#### Scenario: any other trouble is said too
- **WHEN** something is asked and Anthropic answers 500, or 404
- **THEN** the conversation says `Something went wrong at Anthropic. Try again in a minute.`, or `The chat needs an update: Anthropic didn't take the request.`

#### Scenario: a kept connection the company has closed isn't used
- **GIVEN** a server that closes each connection the moment it is used a second time
- **WHEN** six requests are sent to it, one after another
- **THEN** all six are answered

#### Scenario: only a request that was never sent is tried again
- **WHEN** the provider's name can't be looked up, or no connection opens, and then it answers
- **THEN** the request is sent again after 2 seconds, and answered
- **AND** there is no second try when the connection was lost after it opened, or the other end couldn't show it is the provider

#### Scenario: a short dropout is waited out
- **GIVEN** a name lookup that fails 4 times
- **WHEN** something is asked
- **THEN** the box tries again after 2, 4, 8 and 15 seconds, the page says `Can't reach Anthropic. Trying again…` meanwhile, and the question is answered

#### Scenario: a long dropout is given up after a minute
- **GIVEN** a name lookup that takes 25 seconds to fail each time
- **WHEN** something is asked
- **THEN** it is tried 3 times, and the conversation says that the box can't reach Anthropic

#### Scenario: Start again stops the tries
- **GIVEN** a question that is being tried again
- **WHEN** the person taps **Start again**
- **THEN** nothing more is sent for it

#### Scenario: a question that failed goes with the next one
- **GIVEN** `Show the Mochi video`, and then `Try again`, that both got no answer
- **WHEN** `And now?` is asked
- **THEN** the AI gets all three in order as one turn, told that the first two got no answer, and aren't to be done unless the last one asks for it
- **AND** once it has answered, they aren't sent a second time

#### Scenario: a question the AI won't answer isn't kept
- **GIVEN** a question that the AI declined, or whose answer was cut short
- **WHEN** another question is asked
- **THEN** the first one isn't sent with it

#### Scenario: trouble after a change says it may be done
- **GIVEN** an AI that has played something, and then can't be reached
- **WHEN** the conversation says so
- **THEN** it goes on with `What you asked for may already be done, so look at the TV before asking again.`, but not when the box had only looked, or refused the change

#### Scenario: an answer the AI declines to give is said so
- **GIVEN** an AI that declines to answer
- **WHEN** something is asked
- **THEN** the conversation says `The AI wouldn't answer that one.`, and none of the tools it asked for in that answer is run

#### Scenario: the conversation goes on after trouble
- **GIVEN** a question that ended in a refusal, in an answer cut short, at 15 answers, or with no internet after a tool had run
- **WHEN** another question is asked
- **THEN** what is sent has no empty answer, a result for every tool asked for, and everything before the trouble unchanged, and it is answered

#### Scenario: a conversation the provider won't take is started again
- **GIVEN** a provider that answers 400 or 413 to a conversation
- **WHEN** the phone reads it
- **THEN** it says `This conversation can't go on. Tap Start again.`

#### Scenario: the TV keeps playing while the chat waits
- **GIVEN** Anthropic as the provider, never answering
- **WHEN** something is asked, and the visitor page is opened
- **THEN** the visitor page is answered at once, and after 2 minutes, with no second try, the conversation says the box can't reach Anthropic

#### Scenario: a tool that never ends doesn't hold up the chat
- **GIVEN** a box whose `see_tv` never ends
- **WHEN** something is asked that needs it
- **THEN** after 90 seconds the AI is told that it took too long, and other phones can ask

### Requirement: A form can wait, or be left
A form SHALL wait as long as its conversation does, and hold up no other phone. Every form SHALL have **Not now**, put there by the page. Tapping it, or asking something else, SHALL close the form with nothing done, and the AI SHALL be told so, with the next question when the box showed the form itself. What was typed SHALL still be there when the phone loads the page again, but for a secret.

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

## REMOVED Requirements

### Requirement: The chat is set up with a key and a limit
**Reason**: The first setup asks for the PIN and a key only, and the rest is set in the chat.
**Migration**: See "The box saves only a setup that works", and "The key screen asks for a PIN and a key" in `chat-settings`.

### Requirement: Any phone can change the setup
**Reason**: Changing it, and taking the chat off, needs the PIN, and is done by a tool.
**Migration**: The owner finds the PIN on the box. See `chat-settings`.

### Requirement: A page that was open meanwhile undoes nothing
**Reason**: There is no page of settings any more.
**Migration**: See "A page follows what another phone set up" here, and "The box saves the settings' form itself" and "The key screen asks for a PIN and a key" in `chat-settings`.
