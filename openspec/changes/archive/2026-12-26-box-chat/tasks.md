# Tasks

## 1. Before building

- [x] 1.1 The owner tries the first step, at Anthropic (done in a browser on a computer, not on a phone): signs in, makes a key with a monthly limit, and can copy it. Verify that it works on a phone; if not, change the setup page's steps first.
- [x] 1.2 Check in Anthropic's and OpenAI's documentation the fields sent, how answers end, the errors, what must be sent back for thinking, how tokens are counted, what each keeps and for how long, and the prices. Verify that each one design.md names is right, or correct it.
- [x] 1.3 An independent reading of the Port in design.md against both companies' formats. Verify that each finding is settled in the plan before the tests are written.

## 2. Failing tests first

- [x] 2.1 `chat.test.js`: a made-up adapter for the core, a stand-in `fetch` for each real one, and one for the timers; then one test for each scenario in `box-chat`. Verify that each fails when what it is about is broken (7.2).
- [x] 2.2 The scenarios in `mcp.test.js`, `website.test.js` and `espresso.test.js`. Verify that `node openspec/check-scenarios.js box-chat` finds none missing.

## 3. Setup, the PIN and the limit

- [x] 3.1 `chat-port.js`: what is sent, and the checks on what comes back. Verify that its tests pass, and that an adapter giving something else is caught and said as trouble.
- [x] 3.2 `chat-anthropic.js`: its models and `check`. Verify that the tests on keys pass.
- [x] 3.3 `chat.js`: the key's file, checking a key, the PIN and passes, changing and taking off. Verify that the tests on setup, the key and the PIN pass.
- [x] 3.4 The day's sum: setting aside, correcting, the clock, a card that can't be written. Verify that the tests on the limit pass.

## 4. The conversation

- [x] 4.1 `mcp.js`: `tools`, `introduce()` and `call()` for the box itself, and `turned` as a number. Verify that every test in `mcp.test.js` passes unchanged but for 2.2.
- [x] 4.2 The loop, with `chat-anthropic.js`'s `ask`: questions, tools, pictures, trouble, one at a time. Verify that their tests pass.
- [x] 4.3 Asking first. Verify that its tests pass, and that a made-up destructive tool with no words is refused.

## 5. The second adapter

- [x] 5.1 `chat-openai.js`, straight after the first. Verify that every `every provider` test passes for both, and that `git diff` shows no change to `chat.js` or `chat-port.js`; if one was needed, put the Port right in design.md too.
- [x] 5.2 With a real key: one request with Anthropic's adapter where a call's arguments can't be read, sent back. Verify that it is taken, and write the answer in design.md.

## 6. The pages

- [x] 6.1 `chat-page.js`: setup, PIN, conversation, **Yes** and **No**; `/chat` in `website.js`. Verify that its tests pass, and in a browser at phone size against the stand-in.
- [x] 6.2 **Ask the box** in the sign's phone app. Verify that its test passes.
- [x] 6.3 `setup.sh` copies all five files. Verify that `setup.test.js` passes.
- [x] 6.4 README in plain words (setting it up, what it costs, what is sent, a forgotten PIN), how to write an adapter, `AGENTS.md` and the guides. Verify that `agents.test.js` passes and the links work.

## 7. Verification

- [x] 7.1 Every test file, `node --check` on the changed files, `node openspec/check-scenarios.js box-chat` and `openspec validate box-chat --strict`.
- [x] 7.2 Break the new code in many small ways, one at a time, in a copy, and confirm that a test notices each.
- [x] 7.3 The rehearsal, with the checks design.md names.
- [x] 7.4 An independent review of the code, for security first.
- [x] 7.5 The trial of Claude's models on the practice box, once the owner has put their key in it and agreed to the cost. Verify with a table of what each got right, its time and its cost; those that passed go on the list, and the owner picks.

## Workflow follow-up

- OpenAI, when the owner wants it: its key made on their phone, the unreadable call (5.2) and the trial (7.5) with its two models; then `openai` goes in `TRIED` in `website.js`, and in the README.
- Done December 26, 2026: setup on both boxes; the owner set the chat up on the cafe's box and says it works on their phone. Its log shows four requests: showing only the cafe's page, going back to the schedule, and two grind changes.
- Done December 26, 2026: the new phone app on the cafe's page, with the owner's yes. Their coffees and pictures are as they were.
- Not seen yet on a real box: saying **No** to a delete. The other box's chat has no key yet.
