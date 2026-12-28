/* A graph query, as the catalogue has it. */
import type { ToolDiscovery, ToolKind, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

export const kind = {
  name: 'data-graph-query',
  formerly: ['graphquery'],
  label: 'Graph query',
  icon: 'search',
  colour: 'purple',
  stored: '.gql',
  tool: 'data-graph-query',
  word: 'Editor',
  files: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 130;
/* the tools it depends on, each with the versions that fit and whether it runs without it
   (src/core/platform/kind.ts, ToolNeed; test/tools/removable.mjs) */
export const needs = [
  { tool: 'data-knowledge-graph', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-shell', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-symbols', range: '>=0.0.1 <1.0.0' },
  { tool: 'library-graph-query', range: '>=0.0.1 <1.0.0' },
  { tool: 'library-designers', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-agent', range: '>=0.0.1 <1.0.0', optional: true },
  { tool: 'ide-collaboration', range: '>=0.0.1 <1.0.0' },
  { tool: 'collaborate', range: '>=0.0.1 <1.0.0', optional: true },
] as const satisfies readonly ToolNeed[];

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'data',
  about: 'Ask a knowledge graph a question, and read the answer as a table.',
  keywords: ['graph', 'query', 'search', 'GQL', 'Cypher', 'results'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared), its form on disk, what a new item starts with and what it brings the New Project wizard taken from its disk/ folder: gathered by tools.mjs. */
export const tool = { kind, at, needs, runsOn, discovery } satisfies ToolShared;
