/* A validation procedure, as the catalogue has it. */
import type { ToolDiscovery, ToolKind, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

export const kind = {
  name: 'quality-procedure',
  formerly: ['procedure'],
  label: 'Validation procedure',
  icon: 'clipboard',
  color: 'green',
  stored: '.procedure.ded',
  tool: 'check',
  word: 'Designer',
  files: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 340;
/* the system tools of the IDE it reaches (src/core/loader/system.ts) */
export const needs = [
  { tool: 'ide-shell' },
  { tool: 'ide-symbols' },
  { tool: 'library-designers' },
  { tool: 'ide-settings' },
  { tool: 'ide-agent', optional: true },
  { tool: 'ide-collaboration' },
  { tool: 'collaborate', optional: true },
] as const satisfies readonly ToolNeed[];

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'specify',
  about: 'Write the rules data must keep to, each with its result.',
  keywords: ['validation', 'data quality', 'rules', 'checks', 'quality'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared), its form on disk, what a new item starts with and what it brings the New Project wizard taken from its disk/ folder: gathered by tools.mjs. */
export const tool = { kind, at, needs, runsOn, discovery } satisfies ToolShared;
