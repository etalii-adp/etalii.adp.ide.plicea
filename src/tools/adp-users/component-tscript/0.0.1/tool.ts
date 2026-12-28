/* A TypeScript component, as the catalogue has it: its sources, tests and stories on a canvas, and what the compiler of
   TypeScript finds wrong in them, wherever Plicea runs, and the build of its own package.json on a person's own computer
   (etalii.adp spec 124). */
import type { ToolDiscovery, ToolIo, ToolKind, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

export const kind = {
  name: 'component-tscript',
  formerly: ['tscomponent'],
  label: 'TypeScript component',
  icon: 'puzzle',
  colour: 'blue',
  takes: ['source-tscript', 'structure-group'],
  holdsFiles: true,
  holdsGroups: true,
  /* its build is started from the run widget of the title bar (client/runs.ts) */
  run: 'started',
  outputs: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 250;

/* the tools it depends on (src/core/platform/kind.ts, ToolNeed) */
export const needs = [
  { tool: 'ide-problems', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-settings', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-symbols', range: '>=0.0.1 <1.0.0' },
  { tool: 'collaborate', range: '>=0.0.1 <1.0.0', optional: true },
  { tool: 'ide-collaboration', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-shell', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-hierarchy', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-io', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-debug', range: '>=0.0.1 <1.0.0' },
  { tool: 'library-nodejs', range: '>=0.0.1 <1.0.0' },
  { tool: 'library-typescript', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-console', range: '>=0.0.1 <1.0.0' },
] as const satisfies readonly ToolNeed[];

/* what it reaches beyond the project's files: Node.js, which installs its packages (with npm, pnpm or yarn) and runs its
   build script */
export const io = { commands: ['node', 'npm', 'pnpm', 'yarn'] } as const satisfies ToolIo;

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'code',
  about: 'See the parts of a TypeScript component, what the compiler finds wrong in them, and build it.',
  keywords: ['TypeScript', 'component', 'compiler', 'type check', 'build', 'React', 'npm', 'library'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared): gathered by tools.mjs. */
export const tool = { kind, at, needs, io, runsOn, discovery } satisfies ToolShared;
