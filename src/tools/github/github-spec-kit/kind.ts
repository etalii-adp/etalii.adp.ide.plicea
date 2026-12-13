/* A Spec Kit project, as the catalogue has it: one .speckit.yaml file that names the folder of a GitHub Spec Kit project
   (its .specify/ and specs/ folders), shown as a designer of its features, documents and tasks (etalii.adp spec 112).
   It is a tool of the GitHub set, for formats of GitHub's ecosystem, and none of ADP's own. */
import type { ToolKind, ToolNeed } from '../../kind';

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
/* the system tools of the IDE it reaches (src/tools/system.ts) */
export const needs = [
  { tool: 'ide-shell', min: '0.0.1', max: '1.0.0' },
  { tool: 'ide-hierarchy', min: '0.0.1', max: '1.0.0' },
  { tool: 'ide-problems', min: '0.0.1', max: '1.0.0' },
  { tool: 'ide-symbols', min: '0.0.1', max: '1.0.0' },
  { tool: 'ide-collaboration', min: '0.0.1', max: '1.0.0', optional: true },
  { tool: 'collaborate', min: '0.0.1', max: '1.0.0', optional: true },
] as const satisfies readonly ToolNeed[];
