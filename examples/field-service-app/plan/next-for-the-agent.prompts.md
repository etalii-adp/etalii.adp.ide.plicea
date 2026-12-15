<!-- ded: 0.2 designer: etalii/prompt-queue -->
# Next for the agent

<!-- Each item under Prompts is one prompt to give an AI: [ ] prepared, [ ] with (processing) after its type being processed, [x] processed. Its type is the bold text after the box, its prompt the lines indented under it. Leave line 1 as it is. -->

- Description: What we ask the coding agent next on the field service app.
- Target: Claude Code in the field-service-app repository
- Preamble: Work on these one after another, keep every screen working offline, and open one pull request for each.

## Prompts

- [x] **Feature**
  Show the number of visits that wait to be sent as a badge at the top of the planning, as task T006 of `specs/001-offline-planning/tasks.md` says.
- [ ] **Feature** (processing)
  Refuse to close a visit while a photo its kind asks for is missing, and say which photo. This is task T003 of `specs/002-photo-evidence/tasks.md`.
- [ ] **Feature**
  Send photos in a second lane of the sync queue, after every visit that waits:

  - visits first, oldest first
  - photos last, oldest first

  Keep both lanes on the device through a restart of the app.
- [ ] **Test**
  Add an end-to-end test that closes three visits in flight mode, restarts the app, goes back online and checks that the planners received all three in the order they were closed.
- [ ] **Fix**
  The tick boxes of the step list are too small to hit with gloves on. Make every tap target at least 12 mm high, as the theme's touch target says.
- [ ]
  Explain in two sentences why the sync queue sent one visit twice on 28 November.
