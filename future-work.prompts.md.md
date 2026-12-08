<!-- ded: 0.2 designer: etalii/prompt-queue -->
# Next for the agent

<!-- Each item under Prompts is one prompt to give an AI: [ ] prepared, [ ] with (processing) after its type being processed, [x] processed. Its type is the bold text after the box, its prompt the lines indented under it. Leave line 1 as it is. -->

- Description: What we ask the coding agent next on the Atlas Platform.
- Target: Claude Code in the Atlas Platform repository
- Preamble: Work on these one after another, and open one pull request for each.

## Prompts

- [x] **Fix**
  Correct the spelling of "outage" on the start page of the portal.
- [ ] **Docs** (processing)
  Describe the new outage map in the README: what it shows, where its data comes from and how often it refreshes.
- [ ] **Feature**
  Add a filter to the outage map, with two choices:

  - by region
  - by severity

  Keep the filter in the address of the page, as in this call:

  ```ts
  filter({ region: 'North', severity: 'major' })
  ```
- [ ] **Test**
  Add an end-to-end test that opens the outage map, filters it by region and checks that only that region's outages show.
- [ ]
  Explain in two sentences why the nightly import took twice as long yesterday.
- [ ] **dfgdfg**
  dsfgdfgdfg
