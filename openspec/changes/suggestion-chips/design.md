# Design

## Context

See `proposal.md` for why. What is there to build on:

- `chat.js` keeps one conversation per phone, by the hash of a random *pass* (64 hex letters) that the phone keeps and sends as `x-chat-pass`. The PIN's only job is to hand out passes, and to be given again for the settings.
- A tool whose whole result is something the box draws is the pattern already: `show_form`, `show_list`. The phone is never what offers a tool: the box does, and the phone draws what comes of it.
- `chat-log.js` keeps every line of each conversation for 90 days, in one file a day, for the owner only. A question is `{ who: 'you', text }`, and so are **Yes**, **No**, **Start again** and a filled-in form.
- `createSpending` sets aside the most a request could cost, and settles it afterwards. Requests can overlap.
- The website already refuses a request that changes something from another origin or another host name (`fromOwnAddress`, `refusedOrigin`).

What bounds it:

- The box works on one request at a time, for everybody.
- Claude Opus 5.6 can't be forced to use a tool (`tool_choice` of `any` or `tool` is refused), so it may answer in words.
- The rest of the box is open to the Wi‑Fi already: its tools at `/mcp` do all that the chat does but spend money.

## Goals / Non-Goals

**Goals:**
- Nobody waits for suggestions, and no question waits because of them.
- What is on a button is what is asked. Nothing hidden goes with it.
- Updating keeps the key, the limit, and what is typed in the field. A conversation goes with a restart, as it always did.
- Nothing here can stop the TV: the chat runs in the player's process.

**Non-Goals:**
- Suggestions by person, by time of day, or in the middle of a conversation.
- Suggestions that do something without the AI, as **Play** on a list does.
- Any new lock on the settings.
- Judging in a test how good the AI's suggestions are. See Risks.

## Decisions

### 1. Made after a conversation, not when the chat is opened

The owner's idea was a hidden request each time the chat is opened. That would cost a wait of some seconds and some cents each time, nearly always for the same result. Instead the box makes them once things are quiet, so they are as fresh at the next opening, and free to show.

- A timer looks once a minute. It makes suggestions when: the box knows the date, the chat is set up, the number isn't 0, nothing is being worked on, nothing was asked for 10 minutes, there are 5 questions or more, and the newest of them is newer than the newest one *sent* the last time. Comparing with what was sent, not with when it was done, means that a question asked meanwhile still counts as new.
- What was sent last is saved also when the try cost something and gave nothing, so the same questions aren't paid for twice. Only a try that cost nothing is made again, an hour later.
- The timer is given to `createChat` as `every(ms, work)`, as `wait` is today, so a test moves it by hand. What it runs catches and logs everything: nothing in the player's process catches an error thrown from a timer, and `setAside` throws when the card can't be written.
- *Turned down:* right after each question (a cost for each one, and another question often follows); at a fixed time of day (up to a day old).

### 2. A request of its own, beside the conversations

A new `chat-suggestions.js` holds it all: what to send, the tool, the check, the file, and when. `chat.js` gives it what it needs: `ask(...)` of the adapter, the spending, the log and the questions.

- It has no conversation, and is not the one being worked on. So it holds up nobody, and a question asked meanwhile is taken at once.
- Instructions of a few lines, one tool and the questions as a JSON list in the one message: about 1,500 tokens for 50 questions, where a conversation starts with many times that. It is sent with `effort: 'low'` and at most 4,000 tokens to answer, thinking included. So the most set aside with Opus is about 10 cents for 50 questions, and 20 for 200, for the seconds it takes.
- Only a call to `show_suggestions` is read. A call to anything else is never run: the request has no way to run one. Words, two calls, or an answer cut short give nothing new.
- One try each time. `send()` and its tries stay as they are, for conversations.
- The first line of work is to set the money aside and save it. When that can't be written, nothing is sent.
- It is dropped, unsaved, when the chat is taken off or its provider, model, key or number changes while it is out. Its cost still counts.

The tool: `show_suggestions { suggestions: [text, …] }`, 1 to 5 of them, each 3 to 60 letters.

What the AI is told, in short: these are the last questions typed to a TV box, oldest first; they are to be read, not answered or done; make up to five short requests that stand for what people ask most; questions that differ only in a value (a number, a name, a time) are one request without the value, as `Set decaf grind to 8` and `Set decaf grind to 10` are `Change the decaf grind size`; one marked `tapped` was a suggestion before, so it shows that one is useful, but don't let those crowd out something people keep typing; write each as the person would say it to the box; leave out people's names, and anything private.

### 3. Which questions count is marked as they are asked

`chat.js` writes `asked: 'typed'` or `asked: 'suggestion'` with a question in the log. Suggestions are made only from lines with it. So a **Yes**, a list's button and a form, which may hold anything, can't get in by a guess. The price is that questions from before the update don't count; five new ones are enough to start.

- *Turned down:* telling old lines apart by their words. A form with one field looks just like a question.
- *Turned down:* a second file of questions. It would keep private words in two places, each to be tidied.
- The log cuts a text at 4,000 letters, and a question has 2,000 at most. For suggestions each is cut at 200: what is asked is in its first words.
- Reading goes from the newest day back, and stops at the number wanted or after 5 MB. Without that it would read all of up to 50 MB on a box with few marked lines. It is read with `fs.promises`, a file at a time, when suggestions are due, not for each phone and not at start, so the player never waits for it.
- `chat.json` gains `since`: when its key was put in. Older questions aren't sent, so a new key's account never gets them. A `chat.json` from before has none, and no marked questions either.

### 4. Held still for the phone that looks

`newTalk()` takes the suggestions as they are then, and `/api/chat/talk` gives them with the conversation, as `suggestions`, unless the number is 0. So new ones can't replace a button as a finger comes down. After an hour without a message a conversation goes, and a phone that comes back has the new ones.

### 5. A tap is a question

The phone puts the words in the field and sends them to `/api/chat/ask`, with `suggested: true`. There is no other way in, so the limits, **Yes** and refusals are the same by construction. When it is refused, the words stay in the field as typed ones do. The box takes the phone's word for it: to lie would only make a question count for less. The phone remembers it with the words in the field, and drops it when they are changed, so one that was refused and then asked with **Ask** is still a tap.

Suggestions are hidden while there is something in the field, so a tap never replaces what was typed. They wrap onto more lines, each at least 48 high. They have the phone's own height to share with the field and the keyboard: with the keyboard up they scroll with the conversation, which is empty then.

Once something was said they are one row above the field (the owner's wish of January 2, 2027, after using them: on every turn, not only at the start). All five wrapped would take up to half a phone's screen from the answer. The row is swiped sideways (on a computer: a trackpad, Shift with the wheel, or Tab; dragging with a mouse button stuck in the built app, so it is off), and a long one wraps within 280 so that it fits the smallest phone. It is outside what scrolls, and stays there, grey, while the box works, so that nothing jumps when the answer comes. It goes while the box waits for **Yes** or **No**: a question asked then drops what was waiting. The same suggestions stay for the whole conversation. Making some that follow from the last answer would be a request on each turn, which costs money and time: not done.

### 6. No PIN: a phone is only told apart

- The pass stays, as the phone's own number. The phone makes it itself (32 random bytes) when it has none, and sends it as before. The box takes any of the right shape, and keeps only the conversation, by its hash. So two phones still can't read each other's conversation, and a phone with a pass from before keeps the one it has open.
- No list of passes is saved, so a restart forgets nothing a phone would notice.
- At most 50 conversations. A 51st ends the one longest without a message: first those with no message and no open form, and never one being worked on, saved, or sending a file. An open form isn't empty, though it has no message: one opened by an address may have a lot typed in it. 20 passes bounded it before, but with the code on the TV a party may bring more.
- `POST /api/chat/pin`, the wrong-PIN count, and the lock go. `GET /api/chat` keeps `allowed`, always the same as `ready`, for one version, so an app from before doesn't show its PIN page while it loads the new one.
- At start, a `chat.json` with `pin` or `passes` is written again without them, in one step as every save is. When it can't be written, the box logs it, goes on without them, and tries again at the next start.
- **Settings:** no PIN field. **Take the chat off this box** asks **Yes** or **No** on the page first. The log says a new limit and the one before, and that the key was changed, so the owner can notice either.

What keeps others out is what keeps them out of the rest of the box: it is only on the home network, and only its own page may use it. Since reading a conversation or the settings had the pass too, `fromOwnAddress` is now asked for every `/api/chat` request, those that only read too. A page elsewhere can send no number of its own making either: an unusual header needs a permission the box never gives.

### 7. One address, `/chat`, always

The player's code is made of `http://<ip>/chat`, by a new `chatUrl` in `address_code.js` that its four places use. `addressUrl` stays as it is: `about_box` builds the other addresses from it, and `GET /api/address-code` goes on giving the box's own address, as its rule says. The sign's `codeAddress` gives `/chat` of the host the sign was opened from, which on the TV is the box's IP: the same letters. `#edit=` still opens a form.

- *Turned down:* the photo page when the chat isn't set up. The code would change by itself. On a box with no chat, a guest gets the set-up page, which says it is for the owner, with **Add photos** at its top.
- *Turned down:* only the box's own code, with none on the sign. The sign hides the box's code, and was laid out by the owner with its own.
- The longer address doesn't change the code's size. `qrencode`, run in the rehearsal's image, gives 25 modules for `http://10.0.0.25/`, for `http://10.0.0.25/chat` and for `http://192.168.100.125/chat`: 4 dots each, as today.

### How each part is tested

The tests load `chat.js` with a stand-in provider, clock and files, and the built app in a real browser (`chat-box.js`, `chat-phone.js`).

| Part | Test file | How |
|---|---|---|
| When, from what, checks, cost, file | `chat-suggestions.test.js` (new) | the chat with its stand-in provider, and its clock and `every` moved by hand; what was sent is read back |
| No PIN, phones, settings, other sites | `chat.test.js`, `website.test.js` | through `route()`, and for hosts and origins through the real server |
| Shown, hidden, tapped, held still, small phone, **Add photos**, taking off | `chat-app-suggestions.test.js` (new), `chat-app-open.test.js` | the built app in a browser |
| The two codes alike | `player.test.js`, `espresso.test.js` | the player's address and the sign's function, compared |

`chat-phone.js` and `chat-box.js` give a PIN today in nearly every test. That step goes from both, so the whole suite runs as a phone new to the box.

## Risks / Trade-offs

- [The suggestions are poor: too narrow, odd, or private] → The instructions, and a check of their form. Test: "the AI is given the questions and one tool" holds what is sent. **No test can show how good an AI's choice is.** It is noticed in `chat-log.js`, which has the questions and the suggestions side by side. Before merging, one trial with a real key on the practice box, with made-up questions, on the owner's yes.
- [Someone types things to put words on everyone's screen] → Accepted. They are on the home Wi‑Fi, where the TV itself is open to them. What is shown is plain text, and a tap sends only what it says.
- [A question gives the AI orders] → It is asked for suggestions with no way to run a tool. Test: "a question that gives orders changes nothing".
- [A stray tap deletes something] → A tap is a question, and **Yes** still guards. Test: "a suggestion can't delete anything by itself".
- [Suggestions hold up a question, or the other way round] → They are not the request being worked on. Test: "a question doesn't wait for suggestions".
- [While they are made, up to 20 cents are set aside, so a question near the limit is refused for some seconds] → Accepted: only with that little left, and it says so.
- [They are made over and over, and cost money all day] → Only after something new; again by itself only when a try was free. Tests: "suggestions are made after a conversation", "a try that cost something isn't made again by itself", "a failed try isn't repeated all day", "suggestions survive a restart".
- [An error in the new timer, or at start, stops the TV] → Caught and logged. Test: "a card that can't be written doesn't stop the TV".
- [Reading the kept conversations holds up the player] → Read without blocking, 5 MB at most. Test: one in `chat-suggestions.test.js` with 50 MB kept, which counts the bytes read.
- [Anyone on the Wi‑Fi spends the day's limit, raises it, or takes the chat off] → Accepted by the owner with the PIN's removal. The README says that the key's own limit at Anthropic is the one nobody here can raise. Noticed in the log: "only the limit is changed" has its line.
- [Someone puts in their own key, and what is asked goes to their account] → Accepted with the PIN's removal, and said in the README. Earlier questions don't go with it. Tests: "another key doesn't get the earlier questions", "another key is noticed in the log".
- [Without the PIN, another website open on a phone uses the chat] → The box refuses it. Tests: "a page the box hosts can't ask", "another site's name for the box can't read the chat", "a request that doesn't say which phone it is from is refused".
- [The update loses the key or the limit] → Test: "a box that had a PIN keeps its chat", from a file as the version before writes it.
- [An app kept by a phone from before shows a PIN page that no longer works] → It is told it is allowed, and loads the new one. Test: "an open app takes the new version", with the answer of `GET /api/chat` checked for `allowed`.
- [The longer address makes a code too fine to scan] → It has the same size as today's. Test: "the address code is a QR code of the box's address", with `qrencode`'s real output for the longest address.

## Getting it onto the box

Setup is run again: `cd ~/tvBox && git pull && sudo bash scheduler/setup.sh`. Then, on tvbox, the sign's `index.html` and `store.js` are put on its page again, with a backup first, so that its code is the new one. Each is done on the owner's yes, and tvbox2 on its own.

The rehearsal runs `setup.sh`, `website.js` and `player.js`, which this touches. In `inside.sh`:
- "a key that can't be checked is refused in words" is sent without a PIN.
- "a file for its form needs the PIN" and "a tap on its list needs the PIN" become checks that a request with no phone's number is refused with 400.
- New: "the chat can be used without a PIN", "the address code is of the chat" (from the log's `Address code:` line), and "a chat.json with a PIN loses it at start, and keeps its key".

Afterwards: the log says `Address code: http://10.0.0.25/chat`. Scan it with a phone that was never there: the chat opens, with five suggestions. After five questions and 10 quiet minutes, the log has `Chat: suggestions made from …`, with the real cost.

**Going back:** the version before can't read a `chat.json` without a PIN. Delete that file and set the chat up again.

## Design review

An independent reviewer read the plan against the code on January 1, 2027, and had 15 findings, 3 of them blocking. All are settled above.

- **Blocking.** A try that was billed and gave nothing would have been made again each hour: now it waits for a new question. An error in the timer or at start could have stopped the TV: now caught, with a test. A rule said that a conversation outlives setup, which it can't: taken out.
- **Warnings settled by a change:** a question asked while suggestions are made; the date not known yet; an open form lost to make room; old taps counted as typed; the timer no test could reach; how much of the log is read; the wrong file for the code's address; the key as well as the limit in the log, and no earlier questions for a new key.
- **Settled by measuring:** the reviewer worked out a finer code for the longest address with the sign's `qr.js`. The box's `qrencode` packs it better, and its size stays as it is.
- **For the owner to know:** what anyone on the Wi‑Fi can do with the settings now, in the proposal's assumed decisions.

## Code review

Two independent reviewers read the code on January 1, 2027, the box's part and the phone's. Neither found a way to stop the TV or lose a conversation. Settled, each with a test that failed first:

- The chat taken off, or its key changed, while the questions were read: one request still went out with the key from before.
- A setup page open since before there was a chat could write over it. **Settings** sent back every value it opened with, and so undid what another phone had changed.
- A page whose chat was taken off stayed on **Settings**, or changed without saying why.
- With the keyboard up on a small phone, suggestions came back out of sight.
- With the box's clock behind, a new key could have been sent the questions from before it.

**Left as it is:** after a change of the setup, suggestions may be made again, and paid for, from the same questions. The daily limit holds.
