/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared): gathered by tools.mjs. XSD is what a tool
   that keeps XML checks its files with: W3C XML Schema 1.0, by libxml2 (libxml2-wasm), on the service and in a page
   alike, against the schema files the tool hands it (etalii.adp spec 117, contracts/library-xsd.md). It knows no format
   of its own and has no kind: it cannot be placed in the hierarchy (etalii.adp spec 113, FR-007). The tools that use it
   depend on it as on any tool, and take its public face from the version of it that runs (src/core/loader/loaded.ts,
   lendFaces). */
import type { ToolDiscovery, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

/* the tools it depends on (src/core/platform/kind.ts, ToolNeed): none */
export const needs = [] as const satisfies readonly ToolNeed[];

/* what Settings > Tools call it */
export const label = 'XSD library';

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'parts',
  about: 'What checks XML files against the schema of their format.',
  keywords: ['library', 'XML', 'XSD', 'schema', 'validation'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

export const tool = { needs, label, runsOn, discovery } satisfies ToolShared;
