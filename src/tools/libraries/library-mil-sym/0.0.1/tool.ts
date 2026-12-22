/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared): gathered by tools.mjs. Mil-sym is what a
   tool draws military symbols with: the icons and tactical graphics of MIL-STD-2525D and E and of APP-6D (and the
   icons of APP-6E), and the letter codes of APP-6B and MIL-STD-2525B and C as the APP-6D symbols they are (legacy/), by
   mil-sym-ts (@armyc2.c5isr.renderer/mil-sym-ts-web, Apache-2.0), loaded the first time a page
   asks for a symbol (etalii.adp spec 117, FR-020 to FR-026, contracts/library-mil-sym.md). It has no kind: it cannot be
   placed in the hierarchy (etalii.adp spec 113, FR-007). The tools that use it depend on it as on any tool, and take its
   public faces from the version of it that runs (src/core/loader/loaded.ts, lendFaces). */
import type { ToolDiscovery, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

/* the tools it depends on (src/core/platform/kind.ts, ToolNeed): a tactical graphic is given as GeoJSON geometry */
export const needs = [{ tool: 'library-geo', range: '>=0.0.1 <1.0.0' }] as const satisfies readonly ToolNeed[];

/* what Settings > Tools call it */
export const label = 'Military symbols library';

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'parts',
  about: 'The military symbols the map tools draw.',
  keywords: ['library', 'military symbols', 'APP-6', 'MIL-STD-2525'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

export const tool = { needs, label, runsOn, discovery } satisfies ToolShared;
