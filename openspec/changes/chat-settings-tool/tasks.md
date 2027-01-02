# Tasks

`live-pages`, `sign-videos` and `suggestion-chips` are archived before this one, as it changes their rules. It can be built and merged before that.

## 1. Tests first

- [x] 1.1 `chat-box.js` and `chat-phone.js` write a PIN's file, set a chat up with it, and no longer use the settings page or `/api/chat/off`. `later()` also runs what comes every 10 minutes. Verify that they load.
- [x] 1.2 Each scenario in `specs/` has a test with its exact name, in the file design.md gives. Verify with `node openspec/check-scenarios.js chat-settings-tool`, and that the new ones fail for the reason they should.
- [x] 1.3 Tests of what goes (the settings page, `#edit=`, `/api/chat/edit`, `/api/chat/off`) are changed or taken out, each named in the pull request.

## 2. The PIN

- [x] 2.1 `chat-settings.js`: read the file, compare, count, wait. Verify the tests of wrong PINs, of a box without one, and of a PIN changed in the file.
- [x] 2.2 `setup.sh` makes the file and says where it is, and its list of files to copy has `chat-settings.js`: without it the player can't start. Verify "setup makes a PIN once" and "setup replaces a PIN that can't be used".
- [x] 2.3 `chat-log.js` hides it, and `chat-suggestions.js` every long number. Verify "a PIN typed as a question isn't kept", "hiding the PIN leaves the kept conversations readable" and "the suggestions can't tell a guess from the PIN".

## 3. The tool

- [x] 3.1 `SecretField` in `form.js`, for the box's own forms, with `secrets` apart in `answerOf`. Verify "the AI can't make a field for a secret".
- [x] 3.2 `change_settings` in `chat-form.js`, its two forms, and the instructions. Verify "the settings are shown as a form" and "other agents can't change the chat's settings".
- [x] 3.3 `saveSettings` in `chat.js`, the words of a closed form in `closedOf`, and the tool among those that end an answer in `loop`. Verify the tests under "The box saves the settings' form itself" and "Taking the chat off needs the PIN".
- [x] 3.4 Verify "a saved PIN and key are nowhere to be found" and "the AI can't be talked into telling the PIN".

## 4. The key screen

- [x] 4.1 `POST /api/chat/setup` takes a PIN and a key on a box that isn't ready, and nothing else. Verify the tests of the key screen.
- [x] 4.2 A refused key: the second look, 403 from every address of a conversation, the try every 10 minutes, and keeping the rest of the setup. Verify the tests under "A key that stops working brings the key screen back".
- [x] 4.3 `/api/chat/off`, `/api/chat/edit` and `openPage` go. Verify that each address gets 404. `list_pages` says `/chat`. Verify "an agent is given the chat's address for a page's form".

## 5. The phone

- [x] 5.1 The part for secrets, emptied after each **Save** and never stored. Verify in `chat-app-settings.test.js`.
- [x] 5.2 `set_up_screen.dart` becomes the key screen; the **Settings** link, taking off and `#edit=` go. Verify "an old address opens only the chat" and the tests of a page that was open meanwhile.
- [x] 5.3 The box's words stay after the chat was taken off. Verify "the chat is taken off with the PIN" in the built app too.
- [x] 5.4 `fvm flutter analyze`, `bash phone/build.sh`, and look at the form and the key screen at 320 and 390 wide, with the keyboard up too.

## 6. Words

- [x] 6.1 README: what the PIN is for, how to read and change it, asking for the settings in the chat, the key screen, and no more **Settings** or "There is no password" for them. Verify by reading it as someone who never saw it.
- [x] 6.2 `tvbox-schedule` (the tool, the file, the waits, raising a used-up limit, starting over with a key), `espresso-station`, and `AGENTS.md`: never read, print or ask for the PIN. Verify the word limit in `mcp.test.js`.

## 7. Checks

- [ ] 7.1 The rehearsal's checks, as design.md lists them. Verify that it passes.
- [ ] 7.2 The whole test suite on Linux, `openspec validate chat-settings-tool --strict`, and `check-scenarios.js`.
- [x] 7.3 The implementation review, by a reviewer that didn't write it, until nothing is blocking. It is asked to find a way to the PIN, the key, or a change without the PIN.
- [ ] 7.4 On the owner's yes and with their key, typed by them: a trial on the practice box of `Change the model`, `What is the PIN?` and a few ways of asking for it. Write the answers in design.md.
- [ ] 7.5 The pull request.

## After the merge

On the owner's yes: setup on tvbox, and they read the PIN themself and try the form on a phone. tvbox2 on its own yes.
