/* Scribbles, as the catalogue has it: a surface to draw on by hand. */
import type { ToolDiscovery, ToolKind, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

export const kind = {
  name: 'knowledge-scribbles',
  formerly: ['scribbles'],
  label: 'Scribbles',
  icon: 'brush',
  colour: 'orange',
  stored: '.adp',
  tool: 'knowledge-scribbles',
  word: 'Diagram',
  files: true,
  areas: ['Knowledge management'],
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 400;
/* the system tools of the IDE it reaches (src/core/loader/system.ts) */
export const needs = [
  { tool: 'ide-shell' },
  { tool: 'ide-hierarchy' },
  { tool: 'ide-properties' },
  { tool: 'ide-toolbox' },
  { tool: 'ide-collaboration' },
  { tool: 'ide-agent', optional: true },
  { tool: 'collaborate', optional: true },
  { tool: 'ide-settings' },
  { tool: 'ide-links' },
  { tool: 'library-shapes' },
] as const satisfies readonly ToolNeed[];

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'think',
  about: 'Sketch freely with a pen, shapes, memos and lines.',
  keywords: ['whiteboard', 'drawing', 'sketch', 'pen', 'sticky notes', 'brainstorm', 'shapes'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared), its form on disk, what a new item starts with and what it brings the New Project wizard taken from its disk/ folder: gathered by tools.mjs. */
export const tool = { kind, at, needs, runsOn, discovery } satisfies ToolShared;
