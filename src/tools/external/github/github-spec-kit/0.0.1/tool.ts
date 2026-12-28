/* A Spec Kit project, as the catalogue has it: one .speckit.yaml file that names the folder of a GitHub Spec Kit project
   (its .specify/ and specs/ folders), shown as a designer of its features, documents and tasks (etalii.adp spec 112).
   It is a tool of the GitHub set, for formats of GitHub's ecosystem, and none of ADP's own. */
import type { ToolDiscovery, ToolKind, ToolNeed, ToolPlace, ToolShared } from '../../../../../core/platform/kind';

export const kind = {
  name: 'github-spec-kit',
  formerly: ['speckit'],
  label: 'Spec Kit',
  icon: 'clipboard',
  colour: 'purple',
  stored: '.speckit.yaml',
  tool: 'github-spec-kit',
  word: 'Designer',
  adopts: true,
  files: true,
  text: true,
  everywhere: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue: after the kinds of ADP's own set */
export const at = 900;
/* the system tools of the IDE it reaches (src/core/loader/system.ts) */
export const needs = [
  { tool: 'ide-shell', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-hierarchy', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-problems', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-symbols', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-collaboration', range: '>=0.0.1 <1.0.0' },
  { tool: 'collaborate', range: '>=0.0.1 <1.0.0', optional: true },
  { tool: 'library-markdown', range: '>=0.0.1 <1.0.0' },
  { tool: 'library-designers', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-agent', range: '>=0.0.1 <1.0.0', optional: true },
] as const satisfies readonly ToolNeed[];

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'specify',
  about: 'Follow the features of a GitHub Spec Kit project, from specification to finished tasks.',
  keywords: ['specification', 'plan', 'tasks', 'spec-driven development', 'GitHub', 'features', 'progress'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared), its form on disk, what a new item starts with and what it brings the New Project wizard taken from its disk/ folder: gathered by tools.mjs. */
export const tool = { kind, at, needs, runsOn, discovery } satisfies ToolShared;
