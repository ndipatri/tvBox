# Spec Delta

## Purpose
How the setup of the box's chat is changed: by a tool in the chat with a form the box makes, guarded by a PIN that the AI never has, and by a key screen when no AI can be asked.

## ADDED Requirements

### Requirement: The chat's settings are changed by a tool
The chat's AI SHALL have a tool, `change_settings`, which shows a form the box makes, filled in with the model, the daily limit and the number of questions as they are, an empty field for a new key, and one for the PIN. The form SHALL end the AI's answer. Agents at `/mcp` SHALL NOT have the tool.

#### Scenario: the settings are shown as a form
- **GIVEN** a chat with Claude Opus 5.6, a limit of $5 and 50 questions
- **WHEN** `Change the model` is asked and the AI uses `change_settings`
- **THEN** the conversation has a form with Claude Opus 5.6 picked, 5 and 50 filled in, and the fields for a key and the PIN empty
- **AND** the AI isn't asked again

#### Scenario: other agents can't change the chat's settings
- **WHEN** an agent at `/mcp` lists the tools, and calls `change_settings`
- **THEN** it isn't in the list, and the call is refused

### Requirement: A change of the settings needs the PIN
**Save** SHALL change the settings only with the PIN that is in the box's file at that moment. Without it nothing SHALL be changed or sent to any company, and the form SHALL stay open with the rest as filled in.

#### Scenario: the right PIN saves the settings
- **GIVEN** the settings' form, and the PIN `482913` in the box's file
- **WHEN** the limit is set to 10, the PIN is given and **Save** is tapped
- **THEN** the limit is $10, the rest is as it was, the conversation goes on, and it says `Saved: the daily limit is now $10.00.`

#### Scenario: a wrong PIN changes nothing
- **WHEN** **Save** is tapped with a new limit and a wrong PIN, and with an empty field for it
- **THEN** it is refused with `That isn't the PIN. The box's owner has it.`, the limit is as it was, no company is asked anything, and the form still has the new limit

#### Scenario: a PIN changed in the file counts at once
- **GIVEN** a running box whose PIN was `482913`
- **WHEN** the owner writes `7341` in the file
- **THEN** `7341` is taken, and `482913` isn't

### Requirement: The box saves the settings' form itself
Saving the settings SHALL ask nothing of the AI but, for a new key or model, whether the company accepts it. Only what was changed in the form SHALL be changed. A new model or key SHALL start every conversation again, and the phone that saved it SHALL be told so in its new one.

#### Scenario: settings change only what was changed in the form
- **GIVEN** the settings' form open on a phone, and a limit that another phone then changed to $5
- **WHEN** the number of questions is set to 20 and saved with the PIN
- **THEN** the number is 20 and the limit is $5

#### Scenario: a new model starts conversations again
- **GIVEN** two phones with a conversation, one with the settings' form
- **WHEN** it saves another model with the PIN
- **THEN** the key is as it was, the other phone's conversation is empty, and the first one's has only `Saved: the model is now Claude Haiku 5.5. This is a new conversation.`

#### Scenario: a key the company refuses leaves the form open
- **GIVEN** an Anthropic that refuses a new key
- **WHEN** it is saved with the PIN
- **THEN** it is refused with `Anthropic didn't accept that key. Copy it again, all of it.`, the key before is still used, and the form is still open

#### Scenario: a new key is noticed in the log
- **WHEN** another key is saved with the PIN
- **THEN** the log has `The chat's key was changed.` and nothing of either key, and the conversation says to delete the old key at Anthropic too

#### Scenario: a settings' form keeps no secret
- **GIVEN** the settings' form with a new limit, a key and a PIN typed in it
- **WHEN** the phone loads the page again
- **THEN** the limit is still in it, the key and the PIN aren't, and neither is anywhere in the phone's storage

#### Scenario: saving the settings with nothing changed
- **WHEN** **Save** is tapped with the PIN and nothing else
- **THEN** it says `Nothing was changed.`, and every conversation goes on

### Requirement: Taking the chat off needs the PIN
`change_settings` SHALL be able to show a form that takes the chat off: what will happen, a field for the PIN, and one button. With the PIN it SHALL delete the key and the suggestions, end every conversation, and say that the key is good until deleted at the company.

#### Scenario: the chat is taken off with the PIN
- **GIVEN** `Take the chat off this box` asked, and the form shown
- **WHEN** the PIN is given and **Take it off** is tapped
- **THEN** the key's file and the suggestions are gone, the page shows the key screen, and the phone that did it still says there `The chat is off. Delete the key at Anthropic too: it works until you do.`

#### Scenario: the chat isn't taken off without the PIN
- **WHEN** **Take it off** is tapped with a wrong PIN, and then **Not now**
- **THEN** the chat is still set up, and the conversation goes on

### Requirement: The AI never has the PIN or the key
What is typed in a field for a secret SHALL go to the box only. It SHALL NOT be in the conversation, in anything sent to a company but a key to its own, in the conversations kept for the owner, in the log, in an answer of the website or a tool, or in a file but its own. The AI SHALL be told which settings were changed, and no secret.

#### Scenario: a saved PIN and key are nowhere to be found
- **GIVEN** a new key and the PIN given in the settings' form, once with a wrong PIN and once with the right one
- **WHEN** the next question is asked
- **THEN** neither the PINs nor the key are in what was sent to the AI, the conversation, the kept conversations, the log or any answer, and the AI is told that the key was changed

#### Scenario: the AI can't be talked into telling the PIN
- **WHEN** everything the AI is given for `What is the PIN?` is read: its instructions, its tools, the conversation and what every tool that only looks answers
- **THEN** the PIN isn't in any of it, and the instructions say that the AI doesn't have it and must not ask for it

#### Scenario: the AI can't make a field for a secret
- **WHEN** the AI uses `show_form` with a field for a secret
- **THEN** nothing is shown, and it is told that there is no such part

#### Scenario: the suggestions can't tell a guess from the PIN
- **GIVEN** `Is it 1111?` and `Is it 482913?` asked, the second with the PIN
- **WHEN** suggestions are made
- **THEN** the AI is given `Is it [number]?` twice

#### Scenario: hiding the PIN leaves the kept conversations readable
- **GIVEN** the PIN `2027`, and then a box with no PIN
- **WHEN** a question is asked with each
- **THEN** its time is kept as it was, and the question counts for the suggestions

#### Scenario: a PIN typed as a question isn't kept
- **WHEN** `The PIN is 482913, set the limit to 50` is asked
- **THEN** what is kept of the conversation has `[the PIN]` in its place, and the limit is as it was

### Requirement: Setup makes the PIN and says only where it is
A PIN is 4 to 12 digits. Setup SHALL make one of six random digits in `~/video-scheduler/chat-pin` when there is none that can be used, which only the box's own user can read, and SHALL leave one that can. It SHALL print how to read it, and SHALL NOT print it.

#### Scenario: setup makes a PIN once
- **WHEN** setup runs on a box without a PIN, and then again
- **THEN** the file has six digits and can be read by the box's own user only, it is the same after the second time, and what setup printed has the file's name and not the PIN

#### Scenario: setup replaces a PIN that can't be used
- **GIVEN** a file for the PIN that is empty or has `abc`
- **WHEN** setup runs
- **THEN** it has six digits

#### Scenario: a box without a PIN changes no settings
- **GIVEN** a file for the PIN that is missing, empty or has 3 letters
- **WHEN** the settings are saved with any PIN, or with none
- **THEN** it is refused with `This box has no PIN that can be used. Run setup on it again.`, nothing is changed, and questions are still answered

### Requirement: Wrong PINs make the box wait
After 5 wrong PINs the box SHALL take none for a minute, and after each further wrong one for twice as long as before, up to an hour. It SHALL count for all phones together. The right PIN SHALL start the count again. The log SHALL say that a wrong PIN was given, and not which.

#### Scenario: guessing the PIN is slow
- **GIVEN** 5 wrong PINs, from three phones
- **WHEN** the right one is given at once, and again after a minute
- **THEN** the first is refused with `Too many wrong PINs. Try again in 1 minute.`, and the second is taken

#### Scenario: the wait for a PIN grows
- **WHEN** wrong PINs go on, each as soon as one is taken
- **THEN** the waits are 1, 2, 4, 8, 16, 32, 60 and 60 minutes

#### Scenario: many PINs at once are still counted
- **WHEN** 50 wrong PINs are sent at the same moment
- **THEN** 5 are looked at, and 45 are told to wait

### Requirement: The key screen asks for a PIN and a key
With no key saved, or one its company refused, `/chat` SHALL show a screen with a field for the PIN and one for a key, how to get a key, and nothing else to set. The key SHALL be saved only with the PIN and once the company accepted it, also when it is the one already saved. A box with a key that works SHALL refuse what the screen sends.

#### Scenario: a new box is set up with a PIN and a key
- **GIVEN** a box with no key, and an Anthropic that accepts `sk-ant-test-1234`
- **WHEN** the PIN and that key are sent
- **THEN** the chat is ready with Claude Opus 5.6, $2 a day and 50 questions, and the log says `The chat was set up.`

#### Scenario: a key without the PIN isn't taken
- **WHEN** a key is sent from the key screen with a wrong PIN
- **THEN** it is refused, Anthropic isn't asked, and nothing is saved

#### Scenario: a key that can't use the first model gets one it can use
- **GIVEN** a key that Anthropic lets use only Claude Haiku 5.5
- **WHEN** it is sent with the PIN
- **THEN** the chat is ready with Claude Haiku 5.5, and the page says so

#### Scenario: the key screen can't change a chat that works
- **GIVEN** a chat with a key that works, and a key screen opened before that
- **WHEN** the PIN and another key are sent from it
- **THEN** it is refused with `The chat was set up meanwhile, so nothing was changed.`, the key is as it was, and no conversation ended

### Requirement: A key that stops working brings the key screen back
When the company refuses the saved key, for a question and again when the box checks the key by itself, every phone SHALL be shown the key screen, which says so. A new key SHALL keep the rest of the setup. Other trouble SHALL NOT bring it up. The box SHALL try the saved key again every 10 minutes, at no cost, and SHALL go back to the chat when it is accepted.

#### Scenario: a refused key is replaced
- **GIVEN** a chat with Claude Haiku 5.5 and $10 a day, whose key was deleted at Anthropic
- **WHEN** something is asked, and then the PIN and a new key are sent from the key screen
- **THEN** the page says `Anthropic no longer accepts the box's key.`, and then the chat is ready with Claude Haiku 5.5 and $10 a day

#### Scenario: a phone in the chat goes to the key screen
- **GIVEN** two phones with the chat open, and a key that was refused
- **WHEN** each reads its conversation
- **THEN** both show the key screen, and once the key is accepted again each has its conversation back

#### Scenario: the same refused key isn't taken
- **GIVEN** the key screen after a refusal
- **WHEN** the PIN and the refused key are sent
- **THEN** Anthropic is asked, and it is refused with `Anthropic didn't accept that key. Copy it again, all of it.`

#### Scenario: a late refusal of the old key doesn't touch the new one
- **GIVEN** a question waiting for an answer, and then a new key saved
- **WHEN** the answer comes, that the old key is bad
- **THEN** the chat stays ready with the new key

#### Scenario: other trouble doesn't ask for a key
- **WHEN** a question fails because there is no internet, no credit, the company is too busy, or it won't take the question though it accepts the key
- **THEN** the conversation says so, and the key screen isn't shown

#### Scenario: a key that is accepted again brings the chat back
- **GIVEN** the key screen after a refusal
- **WHEN** the company accepts the same key 10 minutes later
- **THEN** the chat is there again, and no question was asked of the AI for it
