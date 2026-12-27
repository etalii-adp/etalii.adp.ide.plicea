/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared): gathered by tools.mjs. The color
   schemes are what the language tools color a text with, as IntelliJ IDEA colors it: the schemes that come with
   IntelliJ IDEA (schemes/), how one is worked out (scheme.ts), its file format (icls.ts), and what the settings panel of a
   language manages its schemes with (client/). It has no kind: it cannot be placed in the hierarchy (etalii.adp spec
   113, FR-007). The language tools depend on it as on any tool, and take its public faces from the version of it that
   runs (src/core/loader/loaded.ts, lendFaces). */
import type { ToolDiscovery, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

/* the tools it depends on (src/core/platform/kind.ts, ToolNeed): its row in the settings is drawn with the tool kit, an .icls file is XML, and a sample shows as the text
   editor shows a text */
export const needs = [
  { tool: 'ide-shell', range: '>=0.0.1 <1.0.0' },
  { tool: 'library-xml', range: '>=0.0.1 <1.0.0' },
  { tool: 'library-designers', range: '>=0.0.1 <1.0.0' },
] as const satisfies readonly ToolNeed[];

/* what Settings > Tools call it */
export const label = 'Color schemes library';

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'parts',
  about: 'The colors of the languages in the text editor, and their IntelliJ IDEA color schemes (.icls).',
  keywords: ['library', 'color scheme', 'colors', 'syntax highlighting', 'IntelliJ IDEA', 'icls', 'Darcula'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

export const tool = { needs, label, runsOn, discovery } satisfies ToolShared;
