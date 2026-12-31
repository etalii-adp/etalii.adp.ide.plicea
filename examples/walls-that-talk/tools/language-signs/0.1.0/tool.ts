/* What Sign by Sign says of itself (src/core/platform/kind.ts, ToolShared). The Tool builder writes this file from the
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
  name: 'language-signs',
  label: 'Sign by Sign',
  icon: 'eye',
  colour: 'yellow',
  stored: '.signs',
  tool: 'language-signs',
  word: 'Designer',
  files: true,
  everywhere: true,
  adopts: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue */
export const at = 9000;

/* the tools it is made with */
export const needs = [
  { tool: 'ide-shell' },
  { tool: 'ide-hierarchy' },
  { tool: 'ide-properties' },
  { tool: 'ide-problems' },
  { tool: 'ide-settings' },
  { tool: 'ide-symbols' },
  { tool: 'ide-collaboration' },
  { tool: 'ide-agent', optional: true },
  { tool: 'collaborate', optional: true },
  { tool: 'ide-toolbox' },
] as const satisfies readonly ToolNeed[];

/* what a person finds it by */
export const discovery = {
  purpose: 'data',
  about: 'Reads old writing in a picture sign by sign, keeps the signs and the rules, and writes new sentences with them.',
  keywords: [],
} as const satisfies ToolDiscovery;

/* where it runs */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

export const tool = { kind, at, needs, discovery, runsOn } satisfies ToolShared;
