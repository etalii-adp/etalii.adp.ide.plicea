/* GitHub Actions, as the catalogue has it: a workflow of GitHub Actions on a canvas, one canvas a file. The file is
   GitHub's own, .github/workflows/<name>.yml, read and changed where it is, so that GitHub runs what the canvas shows. */
import type { ToolDiscovery, ToolKind, ToolNeed, ToolPlace, ToolShared } from '../../../../../core/platform/kind';

export const kind = {
  name: 'ghactions',
  called: 'github-actions',
  label: 'GitHub Actions',
  icon: 'flow',
  colour: 'blue',
  stored: '.yml',
  also: ['.yaml'],
  tool: 'ghactions',
  word: 'Diagram',
  files: true,
  text: true,
  adopts: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 901;
/* the system tools of the IDE it reaches (src/core/loader/system.ts) */
export const needs = [
  { tool: 'ide-shell', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-problems', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-symbols', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-links', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-collaboration', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-agent', range: '>=0.0.1 <1.0.0', optional: true },
  { tool: 'collaborate', range: '>=0.0.1 <1.0.0', optional: true },
] as const satisfies readonly ToolNeed[];

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'run',
  about: 'See and change a GitHub Actions workflow on a canvas: what starts it, its jobs and their steps.',
  keywords: ['github', 'actions', 'workflow', 'ci', 'cd', 'pipeline', 'build', 'deploy', 'yaml', 'yml'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared), what a new item starts with taken from its disk/ folder: gathered by tools.mjs. */
export const tool = { kind, at, needs, runsOn, discovery } satisfies ToolShared;
