/* What Leonida Scout says of itself (src/core/platform/kind.ts, ToolShared). The Tool builder writes this file from the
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
  name: 'gamesleonida',
  called: 'games-leonida',
  label: 'Leonida Scout',
  icon: 'compass',
  colour: 'purple',
  stored: '.leonida',
  tool: 'gamesleonida',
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
  purpose: 'map',
  about: 'Keeps my own finds and routes on the real map of the game, and finds a place back from what I saw there.',
  keywords: [],
} as const satisfies ToolDiscovery;

/* where it runs */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

export const tool = { kind, at, needs, discovery, runsOn } satisfies ToolShared;
