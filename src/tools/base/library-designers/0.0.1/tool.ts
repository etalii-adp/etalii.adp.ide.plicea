/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared): gathered by tools.mjs. The generic
   designers are the building blocks a kind opens in where it has no view of its own (etalii.adp spec 110, FR-024):
   the form (form/), the diagram of steps (flow/), the checklist (check/) and the code editor's highlighting (code/),
   each with the shape of its document. It has no kind: it cannot be placed in the hierarchy (etalii.adp spec 113,
   FR-007). It is a system tool, which cannot be taken away, since the page highlights its own text editor with its
   code designer; the tools that open in one depend on it as on any tool. */
import type { ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

/* the tools it depends on (src/core/platform/kind.ts, ToolNeed): its designers draw their icons with the IDE's symbols */
export const needs = [{ tool: 'ide-symbols', range: '>=0.0.1 <1.0.0' }] as const satisfies readonly ToolNeed[];

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

export const tool = {
  system: true,
  needs,
  runsOn,
} satisfies ToolShared;
