# Design

## Context

See `proposal.md` for why. What is there to build on:

- `edit_page` is the pattern: the AI calls a tool with almost no arguments, the box makes the form, and **Save** is handled by the box (`asking.edit`, `savePage`), with no request to the AI. The AI hears of it with the next question (`talk.did`).
- `changeSetup(given)` already takes only what changed, checks it, has the company accept a new key or model, and says what it did in the log. `off()` takes the chat off.
- `form.js` has parts only the box can use (`PicturePicker`, refused in `show_form` because `own` is false), and both the box and the page use its rules.
- `chat-log.js` puts `[the key]` in place of the key in all it keeps.
- `private_file.js` writes files only the box's own user can read.
- Anthropic's `check` asks for the model's description (`GET /v1/models/<id>`), which costs nothing.

What bounds it:

- A tool needs an AI that answers. Without a key that works there is none, so one screen has to stay.
- The chat is plain HTTP on the home network. Someone who listens in on it can read a PIN as it is sent. That isn't solved here, and the key has the same risk today.
- The box's MCP server and the chat run as the box's user, who can read the PIN's file. So no tool may read files by a path that was asked for. None does.

## Goals / Non-Goals

**Goals:**
- A guest can't change the model, key, limit or number of questions, or take the chat off.
- No words typed to the AI, by anyone, can bring out the PIN, because nothing the AI is given has it.
- Everything else stays as open and quick as it is.
- Updating a box keeps its chat, and needs nobody to answer anything.

**Non-Goals:**
- A PIN to ask, or for anything else on the box.
- Encryption on the home network.
- Protecting the box from someone who can log in to it over `ssh`.
- Changing the daily limit in the chat once it is used up.

## Decisions

### 1. The box checks the PIN, and the AI never has it

The owner asked for a PIN that the AI requires and isn't allowed to tell. An instruction not to tell is only a request: an AI can be talked out of one. So the AI is given nothing to tell. It opens the form, and the box does the rest.

- *Turned down:* the PIN as an argument of the tool. It would be typed as a message, sent to the company, and kept in the conversation.
- *Turned down:* a skill, in the sense of instructions. The box's chat has none, and a skill on the Mac can't be used from a phone.

### 2. `change_settings`, one tool with two forms

`change_settings { show: 'settings' | 'take_off' }`, `settings` when left out. It is among the chat's own tools in `chat-form.js`, so `/mcp` doesn't list it. Like `edit_page`, it ends the answer. A new `chat-settings.js` makes the forms and reads what was filled in; `chat.js` keeps `changeSetup` and `off`, and calls them.

The settings' form:

| Field | Part | At first |
|---|---|---|
| Model | `ChoicePicker`, one of all companies' models, as `Claude Opus 5.6`, with the company's name before it when more than one is offered | the one now |
| A new key | `SecretField` | empty: `Leave this empty to keep the key the box has.` |
| The most to spend a day, in dollars | `TextField`, number | the limit now |
| Questions to make suggestions from | `TextField`, number | the number now |
| PIN | `SecretField` | empty. No `required` check, so that the box's own words come first |

One list for company and model means that no field depends on another. Its value is `<provider>/<model>`.

What was changed is what differs from what the form showed (`asking.form.dataModel`), and only that is given to `changeSetup`. So a change made meanwhile on another phone stays.

Taking off has a form of its own: its words, a PIN and one button. Giving the PIN for it is what makes sure, in place of **Yes** or **No**.

- *Turned down:* a button for taking off in the settings' form. With the PIN filled in to change the limit, one wrong tap would end the chat.

### 3. A part for secrets

`SecretField { label, path, checks }` in `form.js`: text of at most 500 letters, which starts empty and can't be given a value. Only the box can use it (`own`), so `show_form` refuses it, and the AI can't make a form that asks for the PIN.

Its value is in `answerOf`'s result as `secrets`, apart from `values` and `shown`. All that goes to the conversation, the log and the AI is made from the other two, so leaving a secret out isn't something each place has to remember. The page draws it with `PlainField`'s secret kind, empties it after every **Save**, refused or not, and leaves it out of the form the phone keeps in its storage.

Every form the AI made says that passwords, keys and the PIN don't belong in it. The box's own forms with a `SecretField` say instead that it goes only to the box.

### 4. The PIN's file

`~/video-scheduler/chat-pin`, a line of text, mode 0600. It is plain text and not a hash, as the owner asked for a file that has it, and to be able to read it. It is read at each **Save**, so a change counts at once.

- 4 to 12 digits; spaces and a line break around them are ignored. Anything else counts as no PIN, with one `WARNING` in the log without what was in it, and no settings can be changed. It never counts as "no PIN needed".
- Compared as two SHA-256 hashes with `timingSafeEqual`, as the phones' numbers are.
- `setup.sh` makes it, as the box's user with `umask 077`, with `crypto.randomInt`, when there is none that can be used, by the same rule. It prints:
  `The PIN for the chat's settings is in ~/video-scheduler/chat-pin. To read it: cat ~/video-scheduler/chat-pin`
- Nothing on the website gives files of that folder by name: photos, videos and pages each come from folders of their own. A test asks for it by every address that serves files.
- `chat-log.js` puts `[the PIN]` in place of it, for someone who types it as a question. Only in what was said and in a tool's arguments and answer, never in the line's own fields: a PIN `2027` would otherwise spoil its time, which `lastAsked` compares. With no PIN that can be used nothing is replaced. Such a question still goes to the company, as anything typed does. Refusing it instead would tell a guest when a guess was right.
- **The suggestions must not tell either.** They are made from the kept questions, by an AI that a guest's words can steer, and everyone sees them. If only the right PIN was hidden there, a guest could find out which guess it was. So `chat-suggestions.js` gives the AI `[number]` for `[the PIN]` and for every run of 4 digits or more, alike.

### 5. Wrong PINs

One count for the whole box, in memory: after 5 wrong ones a wait of 1 minute, doubling with each further wrong one to 60. During a wait nothing is compared, so an answer never says whether a PIN was right. The count goes up before anything is awaited, so many at once can't slip past. The right PIN sets it back.

Six digits are a million. At 5 and then one an hour, guessing takes years. Turning the box off and on gives 5 more, and takes a minute or two each time. The key screen has the same count.

- *Turned down:* a count for each phone. Its number is made by the phone, so a new one is free.

### 6. Saving

`sendForm` reads what was filled in with `answerOf` first, as for every form: a word in a number's field, or a model that isn't listed, gets that one's words. Then it gives a settings form to `saveSettings`, before the check whether the box is busy: as today, the owner can change the setup while another phone's question runs, and a new key or model ends that question.

1. The PIN. Wrong: 400 and the words, the form stays.
2. `changeSetup` with what was changed. Refused: its words, the form stays.
3. Then the form is done. With a new key or model all conversations end (`dropAll`), this one too. The box starts a new one for this phone, with one message that says what was saved. Otherwise the conversation goes on with that message.
4. The phone shows the answer's `message` also when its next read says the chat is off: today `begin()` clears it, and the words about deleting the key would be lost.
5. `talk.did` has which settings are now what, for the AI, and `a new key` with nothing of it.

`closedOf` names the page of a form that was closed; the settings' forms get words of their own.

`Not now` and a second **Save** while the company is asked about a key: `settingUp` refuses the second save, and a form closed meanwhile saves nothing, as it is looked at again just before saving.

### 7. The key screen

`GET /api/chat` gives `ready`, and a new `refused: true` when the saved key was refused. `ready` is false then, so an app from before shows its set-up page, which the box refuses in words until the app has loaded its new version.

While the key is refused, every address of a conversation answers 403 with `Anthropic no longer accepts the box's key.`, which already sends the app to look again how things stand. So an open chat goes to the key screen at its next read.

`POST /api/chat/setup { pin, key, provider? }` is only for a box that isn't ready: none saved, or one that is refused. It always has the company check the key, also when it is the saved one, which `changeSetup` skips today. On a new box the model, limit and number are the ones to start with. After a refusal they are those saved, when the company is the same. A key that can't use that model is tried with the others listed, in order, and the page says which it got: this screen has no model to pick, and without that it would be a dead end. `POST /api/chat/off` and the other fields of `setup` go, so there is no way around the form.

A key counts as refused when a question, or the making of suggestions, got the company's "bad key" answer, and `check` then says the same. Both adapters give that answer for 403 too, which can be a block of something else; without the second look the page would go back and forth. It is only set or cleared when the key that was asked about is still the one saved, as an answer can come after a change. It is kept in memory: after a restart the next question finds out again. The box tries the saved key every 10 minutes with `check`, and the screen goes when it is accepted. So a company that refuses a good key for a moment doesn't leave the box without a chat until someone finds the PIN. The conversations stay meanwhile on the box. A form half filled in on a phone is lost then, as with any 403: accepted, since a refusal is looked at twice.

- *Turned down:* a **Settings** link that opens the form without the AI. The owner wants every change to go through a tool.
- *Turned down:* the key only over `ssh`. The owner chose the screen.

### 8. What goes

The **Settings** link, `ChangingSettings`, the change half of `set_up_screen.dart`, `POST /api/chat/off`, `POST /api/chat/edit`, `openPage`, and `#edit=` in `browser_page.dart`, `kept.dart` and `conversation_hub.dart`. An address with `#edit=` opens the chat, as any other text after `#` does. `list_pages` (`mcp.js`) gives that address to every agent today, and is changed to say `/chat` and what to ask.

### How each part is tested

| Part | Test file | How |
|---|---|---|
| The tool, the forms, saving, taking off, what the AI is told | `chat-settings.test.js` (new) | the chat with its stand-in company; what was sent is read back |
| The PIN: file, waits, many at once, no PIN | `chat-settings.test.js` | real files in a folder of the test's own, `tick` moved by hand |
| Secrets nowhere | `chat-settings.test.js`, `website.test.js` | a PIN and key no other text has, looked for in all that was sent, kept, logged and answered, and at every address that serves a file |
| `SecretField` | `form.test.js`, `chat-app-settings.test.js` (new) | the rules, and the built app in a browser: its storage and its field after a refusal |
| The key screen, the refused key, an old address | `chat-settings.test.js`, `chat-app-open.test.js` | `every` moved by hand; the built app in a browser |
| Setup's PIN | `setup.test.js`, and the rehearsal | setup's own lines run twice, and the whole of it |
| `list_pages` | `mcp.test.js` | its answer is read |

`chat-box.js` and `chat-phone.js` set a chat up in nearly every test: they write the PIN's file and send it from now on. `later()` in `chat-box.js` runs only what comes every minute, and has to run what comes every 10 minutes too.

## Risks / Trade-offs

- [The PIN or key slips into a place nobody thought of] → Secrets are apart from the other values from the start. Test: "a saved PIN and key are nowhere to be found".
- [Someone talks the AI into telling the PIN] → It has none. Test: "the AI can't be talked into telling the PIN".
- [The AI asks for the PIN in words, and someone types it] → The instructions say not to, and the kept conversation hides it. Test: "a PIN typed as a question isn't kept". **No test can show what a real AI says.** It is noticed in `chat-log.js`, as `[the PIN]`. One trial with a real key on the practice box, on the owner's yes.
- [The AI uses `show_form` for the settings, or says it can't change them] → The tool's words and the instructions name it for model, key, limit and suggestions. Noticed in the same trial.
- [An old way in stays open] → Test: "the key screen can't change a chat that works", and one that the removed addresses get 404.
- [The PIN is guessed] → Tests: "guessing the PIN is slow", "the wait for a PIN grows", "many PINs at once are still counted".
- [Suggestions show a guest which guess was right] → Test: "the suggestions can't tell a guess from the PIN".
- [A guest keeps the owner out with wrong PINs, for as long as they go on] → Accepted, and said in the README, with the way over `ssh`. The log says `Chat: a wrong PIN for the settings.`
- [A box without a PIN can be changed by anyone] → It can be changed by nobody. Test: "a box without a PIN changes no settings".
- [An update loses the key, or stops for an answer] → Test: "a box that had a PIN keeps its chat", and the rehearsal's setup, which has nobody to answer.
- [A company refuses a good key for a moment, and the chat is gone] → Tests: "a key that is accepted again brings the chat back", "other trouble doesn't ask for a key", "a late refusal of the old key doesn't touch the new one".
- [The account is out of credit, or the model is gone, and the settings can't be reached] → Accepted, with the way over `ssh`. The conversation says which it is.
- [The phone's browser offers to save the PIN as a password] → Accepted: it is the owner's phone. The fields ask it not to.
- [The PIN is read on the home network as it is sent] → Accepted, and said in the README, as for the key.

## Decided while building

- **The log hides before it cuts.** A text over 4000 letters is cut in the kept conversation. The key, then the PIN, are taken out of the whole text first, or a cut through one would leave its first digits. The PIN is hidden only as a number of its own, not inside a longer one, also where a tool was given it as a number.
- **`GET /api/chat`** says `refused` in words (`Anthropic no longer accepts the box's key.`) and the company, so the key screen shows both. No address gives the key's last 4 letters any more.
- **Taking the chat off** answers `{ off: true, message }`, so the page can say the message once it is on the key screen.
- **An empty PIN** is refused and not counted as a wrong one.
- **A key typed in the form** can't reach another company: a change of company ends every conversation, so every open form is closed.
- **An open key screen** goes when the page is opened again or **Set up the chat** is tapped, not by itself when the company accepts the key again. Accepted.
- **When the model that was saved is gone**, the key screen keeps the limit and the number of questions, as it doesn't show them.
- **A refusal that isn't one.** When a question is refused and `check` then accepts the key, or can't be reached, the chat says `Anthropic refused the question. Try again in a minute, or look at the account there.` and stays.
- **A picture that didn't come** was asked for again on the way back from the settings page. Now it is whenever the page reads the conversation again, such as when it is opened again.
- **At a used-up daily limit** nobody can ask for the form, as asking needs the AI. The owner raises it the day after, or over `ssh`.

## Implementation review

An independent reviewer tried to get at the PIN, the key, or a change without the PIN, on January 2, 2027. Nothing was blocking, and no way in was found. What it found is fixed:

- **The box's log is public, and the AI may repeat a PIN someone typed to it in a tool call.** Every number of 4 digits or more is now `[number]` in the log's lines for the chat's own calls, so a right one looks like a wrong one. Test: "a PIN the AI repeats to a tool isn't in the log for everyone".
- **Three guards had no test that failed without them:** a key saved while the old one is looked at, or while it is tried again, and a key for another company. The first two have tests now. The last guard could never be reached, and is gone.
- **Words** in the README and the guide: the way out of the wait, and why the key screen comes back.

Left as it is: the count of wrong PINs is in memory, so a guest who could make the player stop over and over would get 5 tries each time. No way to do that is known.

## Getting it onto the box

Setup is run again: `cd ~/tvBox && git pull && sudo bash scheduler/setup.sh`, on the owner's yes, and tvbox2 on its own. It makes the PIN. The owner reads it themself: `ssh <box> cat video-scheduler/chat-pin`. An agent that runs setup doesn't read that file, and `AGENTS.md` says so.

The rehearsal runs `setup.sh` and `website.js`, which this touches. In `inside.sh`:
- "a key that can't be checked is refused in words" sends the PIN from the file.
- New: "setup makes a PIN only its user can read", "setup says where the PIN is and not what it is", "a second setup keeps the PIN", "a key without the PIN is refused".

Afterwards: ask `Change the model` on a phone. The form opens, a wrong PIN is refused, and the right one saves.

**To raise a limit that is used up**, over `ssh`: stop the player (`sudo systemctl stop tvbox`), change `"limit"` in `~/video-scheduler/chat.json`, and start it again. **To start over with a key** when the AI can't be asked for another reason: delete `chat.json` and run `sudo systemctl restart tvbox`; the key screen comes. The guide gets both.

**Going back:** the version before ignores `chat-pin`, and reads the same `chat.json`.

## Design review

An independent reviewer read the plan against the code on January 2, 2027, before anything was built, and had 18 findings, 4 of them blocking. All are settled above.

- **Blocking.** Hiding only the right PIN in the kept questions would have let the suggestions tell a guest which guess was right: now every long number is hidden from them alike. What an open chat does while the key is refused wasn't said: 403, and the key screen. A refused key sent again would have been saved unchecked: now always checked. Three refusals could never have been said in the words the specs had: the words, and the check of an empty PIN, were changed.
- **Warnings.** A key that can't use the fixed model (the others are tried); no credit or a model that is gone (accepted, with a way over `ssh`); 403 taken for a bad key (looked at twice); a late answer about the old key; a PIN file that setup would never have mended; the hidden PIN spoiling the log's times; how long a guest can keep the owner out; `#edit=` in `list_pages`; the words about deleting the key, which would have been lost.
- **Suggestions.** All taken: a form's general rule now excepts secrets, `setup.sh`'s list of files, the words of a closed form, the 10-minute timer in the tests. A half-filled form lost to a refused key is accepted.
