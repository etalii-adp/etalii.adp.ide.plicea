/* A TypeScript component, as the catalogue has it: its sources, tests and stories on a canvas, and what the compiler of
   TypeScript finds wrong in them, wherever Plicea runs, and the build of its own package.json on a person's own computer
   (etalii.adp spec 124). */
import type { ToolDiscovery, ToolIo, ToolKind, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

export const kind = {
  name: 'component-typescript',
  formerly: ['tscomponent', 'component-tscript'],
  label: 'TypeScript component',
  icon: 'puzzle',
  colour: 'blue',
  takes: ['source-typescript', 'structure-group'],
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
  { tool: 'ide-problems' },
  { tool: 'ide-settings' },
  { tool: 'ide-symbols' },
  { tool: 'collaborate', optional: true },
  { tool: 'ide-collaboration' },
  { tool: 'ide-shell' },
  { tool: 'ide-hierarchy' },
  { tool: 'ide-io' },
  { tool: 'ide-debug' },
  { tool: 'library-nodejs' },
  { tool: 'library-typescript' },
  { tool: 'ide-console' },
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
