/* A Sustainable Development Goal Evaluation, as the catalogue has it. */
import type { ToolDiscovery, ToolKind, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

export const kind = {
  name: 'knowledge-sdg-evaluation',
  label: 'SDG evaluation',
  icon: 'goals',
  colour: 'teal',
  stored: '.sdge.adp',
  tool: 'knowledge-sdg-evaluation',
  word: 'Diagram',
  files: true,
  areas: ['Knowledge management'],
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set: after the Tension Graph */
export const at = 379;
/* the tools it depends on (src/core/platform/kind.ts, ToolNeed; test/tools/removable.mjs) */
export const needs = [
  { tool: 'ide-shell' },
  { tool: 'ide-settings' },
  { tool: 'ide-hierarchy' },
  { tool: 'ide-io' },
  { tool: 'ide-problems' },
  { tool: 'ide-symbols' },
  { tool: 'ide-links' },
  { tool: 'ide-collaboration' },
  { tool: 'library-pdf-reader' },
  { tool: 'ide-agent', optional: true },
  { tool: 'collaborate', optional: true },
] as const satisfies readonly ToolNeed[];

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'think',
  about: 'Weigh what a document says against the 17 Sustainable Development Goals and their 169 targets.',
  keywords: ['sdg', 'sustainability', 'sustainable development goals', 'impact', '2030 agenda', 'esg', 'greenwashing'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared), its form on disk, what a new item starts with and what it brings the New Project wizard taken from its disk/ folder: gathered by tools.mjs. */
export const tool = { kind, at, needs, runsOn, discovery } satisfies ToolShared;
