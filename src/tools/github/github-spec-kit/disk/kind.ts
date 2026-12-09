/* A Spec Kit project, as the catalogue has it: one .speckit.yaml file that names the folder of a GitHub Spec Kit project
   (its .specify/ and specs/ folders), shown as a designer of its features, documents and tasks (etalii.adp spec 112).
   It is a tool of the GitHub set, for formats of GitHub's ecosystem, and none of ADP's own. */
import type { ToolKind } from '../../../kind';

export const kind = {
  name: 'speckit',
  called: 'github-spec-kit',
  label: 'Spec Kit',
  icon: 'clipboard',
  colour: 'purple',
  stored: '.speckit.yaml',
  tool: 'speckit',
  word: 'Designer',
  adopts: true,
  files: true,
  text: true,
  everywhere: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue: after the kinds of ADP's own set */
export const at = 900;
/* the tools it is made of: it is shared through collaborate (etalii.adp spec 113, FR-016) */
export const needs = ['collaborate'];
