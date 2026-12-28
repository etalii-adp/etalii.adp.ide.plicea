/* A SPARQL query, as the catalogue has it (Peter, 2026-12-26): one file of text, opened in the code editor. What is wrong in
   it, what a place may hold and what is at a place come from the SPARQL language (language-sparql), which serves its files. */
import type { ToolDiscovery, ToolKind, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

export const kind = {
  name: 'data-query-sparql',
  formerly: ['sparqlquery'],
  label: 'SPARQL query',
  icon: 'code',
  colour: 'purple',
  stored: '.rq',
  also: ['.sparql'],
  tool: 'code',
  word: 'Editor',
  files: true,
  adopts: true,
  everywhere: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set: the languages of queries follow each other */
export const at = 133;
/* the system tools of the IDE it reaches (src/core/loader/system.ts) */
export const needs = [
  { tool: 'ide-shell', range: '>=0.0.1 <1.0.0' },
  { tool: 'library-designers', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-collaboration', range: '>=0.0.1 <1.0.0' },
  { tool: 'collaborate', range: '>=0.0.1 <1.0.0', optional: true },
] as const satisfies readonly ToolNeed[];

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'data',
  about: 'Write a SPARQL query of linked data, checked as you type.',
  keywords: ['SPARQL', 'RDF', 'linked data', 'knowledge graph', 'ontology', 'triples', 'query', 'Wikidata'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared), its form on disk, what a new item starts with and what it brings the New Project wizard taken from its disk/ folder: gathered by tools.mjs. */
export const tool = { kind, at, needs, runsOn, discovery } satisfies ToolShared;
