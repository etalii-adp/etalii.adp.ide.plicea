/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared): gathered by tools.mjs. The PDF reader is
   what a tool reads a PDF file with: PDF.js (pdfjs-dist, Apache-2.0), which draws its pages and reads their text, and
   the words of each page as lines, paragraphs and sentences, which PDF itself knows nothing of (text.ts). It has no
   kind: it cannot be placed in the hierarchy (etalii.adp spec 113, FR-007). The tools that use it depend on it as on any
   tool, and take its public faces from the version of it that runs (src/core/loader/loaded.ts, lendFaces). */
import type { ToolDiscovery, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

/* the tools it depends on (src/core/platform/kind.ts, ToolNeed): none */
export const needs = [] as const satisfies readonly ToolNeed[];

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'parts',
  about: 'What shows the pages and the text of a PDF file.',
  keywords: ['library', 'PDF', 'reading'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

/* what Settings > Tools call it */
export const label = 'PDF reader library';

export const tool = { needs, label, runsOn, discovery } satisfies ToolShared;
