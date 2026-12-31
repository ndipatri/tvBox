# box-chat Specification

## Purpose
Lets the owner ask the box for things in plain words from a phone on the same Wi‑Fi, with no computer: the box passes the words to an AI, does what it asks for with the box's own tools, keeps to a daily spending limit, and deletes and replaces nothing without a tap from the person.

## Requirements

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

### Requirement: No other page can show the chat inside itself
The chat page SHALL refuse to be shown in a frame, by a page the box hosts too, so nobody can be led to tap **Yes** or **Ask** without seeing it.

#### Scenario: the chat can't be shown in a frame
- **WHEN** `/chat` is opened
- **THEN** its headers are `X-Frame-Options: DENY` and a content security policy with `frame-ancestors 'none'`

### Requirement: The chat is set up from the phone
The box SHALL save a provider and model from its own list, a key, a PIN of 6 to 12 digits, and a daily limit from $0.50 to $50, only once the provider has accepted the key. The phone that sends them SHALL need no PIN afterwards. A refusal SHALL say why, and save nothing.

#### Scenario: a key Anthropic accepts is saved
- **GIVEN** a box with no key, and an Anthropic that accepts `sk-ant-test-1234`
- **WHEN** a phone sends Anthropic, Claude Opus 5.6, that key, the PIN 482913 and $2
- **THEN** the chat is set up, that phone can ask at once, and the log says `The chat was set up.`

#### Scenario: a key Anthropic refuses isn't saved
- **GIVEN** an Anthropic that answers 401
- **WHEN** a phone sends a key, a PIN and $2
- **THEN** it is refused with `Anthropic didn't accept that key. Copy it again, all of it.`, and the chat still isn't set up

#### Scenario: a key can't be checked without the internet
- **GIVEN** a box that can't reach Anthropic
- **WHEN** a phone sends a key, a PIN and $2
- **THEN** it is refused with `The box can't reach Anthropic right now. Check its internet and try again.`, after 5 tries, and nothing is saved

#### Scenario: a key pasted wrong isn't sent or logged
- **WHEN** the key `sk-ant-SECRET`, a line break and `1234` are sent as one key, with a PIN and $2
- **THEN** it is refused with `Anthropic didn't accept that key. Copy it again, all of it.`, nothing is sent to Anthropic, and no log line has `SECRET`

#### Scenario: a PIN or a limit the box can't use is refused
- **WHEN** a key is sent with the PIN `1234`, or with the PIN `48291a`, or with a limit of $0.10 or $51
- **THEN** each is refused with `Choose a PIN of 6 to 12 digits.` or `Choose a daily limit from $0.50 to $50.`, and no provider is asked

### Requirement: The key never leaves the box but to its provider
The box SHALL send the key only to the address its own list has for that provider, and SHALL follow no redirect with it. No answer of the website, the pages it hosts or its tools SHALL hold the key, nor SHALL the log. Its file SHALL be readable by the box's own user only. The page SHALL show at most the key's last 4 characters, and only to a phone that gave the PIN.

#### Scenario: nobody can read the key back
- **GIVEN** the key `sk-ant-test-1234` saved
- **WHEN** a phone that gave the PIN asks how things stand, and every tool that only looks is called
- **THEN** no answer and no log line has `sk-ant-test`, and the first gives only `1234`

#### Scenario: only the box's own user can read the key's file
- **WHEN** the chat is set up
- **THEN** the file that holds the key can be read and written by its owner, and by nobody else

### Requirement: Only a phone that gave the PIN can ask
Asking, reading a conversation, answering **Yes** or **No**, and changing the setup SHALL need a pass, which the box gives a phone for the right PIN. After 5 wrong PINs in a row, from any phones, the box SHALL take no PIN for 10 minutes.

#### Scenario: the right PIN lets a phone ask
- **GIVEN** the PIN 482913
- **WHEN** a second phone sends 482913
- **THEN** it gets a pass, and can ask

#### Scenario: a phone without a pass is refused
- **WHEN** a question, a **Yes**, a new key or a request for the conversation is sent with no pass, or with one the box didn't give
- **THEN** each is refused with 403, and the provider isn't asked

#### Scenario: guessing the PIN is stopped
- **GIVEN** 5 wrong PINs in a row
- **WHEN** the right one is sent, and again 10 minutes later
- **THEN** the first is refused with `Too many wrong PINs. Try again in 10 minutes.`, and the second gets a pass

#### Scenario: many guesses at once count one by one
- **WHEN** 50 wrong PINs are sent at the same moment, some to change the setup
- **THEN** 5 are found wrong, and the other 45 are refused without being looked at

#### Scenario: a page the box hosts can't ask
- **WHEN** a question is sent with a good pass and the origin of a page the box hosts, or of another site
- **THEN** it is refused with 403

### Requirement: The setup can be changed or taken off
A phone with a pass that sends the PIN again SHALL be able to change the provider, the model, the key, the PIN or the daily limit, or take the chat off. The key may be left out if the provider stays the same. Changing the PIN SHALL end every other phone's pass and what it was doing. A new provider, model or key SHALL start every conversation again. Taking it off SHALL delete the key, the PIN and every pass, and say that the key is good until deleted at the provider.

#### Scenario: only the limit is changed
- **GIVEN** the chat set up with Anthropic
- **WHEN** a phone with a pass sends the right PIN and a limit of $5, and no key
- **THEN** the limit is $5, and the key is as it was

#### Scenario: a new provider without a key is refused
- **GIVEN** the chat set up with Anthropic
- **WHEN** a phone with a pass changes to OpenAI with the right PIN and no key
- **THEN** it is refused with `Put in a key from OpenAI.`, and nothing is sent anywhere

#### Scenario: a new PIN ends the other phones' passes
- **GIVEN** two phones with passes
- **WHEN** the first changes the PIN
- **THEN** the first can still ask, and the second is asked for the PIN

#### Scenario: a phone that loses its pass deletes nothing more
- **GIVEN** the second phone's page asking about `photos/00001-beach.jpg`
- **WHEN** the first changes the PIN, and the second taps **Yes**
- **THEN** it is refused with 403, and the photo is still there

#### Scenario: taking the chat off deletes the key
- **GIVEN** the chat set up
- **WHEN** a phone with a pass takes it off with the right PIN
- **THEN** the key's file is gone, the chat isn't set up, and the answer has `Delete the key at Anthropic too`

### Requirement: The box does what is asked with its own tools
The box SHALL give the AI the same tools as any agent, and two more, to show a form and to show a list, run those it asks for under the same rules and refusals, give back what they answer, pictures included, and show the AI's last words. While it works the page SHALL say what it is doing.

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

### Requirement: Nothing is deleted or replaced without a tap
When the AI asks to delete something, to replace a playlist the box has, or to put a website that isn't the box's own in a playlist, the box SHALL first ask on the page, naming in its own words what it found on the box and what would happen, and SHALL do it only after **Yes**. **No**, another question, a tap on a list, 10 minutes without an answer, or a restart SHALL change nothing. One **Yes** SHALL cover one thing, once.

#### Scenario: a delete waits for Yes
- **GIVEN** `photos/00001-beach.jpg`, and an AI that asks for `remove_uploads` with it
- **WHEN** `Delete the beach photo` is asked
- **THEN** the page shows `Delete beach.jpg? This can't be undone.` with the photo, **Yes** and **No**, and it is still there
- **AND** after **Yes** it is gone

#### Scenario: No deletes nothing
- **GIVEN** the page asking about `photos/00001-beach.jpg`
- **WHEN** **No** is tapped
- **THEN** the photo is still there, and the AI is told that the person said no

#### Scenario: a question left unanswered deletes nothing
- **GIVEN** the page asking about `photos/00001-beach.jpg`
- **WHEN** 10 minutes pass and **Yes** is tapped, or another question is asked first
- **THEN** the photo is still there, and the late **Yes** sends nothing to the provider

#### Scenario: each delete in one answer is asked about
- **GIVEN** an AI that asks in one answer to delete `photos/00001-beach.jpg`, then the playlist `Family`, then for `see_tv`
- **WHEN** the first is answered **Yes** and the second **No**
- **THEN** they are asked about one after the other, only the photo goes, and the AI is then given the three results together, in order

#### Scenario: Yes tapped twice counts once
- **GIVEN** the page asking about `photos/00001-beach.jpg`
- **WHEN** **Yes** is sent twice at the same moment
- **THEN** the photo is deleted once, and the second is refused with `That was already answered.`

#### Scenario: a double tap on Yes answers only one question
- **GIVEN** an AI that asks in one answer to delete two photos, and the page showing the first
- **WHEN** **Yes** is tapped twice quickly
- **THEN** only the first photo goes, and the page's buttons take no tap for the second until it has shown for about a second

#### Scenario: nobody is asked about something that isn't there
- **GIVEN** an AI that asks to delete `photos/00009-gone.jpg`, which the box doesn't have
- **WHEN** something is asked
- **THEN** the page asks nothing, the AI is told that it isn't there, and the tool isn't run

#### Scenario: a new website waits for Yes
- **GIVEN** an AI that asks for `save_playlist` with a new playlist showing `https://example.com/?q=hello`
- **WHEN** something is asked
- **THEN** the page shows `Show this website on the TV? https://example.com/?q=hello`, and no playlist is saved until **Yes**

#### Scenario: a page taken off is said to be kept a while
- **GIVEN** the page `menu` on the box, and an AI that asks for `remove_page` with it
- **WHEN** something is asked
- **THEN** the page shows `Take the page menu off the box? It can be put back for 30 days.`

#### Scenario: Yes works at the daily limit
- **GIVEN** the page asking about `photos/00001-beach.jpg`, and nothing left of the day's limit
- **WHEN** **Yes** is tapped
- **THEN** the photo is deleted, and the conversation says `Done. Not enough is left of today's $2.00 to say more.`

### Requirement: The question about a playlist says what would change
Before a playlist the box has is replaced, the question SHALL say what would change: its name, what it plays, or when. A playlist saved as it is SHALL ask nothing. **Yes** SHALL change only what the question said.

#### Scenario: replacing a playlist waits for Yes
- **GIVEN** the playlist `Family`, and an AI that asks for `save_playlist` with other times for it
- **WHEN** something is asked
- **THEN** the page shows `Change when the playlist Family plays?`, and it is as it was until **Yes**
- **AND** a playlist the box doesn't have yet is saved without asking

#### Scenario: renaming a playlist waits for Yes
- **GIVEN** the playlist `Family`, and an AI that asks for `save_playlist` with it named `Kin`
- **WHEN** something is asked
- **THEN** the page shows `Rename the playlist Family to Kin?`, and it is `Family` until **Yes**

#### Scenario: the question says what would change
- **GIVEN** the playlist `Family`, and an AI that asks for `save_playlist` with other photos and other times for it
- **WHEN** something is asked
- **THEN** the page shows `Change what the playlist Family plays, and when?`
- **AND** with a new name `Kin` and other times, it shows `Rename the playlist Family to Kin, and change when it plays?`

#### Scenario: saving a playlist as it is asks nothing
- **GIVEN** the playlist `Family`, and an AI that asks for `save_playlist` with the same name, photos and times, or with less said of it
- **WHEN** something is asked
- **THEN** the page asks nothing, and the playlist is as it was

#### Scenario: changing which new photos join is asked about
- **GIVEN** the playlist `Ours`, which every new photo joins, and an AI that asks for `save_playlist` so that they don't, or only those after another number
- **WHEN** something is asked
- **THEN** the page shows `Change what the playlist Ours plays?`

#### Scenario: a Yes changes only what the question said
- **GIVEN** the question `Change when the playlist Family plays?`, for a save that also names the photos in it
- **WHEN** a photo is put in Family on another phone, and then **Yes** is tapped
- **THEN** the times are changed, and the photo is still in Family

#### Scenario: putting GitHub's version back waits for Yes
- **GIVEN** the GitHub playlist `Christmas`, changed on this box, and an AI that asks for `save_playlist` with `use_github`
- **WHEN** something is asked
- **THEN** the page shows `Put the playlist Christmas back as GitHub has it? This box's own changes to it would go.`, and it is as it was until **Yes**

### Requirement: The chat keeps to a daily limit
The box SHALL add up what each answer cost, at the prices in its list, by its own date, and keep the sum through a restart. Before each request it SHALL set aside the most it could cost, and SHALL NOT send one that might pass the day's limit. A request whose cost never came back SHALL count in full. The page SHALL show the sum and the limit.

#### Scenario: the day's cost is added up
- **GIVEN** a model at $4 a million tokens in, $5 a million kept for reuse, $0.20 a million reused and $20 a million out
- **WHEN** an answer used 1,000 in, 6,000 kept, 10,000 reused and 500 out
- **THEN** the day's sum is $0.046

#### Scenario: the chat stops at the daily limit
- **GIVEN** a limit of $2, and $2.01 spent on Monday, December 21, 2026
- **WHEN** something is asked that evening, and again on Tuesday
- **THEN** the first is refused with `Not enough is left of today's $2.00. It starts again at midnight.` and the provider isn't asked, and the second is asked

#### Scenario: a restart doesn't forget what was spent
- **GIVEN** a limit of $2, and $2.01 spent today
- **WHEN** the box restarts and something is asked
- **THEN** it is refused as at the limit

#### Scenario: a request that might pass the limit isn't sent
- **GIVEN** a limit of $2, $1.99 spent today, and a request that could cost $0.12
- **WHEN** it is asked
- **THEN** it is refused as at the limit

#### Scenario: a first question counts the tools it sends
- **GIVEN** a conversation with nothing in it yet
- **WHEN** the most its first request could cost is worked out
- **THEN** the tools and the box's instructions are in it, not only the question

#### Scenario: a request with no answer counts in full
- **GIVEN** a request that could cost $0.12, and a provider that never answers
- **WHEN** it is given up
- **THEN** the day's sum has gone up by $0.12

#### Scenario: nothing is spent when the sum can't be saved
- **GIVEN** a box whose card can't be written
- **WHEN** something is asked
- **THEN** it is refused with `Something went wrong on the box.`, and the provider isn't asked

#### Scenario: nothing is spent before the box knows the date
- **GIVEN** a box just started, whose clock isn't set yet
- **WHEN** something is asked
- **THEN** it is refused with `The box doesn't know the date yet. Try again in a minute.`

#### Scenario: an AI that goes round and round is stopped
- **GIVEN** an AI that asks for `read_log` every time
- **WHEN** something is asked
- **THEN** after 15 answers from the AI the box stops, and the conversation says `That took too many steps, so I stopped. Try asking for less at once.`

### Requirement: The chat says plainly what went wrong
When the provider can't be reached or refuses, the conversation SHALL say why in plain words, the same for every provider but for its name, and the log SHALL have the kind of error. The TV and the rest of the website SHALL go on as before, and what the tools already did SHALL stay done. A request that never left the box SHALL be tried 5 times at most, and not again once a minute has passed. A question that got no answer SHALL go with the next one.

#### Scenario: the chat says why it can't answer
- **WHEN** something is asked and Anthropic can't be reached, or answers 401, 402, 429 or 529
- **THEN** the conversation says `The box can't reach Anthropic right now. The TV keeps playing.`, `Anthropic no longer accepts the key. Put in a new one.`, `The Anthropic account is out of credit, or at its own limit. Look there.`, `Anthropic is asking the box to slow down. Try again in a minute.` or `Anthropic is too busy right now. Try again in a minute.`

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

### Requirement: One request at a time
The box SHALL work on one request at a time, and refuse another until it is done or waits for a **Yes**. Each phone SHALL have its own conversation, which goes when **Start again** is tapped, after an hour without a message, or when the box restarts. A question SHALL be 1 to 2,000 characters.

#### Scenario: a second request waits its turn
- **GIVEN** a request being worked on
- **WHEN** another phone with a pass asks something
- **THEN** it is refused with `The box is busy with another request. Try again in a moment.`

#### Scenario: a question waiting for Yes doesn't hold up other phones
- **GIVEN** one phone's page asking about a delete, and another phone's request being worked on
- **WHEN** **Yes** is tapped, and again once the other is done
- **THEN** the first is refused as busy with nothing deleted, and the second deletes it

#### Scenario: phones don't see each other's conversations
- **GIVEN** two phones with passes, and the first having asked something
- **WHEN** the second reads its conversation
- **THEN** it is empty

#### Scenario: a phone that was locked finds its answer
- **GIVEN** a phone that asked something and went to sleep before the answer
- **WHEN** it reads its conversation afterwards
- **THEN** the answer is there

#### Scenario: a question that is empty or too long is refused
- **WHEN** a question of spaces, or of 2,001 characters, is sent
- **THEN** it is refused with `Type what you'd like first.` or `That's too long. Ask in fewer words.`, and the provider isn't asked

### Requirement: The page says what is sent
The setup page SHALL say, before the key is typed, that what is typed, what the box answers and pictures of the TV, of the box's photos and of the pages it hosts can be sent to the provider, that the account's owner pays for use, and that a pasted key crosses the home Wi‑Fi once without the web's encryption.

#### Scenario: the setup page says what is sent and who pays
- **WHEN** `/chat` is read
- **THEN** its setup part says that pictures of the TV, photos and the box's pages can be sent to the provider, that the provider charges for use, and that the key should have a limit of its own there

### Requirement: What the chat spends is in the log
After each request the log SHALL say how many answers it took and about what it cost, and SHALL NOT have the question or the AI's words. What its tools change is logged with its arguments, as for any agent.

#### Scenario: a request's cost is logged
- **GIVEN** `Play Christmas for an hour` asked, answered in 2 answers that cost $0.031
- **WHEN** it is done
- **THEN** the log has `Chat: 2 answers, about $0.03 ($0.03 today)`, and no line has `for an hour`

### Requirement: The box keeps the conversations for its owner
So the owner can look back at them, the box SHALL keep, apart from its log, what the person and the AI said, each tool used with its arguments and answer, what was tapped, what went wrong, and each request's model, time and cost. Only the box's own user SHALL be able to read it: no web address and no tool SHALL give it. It SHALL have no picture and not the key. The chat SHALL go on when it can't be written.

#### Scenario: a conversation is kept for the owner
- **GIVEN** `Play Christmas for an hour` was done, and **No** tapped when `Delete the beach` was asked about
- **WHEN** `chat-log.js` is run on the box
- **THEN** it shows both questions, the tools used, the box's question, the `No`, the AI's answers and the cost

#### Scenario: what went wrong is kept too
- **WHEN** the provider refuses a question because the account is out of credit
- **THEN** the question, the kind of error and what the page said are kept

#### Scenario: only the box's own user can read the conversations
- **WHEN** a question has been asked
- **THEN** its file can be read by the box's own user only, and neither the website nor the box's log has its words

#### Scenario: the log of conversations has no key and no picture
- **WHEN** the person types a key in the chat, and the AI looks at the TV
- **THEN** what is kept has `[the key]` or `[a key]`, and `[picture]`, in their place

#### Scenario: the chat goes on when a conversation can't be kept
- **GIVEN** a card that can't be written
- **WHEN** two questions are asked
- **THEN** both are answered, and the box's log says once that the conversations couldn't be kept

### Requirement: Conversations are kept 90 days, and the page says so
The box SHALL delete a conversation after 90 days, and the oldest sooner when all of them pass 50 MB. The chat page SHALL say that they are kept and that the owner can read them.

#### Scenario: a conversation is kept 90 days
- **GIVEN** conversations from 91, 90 and 1 days ago
- **WHEN** the box starts
- **THEN** only the first is deleted

#### Scenario: the page says that conversations are kept
- **WHEN** `/chat` is read
- **THEN** both its setup and its chat say that what is said is kept for 90 days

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
- **WHEN** a phone with a pass changes to OpenAI with the right PIN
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

### Requirement: The chat can be kept as an app
The chat page SHALL link to a web app manifest and icons that the box serves, so a phone can keep it on its Home Screen and open it without the browser's bars. Its name SHALL have the box's own name. Opened when the box can't be reached, it SHALL try again when it is next opened.

#### Scenario: a phone can keep the chat as an app
- **GIVEN** a box named `tvbox2`
- **WHEN** a phone opens `/chat`, and reads the manifest and icons it links to
- **THEN** the app is named `Ask tvbox2`, opens `/chat` as `standalone`, and each icon is a PNG of the size it says

#### Scenario: the chat opened out of reach tries again when it is opened next
- **GIVEN** the page, open where the box can't be reached, saying `Can't reach the box. Is this phone on the home Wi-Fi?`
- **WHEN** the phone is back at home and the page is opened again
- **THEN** it asks the box how things stand, and goes on as usual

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

### Requirement: A form can take photos and videos
A form SHALL be able to have a field for photos and videos from the phone, several at once. The AI SHALL be given a name for each and whether it is a photo or a video, and not the files. The page SHALL redraw a photo, at most 1920 pixels on a side, before it is sent, so nothing hidden in the phone's file goes along, and SHALL send a video as it is.

#### Scenario: photos and videos picked in a form go to the AI by name
- **GIVEN** a form with a field for photos and videos
- **WHEN** two photos and a video are picked and **Save** is tapped
- **THEN** the AI is given three names, each said to be a photo or a video, and none of their bytes

#### Scenario: a picked photo is sent at the TV's size
- **WHEN** a photo of 4000 by 3000 is picked in a field for photos and videos
- **THEN** what is sent is a new JPEG of 1920 by 1440

#### Scenario: the page says which files won't show
- **GIVEN** a TV that faces portrait
- **WHEN** a landscape photo and a portrait one are picked
- **THEN** the page says beside the first that it won't show while the TV is that way, and nothing beside the second

#### Scenario: a picked file can be taken out
- **GIVEN** two photos picked in a form
- **WHEN** the first is taken out and **Save** is tapped
- **THEN** the AI is given only the second, and the first is gone from the box

#### Scenario: picked files are still there after a reload
- **GIVEN** two photos picked in a form
- **WHEN** the phone loads the page again
- **THEN** both are listed, and **Save** sends both

#### Scenario: picked files are listed when the phone forgot them
- **GIVEN** two photos picked in a form
- **WHEN** the phone closes the page for good, and opens the chat again
- **THEN** both are listed, and can be taken out

### Requirement: Files from the chat have limits
The box SHALL refuse, before reading it, a video over 200 MB, a photo over 20 MB, a file that isn't one it can show, a file past the 20th in a form, and one that would leave less than 2 GB free. The page SHALL say that a video is too big without sending any of it. A file that stops partway SHALL leave nothing.

#### Scenario: a video over 200 MB is refused
- **WHEN** a video of 200 MB and one byte is picked, and when a phone sends one anyway
- **THEN** the page says `Too big: a video here can be at most 200 MB.` and sends nothing, and the box refuses with the same words and keeps nothing

#### Scenario: a file the chat can't take is refused
- **WHEN** a phone sends a text file, a photo that isn't one, a file for a closed form, a file with no pass, a 21st file, or one the card has no room for
- **THEN** each is refused with the reason, and nothing is kept

#### Scenario: a file that stops partway leaves nothing
- **WHEN** a phone stops halfway through a video
- **THEN** nothing of it is on the box, and its place in the form is free

### Requirement: Files wait only as long as their form
A picked file SHALL be kept where nothing serves it, and SHALL be deleted when its form is closed, when its conversation ends, when a button that doesn't send it is tapped, and when the box starts. One that can't be deleted SHALL be logged, and the TV SHALL go on. A conversation SHALL NOT end for being idle while a file is on its way.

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

### Requirement: The chat knows the old word
The chat's AI SHALL be told that a person who says filter means a playlist, and to say playlist itself.

#### Scenario: a person says filter in the chat
- **WHEN** a person asks the chat for a filter
- **THEN** the AI has been told that filter is the old word for a playlist

### Requirement: The AI can show a list
The AI SHALL be able to show a list in the conversation: a title, whether it is of playlists, photos and videos, pages or something else, and 1 to 30 items, each with a name, and if it likes up to two lines about it and a short note. An item of the first three SHALL be one the box has. The box SHALL give the page the list as an A2UI 1.0 message made with A2UI's `List`. The list SHALL say when it was made, and SHALL end the answer, with no more asked of the AI.

#### Scenario: a list is shown in the chat
- **GIVEN** an AI that asks for a list `Playlists` with `Family`, noted `Playing now`, and `Christmas`
- **WHEN** `Show me all playlists` is asked at 6:00 PM
- **THEN** the conversation gives the phone an A2UI 1.0 `createSurface` message with a `List` of both, and `As of 6:00 PM`
- **AND** the AI was asked once

#### Scenario: a follow-up question knows the list
- **GIVEN** a list with `Family` and `Christmas` shown
- **WHEN** `Play the second one` is asked
- **THEN** what is sent to the provider has the list, that it was shown, and then the question

#### Scenario: a list the box can't show goes back to the AI
- **WHEN** the AI asks for a list with no items, over 30, nothing said of what it is of, an item with no name, or a playlist, a photo, a video or a page the box doesn't have
- **THEN** the phone is shown nothing, and the AI is told which item is wrong and why

#### Scenario: a list doesn't hide what else went wrong
- **GIVEN** an AI that asks in one answer for `play` with Easter, which the box doesn't have, and then for a list
- **WHEN** something is asked
- **THEN** the list is shown, and the AI is asked again, with the box's refusal

#### Scenario: a list isn't lost over a reload
- **GIVEN** a list shown
- **WHEN** the page is closed and opened again within the hour
- **THEN** the list is there, and its buttons work

### Requirement: A list is safe to look at
The page SHALL put everything in a list on the page as text, never as HTML, and SHALL load nothing for it from another website. Its pictures SHALL be small ones, fetched one at a time, and one that can't be had SHALL leave the rest of the list as it is.

#### Scenario: a list's words are never HTML
- **GIVEN** an item with the name `<img src=x onerror=alert(1)>`
- **WHEN** the page draws it
- **THEN** the name is those very letters, and no picture or script is made

#### Scenario: a list of photos shows small pictures
- **GIVEN** a list with three photos, the second of which can't be read
- **WHEN** the page draws it
- **THEN** it asks for a small picture of each, never two at once, and shows the first and third

### Requirement: A list's button asks for something
A tap on a list's button, other than one the box does itself, SHALL do what typing the button's request would: the conversation SHALL show it as the person's, and the same limits, refusals and questions SHALL hold. The box SHALL take the request from the list it showed, not from the phone. The AI SHALL be told which item it was on, that the list may be old, and to look at what is there now first.

#### Scenario: a tap asks what the button says
- **GIVEN** a list with a button `Turn off` on `Christmas` that asks `Turn off the playlist Christmas`
- **WHEN** it is tapped
- **THEN** the conversation shows `Turn off the playlist Christmas` as the person's, and the AI is sent it with a note that the list may be old

#### Scenario: Delete on a list waits for Yes
- **GIVEN** a list with a button `Delete` on `Family`, and an AI that then asks for `remove_playlist` with it
- **WHEN** **Delete** is tapped
- **THEN** the page shows `Delete the playlist Family? This can't be undone.`, and it is still there until **Yes**

#### Scenario: a button can't hide a delete
- **GIVEN** a list with this box's own playlist `Play music`
- **WHEN** its **Delete** is tapped
- **THEN** the conversation shows `Delete the playlist Play music`, and nothing is deleted without **Yes**

#### Scenario: Edit on a list opens a filled-in form
- **GIVEN** a list with a button `Edit` on `Family`, and an AI that then reads the playlists and asks for a form with its name
- **WHEN** **Edit** is tapped, the name is changed to `Kin` and the form is sent
- **THEN** the page asks `Rename the playlist Family to Kin?`, and it is renamed after **Yes**

#### Scenario: a tap on something that has gone does nothing
- **GIVEN** a list with a button `Delete` on `Family`, which was deleted since
- **WHEN** it is tapped, and the AI asks for `remove_playlist` with it
- **THEN** the page asks for no **Yes**, and the AI is told `No playlist called Family on the box.`

#### Scenario: a tap that isn't on the list is refused
- **WHEN** a phone sends a tap for a list or a button that its conversation doesn't have
- **THEN** it is refused with `That list is gone. Ask for it again.`, and nothing is sent to the provider

#### Scenario: a tap on a list doesn't lose an open form
- **GIVEN** a list, and below it an open form
- **WHEN** a button of the list is tapped
- **THEN** the buttons of the list are off, a tap sent anyway is refused with `Finish the form first, or tap Not now.`, and the form is still there

#### Scenario: a list's buttons wait while the box works
- **GIVEN** a list with buttons, and a request being worked on
- **WHEN** the page draws the conversation
- **THEN** no button of a list takes a tap until the box is done, and a tap sent anyway is refused as a second question is

### Requirement: Lists are kept with the conversation
What the box keeps of a conversation for its owner SHALL have each list's title and items, and each tap as the request it made, with what the box said when it did it itself.

#### Scenario: a list and its taps can be looked back at
- **GIVEN** a list `Playlists` with `Family` shown, and its **Play** tapped
- **WHEN** `chat-log.js` is run on the box
- **THEN** it shows the list's title, `Family`, and that a tap asked `Play the playlist Family`, and `Playing Family until 11:00 PM.`

### Requirement: Play on a list is done by the box
A tap on **Play** in a list SHALL put that playlist, photo or video on the TV at once, with no request to the AI. The conversation SHALL show it as the person's request, and then what plays and until when, or why it can't. It SHALL work at the daily limit and with no internet, and SHALL NOT count as a question. The AI SHALL be told of it with the next question.

#### Scenario: Play on a list needs no AI
- **GIVEN** a list with **Play** on `Christmas`, a schedule that next changes at 11:00 PM, and Monday, December 28, 2026 at 6:00 PM
- **WHEN** **Play** is tapped
- **THEN** the playlist is picked, and the conversation shows `Play the playlist Christmas` as the person's and `Playing Christmas until 11:00 PM.`
- **AND** nothing is sent to the provider, and nothing is spent

#### Scenario: Play on a list puts on one photo
- **GIVEN** a list with **Play** on `photos/00001-lake.png`
- **WHEN** it is tapped
- **THEN** only that photo is picked, and the conversation shows `Play the photo lake.png` and says until when `lake.png` plays

#### Scenario: Play on a list works at the daily limit
- **GIVEN** a list with **Play** on `Christmas`, and nothing left of the day's limit
- **WHEN** it is tapped
- **THEN** `Christmas` is picked

#### Scenario: the AI knows what was played from a list
- **GIVEN** **Play** tapped on `Christmas` in a list, and done
- **WHEN** `Make it stop at 9` is asked, gets no answer, and is asked again
- **THEN** both times what is sent to the provider says that the person played `Christmas` from the list, and until when
- **AND** once it is answered, the next question isn't sent it again

#### Scenario: the AI knows of a Play after an answer it declined
- **GIVEN** **Play** tapped on `Christmas` in a list, and then a question that the AI declines
- **WHEN** `Make it stop at 9` is asked
- **THEN** what is sent to the provider says that the person played `Christmas` from the list

#### Scenario: Play on something that has gone says so
- **GIVEN** a list with **Play** on `Family`, which was deleted since
- **WHEN** it is tapped
- **THEN** the conversation says `No playlist called Family on the box.`, and the TV goes on as it was

#### Scenario: Play on a photo that no longer fits the TV says so
- **GIVEN** a list with **Play** on `photos/00001-lake.png`, portrait, and a TV turned to landscape since
- **WHEN** it is tapped
- **THEN** the conversation says `lake.png is portrait and the TV is landscape, so it wouldn't show.`, and the TV goes on as it was

#### Scenario: Play on a playlist left with nothing to show says so
- **GIVEN** a list with **Play** on `Family`, whose photos were all deleted since
- **WHEN** it is tapped
- **THEN** the conversation says `Family has nothing to show right now.`, and the TV goes on as it was

#### Scenario: Play leaves what waits for Yes undone
- **GIVEN** the page asking about `photos/00001-beach.jpg`, and a list with **Play** on `Christmas`
- **WHEN** **Play** is tapped
- **THEN** `Christmas` plays, the conversation says `You didn't tap Yes, so that wasn't done.`, and the photo is still there

#### Scenario: Play waits while the box works
- **GIVEN** a request from another phone being worked on
- **WHEN** **Play** is tapped
- **THEN** it is refused with `The box is busy with another request. Try again in a moment.`, and the TV goes on as it was

### Requirement: Play from a list always ends
What **Play** in a list puts on SHALL end when the schedule next changes, and after 12 hours at most, also when the schedule is edited meanwhile.

#### Scenario: Play from a list ends when the schedule changes
- **GIVEN** `Christmas` scheduled 5 to 11 PM, and Monday, December 28, 2026 at 6:00 PM
- **WHEN** **Play** is tapped on `Halloween kid`
- **THEN** it plays until 11:00 PM

#### Scenario: Play from a list ends after 12 hours
- **GIVEN** `Mochi Cafe` scheduled all day, every day, and Tuesday, January 5, 2027 at 6:00 PM
- **WHEN** **Play** is tapped on `Christmas`
- **THEN** the conversation says `Playing Christmas until Wed 6:00 AM.`, and at that time `Mochi Cafe` is back

#### Scenario: Play from a list still ends when the schedule is edited
- **GIVEN** `Christmas` scheduled 5 to 11 PM above an all-day `Mochi Cafe`, and **Play** tapped on `Halloween kid` on Monday, December 28, 2026 at 6:00 PM
- **WHEN** `Christmas` is turned off at 7:00 PM
- **THEN** `Halloween kid` has ended by Tuesday at 6:00 AM, and `Mochi Cafe` is on

### Requirement: The chat calls things by their names
What the box itself says of an upload in the chat SHALL be its file name without the box's number and folder, unless two uploads would then have the same name.

#### Scenario: a tap says which photo it was on
- **GIVEN** a list with `photos/00001-lake.png`
- **WHEN** its **Delete** is tapped
- **THEN** the list and the conversation show `lake.png` and `Delete the photo lake.png`, and the AI is also told that it is `photos/00001-lake.png`

#### Scenario: two photos of the same name are told apart
- **GIVEN** the uploads `photos/00001-lake.png` and `photos/00007-lake.png`, and an AI that asks to delete the second
- **WHEN** the page asks about it
- **THEN** it shows `Delete 00007-lake.png? This can't be undone.` with that photo

### Requirement: A form can ask for a day of the year
A form SHALL be able to ask for a day that comes every year, picked by its month and its day, with no year. The AI SHALL be given it as `MM-DD`, or an empty text when none was picked, and the conversation SHALL show it as `December 1`. A day that some year doesn't have SHALL NOT be offered.

#### Scenario: a day is picked by month and day
- **GIVEN** a form with the day `First day` holding `12-01`
- **WHEN** November and 15 are picked and the form is sent
- **THEN** the AI is given `11-15`, and the conversation shows `First day: November 15`

#### Scenario: a month offers only its own days
- **GIVEN** a form with a day holding `01-31`
- **WHEN** the month is changed to February
- **THEN** the days offered are 1 to 28, none is picked, and the form says `Pick the day too.` and isn't sent until one is
- **AND** after the page is loaded again February is still picked

#### Scenario: a day or a time the box can't use is refused
- **WHEN** a phone sends `04-31`, `02-29`, `25:00` or `5 PM` for one
- **THEN** it is refused with 400, the AI isn't asked, and the form is still there

#### Scenario: a form that starts on a wrong day or time goes back to the AI
- **WHEN** the AI asks for a form whose time starts as `5 PM`, or whose day starts as `11-4thu`
- **THEN** the phone is shown nothing, and the AI is told which part is wrong, what it takes, and that a text field takes a day such as `11-4thu`

#### Scenario: the AI is told to use the pickers
- **WHEN** something is asked
- **THEN** what is sent to the provider says to ask for a time and for a day of the year with their own parts, and to use a text field for a day such as `11-4thu`

### Requirement: A playlist's form asks when it plays

The AI SHALL be told that the form for a new playlist or a change to one asks when it plays: all the time, on the days and times below, or only when picked by hand, starting on what is so now. It SHALL be told what each is saved as, that only one playlist plays all the time, and what to tell the person: which are hidden below it, and that one that is off stays off when saved.

#### Scenario: the AI is told to offer All the time
- **WHEN** something is asked
- **THEN** what is sent to the provider names the three choices, what each is saved as, that only one plays all the time, and that those lower in the list are then hidden

### Requirement: The page asks before another playlist is turned off

Before a playlist is saved or turned on in the chat so that it starts to play all the time, and another that is on does, the page SHALL ask, naming the one that would be turned off, and nothing SHALL change without **Yes**. When none would be turned off, it SHALL NOT ask this.

#### Scenario: the page asks before playing all the time turns another off
- **GIVEN** Cafe, which plays all the time, Family, which plays in the evening, and Snow, which plays all the time and is off
- **WHEN** the AI asks to save Family so that it plays all the time
- **THEN** the page asks `Change when the playlist Family plays? Turn off Cafe too? Only one playlist can play all the time.`, and Cafe is turned off after **Yes**
- **AND** when it asks to turn on Snow instead, the page asks `Turn off Cafe? Only one playlist can play all the time, and Snow will.`

### Requirement: The box puts each list's buttons
The box SHALL itself put on each item of a list the buttons for what can be done to it as it is then, whatever the AI says: **Play** for a playlist, a photo or a video, but not for one with nothing to show on the TV as it faces; **Edit** for a playlist, an upload or a page; **Delete** for what can be deleted; and **Turn off** or **Turn on** for a playlist from GitHub, and **Turn on** for any playlist that is off. The small picture of a photo or video SHALL be the box's too.

#### Scenario: a list of playlists has its buttons
- **GIVEN** the box's own `Family` and `Snow`, which is off, and from GitHub `Christmas` and `Thanksgiving`, which is off
- **WHEN** the AI asks for a list of the four by name alone
- **THEN** `Family` has **Play**, **Edit** and **Delete**; `Snow` **Play**, **Edit**, **Turn on** and **Delete**; `Christmas` **Play**, **Edit** and **Turn off**; `Thanksgiving` **Play**, **Edit** and **Turn on**

#### Scenario: a playlist with nothing to show has no Play
- **GIVEN** a TV that faces portrait, and the box's own `Wide`, with no website and only landscape photos
- **WHEN** the AI asks for a list with it
- **THEN** `Wide` has **Edit** and **Delete**, and no **Play**

#### Scenario: a list of photos and videos has its buttons
- **GIVEN** a TV that faces portrait, the uploads `photos/00001-lake.png`, portrait, and `photos/00002-wide.png`, landscape, and a video from GitHub
- **WHEN** the AI asks for a list of the three
- **THEN** the first has **Play**, **Edit** and **Delete**, the second **Edit** and **Delete**, and the video **Play**, each with its small picture

#### Scenario: a list of pages has its buttons
- **WHEN** the AI asks for a list of the pages the box hosts
- **THEN** each has **Edit** and **Delete**

#### Scenario: a list of something else has no buttons
- **WHEN** the AI asks for a list of two coffees, as something else
- **THEN** both are shown, with no buttons and no pictures

#### Scenario: the AI can't choose the buttons
- **WHEN** the AI asks for a list of playlists with a button of its own on one
- **THEN** the phone is shown nothing, and the AI is told that the box adds the buttons

#### Scenario: the AI is told how a list is made
- **WHEN** something is asked
- **THEN** what is sent to the provider says when to show a list, to say what it is of, to name each thing as the tools do, and that the box adds the buttons and pictures

### Requirement: A form shows photos and videos to pick from
A form SHALL be able to have a field that shows every photo and video on the box, uploads first, newest first, then GitHub's, or only the uploads, as small pictures to tick. The box SHALL fill it in when the form is shown, and tick what the playlist the AI names plays, if it names one. The AI SHALL be given the names of those ticked or, with a playlist, how many, which were newly ticked and which no longer are. The conversation SHALL say how many, by kind.

#### Scenario: a playlist's photos and videos are ticked in the form
- **GIVEN** Family with `photos/00001-beach.jpg` and the folder `christmas`, and beside those `photos/00002-cake.jpg` and `halloween/fuzzy.mp4`
- **WHEN** the AI asks for a form with that field for Family
- **THEN** the form has the cake, the beach, then GitHub's videos, with the beach and the Christmas videos ticked

#### Scenario: the AI is told what changed in the ticks
- **GIVEN** a form with that field for a playlist that plays only `photos/00001-beach.jpg`
- **WHEN** `00001-beach.jpg` is unticked, `00002-cake.jpg` is ticked and the form is sent
- **THEN** the AI is told that `photos/00002-cake.jpg` was newly ticked and `photos/00001-beach.jpg` no longer is, and the conversation says `1 photo`

#### Scenario: photos to pick from show as pictures
- **WHEN** the page draws the field
- **THEN** each photo or video is its small picture with a tick and no name, a video says `Video`, and one whose picture can't be made shows its name

#### Scenario: only the pictures in view are made
- **GIVEN** a list whose small pictures are still being made, and a form opened with that field
- **WHEN** some of its pictures are in view
- **THEN** their pictures come before the rest of the list's, those out of view aren't asked for, and none are once the form is closed

#### Scenario: a picture that was missed is asked for again
- **GIVEN** a picture that didn't come, or was scrolled past before it was made
- **WHEN** it is scrolled back into view
- **THEN** it is asked for again

#### Scenario: a button that saves sends the ticks
- **GIVEN** a form with that field, whose main button leaves the field out, or where no button sends it
- **WHEN** the AI asks for it
- **THEN** it is refused, saying the button must send it

#### Scenario: more photos than a choice can have
- **GIVEN** 1,000 uploads with long names
- **WHEN** a form with that field is shown, all are ticked and it is sent
- **THEN** it has all of them, and it is taken

#### Scenario: the AI can't fill in the photos itself
- **WHEN** the AI asks for that field with a value in `data`, a playlist that isn't there, twice in one form, or with nothing on the box to pick, or for a choice with a photo or video among its options
- **THEN** the phone is shown nothing, and the AI is told why

#### Scenario: a photo the form didn't show is refused
- **WHEN** a phone sends that field with one that wasn't in it, or one twice
- **THEN** it is refused with 400, and the form is still there

### Requirement: Forms for playlists and photos have no tags
What is sent to the provider SHALL say how each form is made: a playlist's has its name, the photos and videos in it, its websites, whether new photos join by themselves, and when it plays; new photos ask which playlists they go in, or a new one, and are added before a new playlist is saved with them; an upload's **Edit** asks which playlists it is in. It SHALL say which tools save each, and that a form for the box's photos adds new ones and deletes those ticked.

#### Scenario: the AI is told how a playlist and its photos are edited
- **WHEN** something is asked
- **THEN** what is sent to the provider says all that, and has no word on tags

#### Scenario: a playlist's photos are changed from a form
- **GIVEN** a form for Family, and an AI that then uses `change_playlist_items` with what changed
- **WHEN** one photo is unticked, another ticked, and the form is sent
- **THEN** Family plays the second and not the first, and both are still on the box

#### Scenario: uploads ticked to delete wait for Yes
- **GIVEN** a form with the field for only the uploads and no playlist, and an AI that then asks for `remove_uploads` with those ticked
- **WHEN** one is ticked and the form is sent
- **THEN** the page asks before it is deleted, and it is on the box until **Yes**

### Requirement: An upload's form has its orientation
What is sent to the provider SHALL say that an upload's **Edit** also has its orientation: automatic, with the shape the box measured, portrait or landscape.

#### Scenario: a photo's orientation is set from its form
- **GIVEN** a form for a wide photo, and an AI that then uses `set_orientation` with what was picked
- **WHEN** portrait is picked and the form is sent
- **THEN** the photo is set to portrait, and is in the playlists it was in

### Requirement: Deleting a playlist asks about its photos
When uploads are ticked in a playlist to be deleted, the page SHALL offer to delete only the playlist, the playlist and those uploads, or nothing, with small pictures of up to 8 of them. It SHALL say how many there are, that deleted ones can't be brought back, and which other playlists have some. Uploads that are in it only because they joined by themselves SHALL not be offered. With none ticked it SHALL ask with **Yes** and **No**.

#### Scenario: the page asks whether a playlist's photos go too
- **GIVEN** Party with two photos, one of them in Family too, and GitHub's `christmas/tree.mp4`
- **WHEN** the AI asks to delete Party
- **THEN** the page asks `Delete the playlist Party? This can't be undone. 2 photos are in it. Delete them too, or keep them on the box? 1 of them is also in Family.`
- **AND** it shows both, and the buttons **Only the playlist**, **The playlist and 2 photos** and **No**
- **AND** with a photo and a video, it says `1 photo and 1 video`

#### Scenario: a playlist with many photos shows some of them
- **GIVEN** Party with 12 photos
- **WHEN** the AI asks to delete it
- **THEN** the page shows 8 of them, and says `Here are 8 of them.`

#### Scenario: a playlist with no photos of its own is asked about with Yes and No
- **GIVEN** Snow with only GitHub's videos, and Ours, with nothing ticked, that takes all that people add
- **WHEN** the AI asks to delete each
- **THEN** the page asks with **Yes** and **No** only, and an answer to delete photos too is refused

### Requirement: The box deletes what was agreed
The box SHALL itself fill in what was tapped, whatever the AI says, and do it in one step that **Start again** doesn't stop. Only uploads that the question was about SHALL go. The AI, and the person when the day's limit is reached, SHALL be told what went and what didn't, or that it isn't known.

#### Scenario: a playlist is deleted with its photos
- **WHEN** **The playlist and 2 photos** is tapped
- **THEN** both are gone, every other upload is there, and the conversation shows what was tapped
- **AND** with **Only the playlist** both photos stay, though the AI named them, and with **No** all is as it was

#### Scenario: only the photos that were asked about go
- **GIVEN** the question open, and since then one photo was taken out of Party, one was deleted, and a new one was put in
- **WHEN** the playlist and its photos are deleted
- **THEN** Party is gone, and the one taken out and the new one are still on the box

#### Scenario: a deletion that fails partway is told of
- **GIVEN** a card that fails at the playlist, or at the second of two photos
- **WHEN** the playlist and its photos are deleted
- **THEN** the AI is told that nothing went, or that the playlist and the first are gone and the second isn't
- **AND** at the day's limit the person is told the same

#### Scenario: starting again doesn't stop an agreed deletion
- **WHEN** **Start again** is tapped while the playlist and its photos are being deleted
- **THEN** they all go, and the log says which

### Requirement: Photos and videos to pick from are in two sections
When a form's photos and videos to pick from are both uploads and GitHub's, the page SHALL show them in two sections that open and close with a tap, `Added on this box` and then `From GitHub`. Each title SHALL say how many are in it and how many are ticked. A section SHALL start open when something in it is ticked, and the first also when nothing is ticked in either. With only one kind there SHALL be no sections.

#### Scenario: the pictures to pick from are in two sections
- **GIVEN** a form for a playlist with 1 of 2 uploads ticked, and none of 3 of GitHub's videos
- **WHEN** the page draws it
- **THEN** `Added on this box` is open and says `1 of 2 ticked`, and `From GitHub` is closed and says `0 of 3 ticked`
- **AND** with only a GitHub video ticked, the second is open and the first closed
- **AND** with one ticked in each, both are open
- **AND** with nothing ticked, the first is open and the second closed

#### Scenario: a section's title counts the ticks
- **GIVEN** a form with the two sections
- **WHEN** a picture is ticked, its section is closed, and the form is sent
- **THEN** the title counted it at once, and it is sent as ticked

#### Scenario: one kind of picture has no sections
- **GIVEN** a form with uploads only
- **WHEN** the page draws it
- **THEN** the pictures are shown with no section around them

### Requirement: The box gives out the whole chat app
The chat page SHALL open an app that comes from the box alone, with its letters and emoji. The page's security rules SHALL let it load and send nothing anywhere else. Only the page's own scripts SHALL run.

#### Scenario: the app asks nobody but the box
- **GIVEN** a conversation with an emoji, a list with pictures and a form with every part the box has, each with everything it may have
- **WHEN** a phone opens the chat in a browser
- **THEN** every part is there with its words, nothing was asked of any address but the box's, and the browser reports nothing blocked and no error

#### Scenario: letters the app can't show don't trouble the box
- **GIVEN** an answer with emoji, `naïve` and a Chinese word
- **WHEN** the page shows it for 5 seconds
- **THEN** the emoji and `naïve` are drawn, and the box is asked at most once for each file of letters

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
- **THEN** the page is loaded again once, the phone isn't asked for the PIN, and `Play Christmas` is still in the field

### Requirement: The page says how opening goes
Until the app is there the page SHALL say `Opening…`. When part of it doesn't come, it SHALL say so and try again by itself. A browser that can't run it SHALL be told so.

#### Scenario: the app is waited for
- **GIVEN** a box whose app takes 2 seconds to come
- **WHEN** the chat is opened
- **THEN** the page says `Opening…` until the app is there, and never that something is wrong

#### Scenario: an app that didn't come is tried again
- **GIVEN** a phone that gets the page but not the app
- **WHEN** the chat is opened
- **THEN** it says `The chat didn't load. Trying again…`, and opens once the app can be had, with nothing tapped

#### Scenario: a slow phone isn't cut off
- **GIVEN** an app that comes slowly but keeps coming, for longer than the page waits for one that has stopped
- **WHEN** the chat is opened
- **THEN** the page says `Opening…` until it opens, and each file was asked for once

#### Scenario: a browser that is too old is told so
- **GIVEN** a browser without what the app needs
- **WHEN** the chat is opened
- **THEN** the page says `This browser is too old for the chat. Update the phone, or try another browser.`

### Requirement: The app can be used without seeing it
Every button, field, tick and picture in the app SHALL have its name and state for a phone's screen reader from the start, with nothing to turn on. A new message SHALL be read out.

#### Scenario: a screen reader finds everything by name
- **WHEN** the set-up page, the PIN, a conversation with a list, and a form with every part are each opened
- **THEN** every button, field, tick and picture has a role and a name there, and what is ticked, off or wrong says so

### Requirement: Words in the chat can be copied
What is said in the conversation SHALL be able to be selected and copied.

#### Scenario: an answer is copied
- **GIVEN** the answer `Christmas is on until 7:00 PM.`
- **WHEN** it is selected and copied
- **THEN** those very words are copied, though the page came over plain HTTP

#### Scenario: a key is pasted
- **GIVEN** a key that was copied from the company's page
- **WHEN** it is pasted in the field for the key
- **THEN** the field holds the key

### Requirement: Words are shown as they are
Everything from the box, the AI or a person SHALL be shown letter by letter, with no sign in it changing how it looks.

#### Scenario: signs in words change nothing
- **GIVEN** an answer, a list's item and a form's label and small print, each with `**bold**`, `# title` and `<b>b</b>`
- **WHEN** the page draws them
- **THEN** each shows those very letters

### Requirement: A form's fields take what is typed
A number field SHALL show a 0 it starts with, and SHALL keep what was typed as it was typed, a comma too. A slider with no steps SHALL stop anywhere between its ends. A choice of one that is needed and has up to 6 answers SHALL show them all; any other choice of one SHALL be a menu that starts with `Pick one`.

#### Scenario: a number field holding 0 shows it
- **GIVEN** a form with a number field holding 0
- **WHEN** the page draws it, and `7,5` is typed in its place and the form is sent
- **THEN** the field showed 0, then `7,5`, and the AI is given the number 7.5

#### Scenario: a slider stops between whole numbers
- **GIVEN** a form with a slider from 0 to 10 holding 2.5, with no steps
- **WHEN** the form is sent as it is
- **THEN** the slider stood at 2.5, and the AI is given 2.5

#### Scenario: a short choice shows its answers
- **GIVEN** a form with a needed choice of 3 answers, one of 7, and one of 3 that isn't needed
- **WHEN** the page draws it
- **THEN** the first has 3 answers to tap, and the others are menus that start with `Pick one`

#### Scenario: a form says nothing is wrong before it is sent
- **GIVEN** a form whose empty name is needed
- **WHEN** the page draws it, then **Save** is tapped, then a name is typed
- **THEN** nothing is said beside the name at first, `Give it a name.` after the tap, and nothing again once it is typed

#### Scenario: a field tapped while the page glides takes what is typed
- **GIVEN** a long form that glides after a flick
- **WHEN** the person taps a field in it and types
- **THEN** what was typed is in the form

#### Scenario: nothing lies over a field
- **GIVEN** a form with every part the box has
- **WHEN** a finger is on a field
- **THEN** the browser finds that field there

### Requirement: The app fills the screen when the keyboard closes
The app SHALL use the whole screen again once the phone's keyboard is gone, however its field was left. A tap on a button that sends something SHALL let the field go, so that the keyboard closes and the answer has its room.

#### Scenario: an answer can be seen once the keyboard closes
- **GIVEN** a person who typed a request with the phone's keyboard
- **WHEN** they tap Ask and the box answers with a form
- **THEN** the field is at the foot of the screen
- **AND** the form is in view above it

#### Scenario: a tapped button doesn't open the keyboard again
- **WHEN** a person taps Ask, which is off while the box works
- **THEN** no field has the keyboard afterwards

#### Scenario: the app fills the screen however the field was left
- **GIVEN** a field that lost the keyboard and got it back
- **WHEN** the keyboard closes
- **THEN** the app fills the screen
- **AND** what was typed is kept

### Requirement: A form can ask for a time on a clock
A form SHALL be able to ask for a time of day, as A2UI's `DateTimeInput`, picked whole on a clock, and one that isn't needed SHALL be able to be emptied again. The AI SHALL be given it as 24-hour `HH:MM`, or an empty text when none was picked, and the conversation SHALL show it as `5:00 PM`.

#### Scenario: a time is picked on a clock
- **GIVEN** a form with the time `Stops` holding `21:00`
- **WHEN** 10:00 PM is picked and the form is sent
- **THEN** the page's field held 9:00 PM, the AI is given `22:00`, and the conversation shows `Stops: 10:00 PM`

#### Scenario: a clock closed without picking changes nothing
- **GIVEN** a form with the time `Stops` holding `21:00`
- **WHEN** its clock is opened and closed with **Cancel**, and the form is sent
- **THEN** the AI is given `21:00`

#### Scenario: a time a playlist has as 9:00 is taken
- **WHEN** the AI asks for a form whose time starts as `9:00`
- **THEN** the page's field holds 9:00 AM

#### Scenario: a time can be left empty
- **GIVEN** a form with the times `Starts` and `Stops`, neither of them needed, `Starts` holding `17:00`
- **WHEN** `Starts` is emptied and the form is sent
- **THEN** the AI is given an empty text for each
