/* The example of the prompt queue's file contract (etalii.adp spec 111), which the tests of the tool read. */
/* the example of the contract, section 1 */
export const EXAMPLE = `<!-- ded: 0.2 designer: etalii/prompt-queue -->
# Next for the agent

<!-- Each item under Prompts is one prompt to give an AI. Leave line 1 as it is. -->

- Description: What we ask the agent next on the Atlas Platform.
- Target: Claude Code in etalii.adp.ide.plicea
- Preamble: Work on these one after another; open one pull request for each.

## Prompts

- [x] **Fix**
  Correct the typo on the start page.
- [ ] **Docs** (processing)
  Describe the new outage map in the README.
- [ ] **Feature**
  Add a filter to the outage map:

  - by region
  - by severity

  \`\`\`ts
  filter({ region: 'North' })
  \`\`\`
- [ ]
  A prompt without a type.
`;
