/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared): gathered by tools.mjs. The query
   languages are what the language tools of SQL, GraphQL, SPARQL, Cypher, KQL and PromQL share (Peter, 2026-12-26): how
   such a tool says its language to the IDE's part for languages, what its worker is asked, how a query is colored in the
   text editor (client/public.ts), and which file of the project describes the data a query is about. What a language means is each tool's own, in its own worker. It knows
   no file of its own and has no kind: it cannot be placed in the hierarchy (etalii.adp spec 113, FR-007). */
import type { ToolDiscovery, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

/* the IDE's part for languages, which the language of a query is said to, and the schemes a query is colored with */
export const needs = [
  { tool: 'ide-language', range: '>=0.0.1 <1.0.0' },
  { tool: 'library-color-schemes', range: '>=0.0.1 <1.0.0' },
] as const satisfies readonly ToolNeed[];

/* what Settings > Tools call it */
export const label = 'Query languages library';

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'parts',
  about: 'What the languages of data queries share, as finding the schema a query is about.',
  keywords: ['query', 'SQL', 'GraphQL', 'SPARQL', 'Cypher', 'KQL', 'PromQL', 'schema'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

export const tool = { needs, label, runsOn, discovery } satisfies ToolShared;
