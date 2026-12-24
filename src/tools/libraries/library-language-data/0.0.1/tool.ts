/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared): gathered by tools.mjs. The data
   languages are what the language tools of files that hold data share (etalii.adp spec 126, research R4): a JSON or a
   YAML text is checked against a JSON Schema, what a place may hold is offered, and what a key is for is described.
   All of it is work of its worker (worker/worker.ts), so that typing and the storage never wait for it; the language
   tools that use it say which schema a file has. It knows no file of its own and has no kind: it cannot be placed in the
   hierarchy (etalii.adp spec 113, FR-007). */
import type { ToolDiscovery, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

/* the tools it depends on (src/core/platform/kind.ts, ToolNeed): none */
export const needs = [] as const satisfies readonly ToolNeed[];

/* what Settings > Tools call it */
export const label = 'Data languages library';

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'parts',
  about: 'What checks JSON and YAML files against a schema, and offers what a place may hold.',
  keywords: ['library', 'JSON', 'YAML', 'JSON Schema', 'language service', 'completion'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

export const tool = { needs, label, runsOn, discovery } satisfies ToolShared;
