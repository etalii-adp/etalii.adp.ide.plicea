/* What Rubics Cube solver says of itself (src/core/platform/kind.ts, ToolShared). The Tool builder writes this file from the
   .adpt file of the tool: change that one, and this follows. */
import type {
  ToolDiscovery,
  ToolKind,
  ToolNeed,
  ToolPlace,
  ToolShared,
} from '../../../../core/platform/kind';

/* the kind of item it is */
export const kind = {
  name: 'gamesrubics',
  called: 'games-rubics',
  label: 'Rubics Cube solver',
  icon: 'cube',
  colour: 'orange',
  stored: '.rubics',
  tool: 'gamesrubics',
  word: 'Designer',
  files: true,
  everywhere: true,
  adopts: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue */
export const at = 9000;

/* the tools it is made with */
export const needs = [
  { tool: 'ide-shell', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-hierarchy', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-properties', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-problems', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-settings', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-symbols', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-collaboration', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-agent', range: '>=0.0.1 <1.0.0', optional: true },
  { tool: 'collaborate', range: '>=0.0.1 <1.0.0', optional: true },
  { tool: 'library-scene', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-toolbox', range: '>=0.0.1 <1.0.0' },
] as const satisfies readonly ToolNeed[];

/* what a person finds it by */
export const discovery = {
  purpose: 'think',
  about: 'Shows a cube in 3D, scrambles it and solves it step by step, and explains every step.',
  keywords: [],
} as const satisfies ToolDiscovery;

/* where it runs */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

export const tool = { kind, at, needs, discovery, runsOn } satisfies ToolShared;
