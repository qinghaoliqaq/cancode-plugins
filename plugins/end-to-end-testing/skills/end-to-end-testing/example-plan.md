# Tasks list: end-to-end plan

An example of the format, for a made-up website. Copy its shape, not its steps.

- App: http://localhost:3000
- Browser: Safari
- Copy: local, with the seed data (`npm run seed`)
- Start state: the dev server is running; signed in as `tester@example.test`; the list is empty
- Never: the Settings page, or any account other than the test one

## 1. Add a task
1. Click the "New task" field → the cursor is in the field
2. Type "E2E task 1216-1430" and press Return → the list's first row reads "E2E task 1216-1430"
3. Look at the counter under the list → it reads "1 task left"
Ends with: the task is in the list and the field is empty again

## 2. An empty task is refused
1. Click the "New task" field and press Return with nothing typed → no row is added
2. Look under the field → it reads "Type a task first"
Ends with: the counter still reads "1 task left"

## 3. A finished task stays finished
Needs: case 1
1. Click the checkbox of "E2E task 1216-1430" → the row is struck through and the counter reads "0 tasks left"
2. Reload the page (cmd+R) → the row is still struck through
Ends with: the counter reads "0 tasks left" after the reload

## 4. Delete a task
Needs: case 1
Risk: deletes the task made in case 1 (local data only)
1. Click "Delete" in the row of "E2E task 1216-1430" → a dialog asks "Delete this task?"
2. Click "Delete" in the dialog → the row is gone and the list reads "Nothing to do"
Ends with: the list is empty, as at the start
