/* An ontology model, as the catalogue has it. */
import type { ToolDiscovery, ToolKind, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

export const kind = {
  name: 'data-ontology',
  formerly: ['ontology'],
  label: 'Ontology model',
  icon: 'graph',
  colour: 'purple',
  stored: ['model.did', 'shapes.ttl'],
  tool: 'data-ontology',
  word: 'Diagram',
  takes: ['data-entity'],
  shownFromText: true,
  holdsFiles: true,
  areas: ['Data'],
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 90;
/* the system tools of the IDE it reaches (src/core/loader/system.ts) */
export const needs = [
  { tool: 'ide-shell', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-hierarchy', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-toolbox', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-symbols', range: '>=0.0.1 <1.0.0' },
] as const satisfies readonly ToolNeed[];

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'data',
  about: 'Draw the types of things in a domain, and how they relate.',
  keywords: ['ontology', 'domain model', 'concepts', 'classes', 'relations', 'semantic', 'SHACL'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

/* what Settings > Tools tags it with (src/core/platform/kind.ts, ToolShared) */
export const tag = 'showcase';

/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared), its form on disk, what a new item starts with and what it brings the New Project wizard taken from its disk/ folder: gathered by tools.mjs. */
export const tool = { kind, at, needs, runsOn, tag, discovery } satisfies ToolShared;
