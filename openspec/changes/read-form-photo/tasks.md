# Tasks

It builds on `sign-videos` and is archived after it. It can be built and merged before that.

## 1. Tests first

- [ ] 1.1 The tests' pretend AI can answer a request with a picture, and the made-up plant design is there
- [ ] 1.2 Each scenario in `specs/` has a test with its exact name, in the file design.md gives. Verify with `node openspec/check-scenarios.js read-form-photo`, and that each fails for the reason it should

## 2. The box

- [ ] 2.1 `reads` in `page_form.js`, `form.js` and the espresso station's design. Verify "every design's photos fill in fields of their own section"
- [ ] 2.2 The Port and both adapters: pictures beside the words of a question, with the exact request in each adapter's test
- [ ] 2.3 `photo_reading.js`: the request, the one tool, the checks, the money, the clock and the log; in `setup.sh`'s list of files too
- [ ] 2.4 `POST /api/chat/form/read` in `chat.js`, with the reading kept on the photo. Verify "a photo asked about twice is read once"

## 3. The phone

- [ ] 3.1 `TextPart` shows a value that changes under it. Verify by reading the visible field, and by typing in it after
- [ ] 3.2 The hub: which fields the person changed and which photos were dealt with, kept with the form's values
- [ ] 3.3 Asking for the reading once a photo is there and when a form opens again, filling in, and dropping what comes too late
- [ ] 3.4 The words under the picture, as a live region, and the mark at each field that wasn't found
- [ ] 3.5 The key screen's sentence
- [ ] 3.6 Build the app

## 4. Words

- [ ] 4.1 The README's part on the cafe sign, and the skills

## 5. Checks

- [ ] 5.1 All tests, the rehearsal with its new check, `check-scenarios.js` and `openspec validate --strict`
- [ ] 5.2 Take out each guard by hand once (typed words kept, the limit, the one tool, read once) and see a test fail
- [ ] 5.3 An independent review of the code
- [ ] 5.4 Pictures of the form while it reads and after, for the owner

## Workflow follow-up

- [ ] 6.1 After merging, on the owner's yes: setup on tvbox
- [ ] 6.2 After the owner's first real bags: read in the log how many fields were found
