/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared): gathered by tools.mjs. PDF is what a tool
   makes a printable file of its drawings with: every page an SVG drawing of a given size in millimetres, written as
   vectors into one PDF by jsPDF (MIT) and svg2pdf.js (MIT), loaded the first time a page asks (etalii.adp spec 120,
   FR-058, research R2). It knows no format of its own and has no kind: it cannot be placed in the hierarchy (etalii.adp
   spec 113, FR-007). The tools that use it depend on it as on any tool, and take its public face from the version of it
   that runs (src/core/loader/loaded.ts, lendFaces). */
import type { ToolDiscovery, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

/* the tools it depends on (src/core/platform/kind.ts, ToolNeed): none */
export const needs = [] as const satisfies readonly ToolNeed[];

/* what Settings > Tools call it */
export const label = 'PDF library';

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'parts',
  about: 'What turns a drawing into a PDF you can print.',
  keywords: ['library', 'PDF', 'print', 'export'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

export const tool = { needs, label, runsOn, discovery } satisfies ToolShared;
