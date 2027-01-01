/* A component, as the catalogue has it. */
import type { ToolDiscovery, ToolKind, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

export const kind = {
  name: 'component-web',
  formerly: ['component'],
  label: 'Component',
  icon: 'puzzle',
  color: 'purple',
  stored: ['component.ded', 'component.tsx', 'component.css'],
  tool: 'form',
  word: 'Designer',
  files: true,
  holdsFiles: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 240;
/* the system tools of the IDE it reaches (src/core/loader/system.ts) */
export const needs = [
  { tool: 'ide-shell' },
  { tool: 'ide-hierarchy' },
  { tool: 'ide-symbols' },
  { tool: 'library-designers' },
  { tool: 'ide-settings' },
  { tool: 'ide-agent', optional: true },
  { tool: 'ide-collaboration' },
  { tool: 'collaborate', optional: true },
] as const satisfies readonly ToolNeed[];

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'app',
  about: 'Design one part of a user interface: what it takes, its code and its styles.',
  keywords: ['web', 'UI', 'component', 'design system', 'React', 'frontend'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared): gathered by tools.mjs. */
export const tool = { kind, at, needs, runsOn, discovery } satisfies ToolShared;
