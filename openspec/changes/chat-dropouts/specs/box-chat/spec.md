## MODIFIED Requirements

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
- **THEN** the AI gets all three in order as one turn, told of the first two that they got no answer and are to be done only if the person still wants them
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
