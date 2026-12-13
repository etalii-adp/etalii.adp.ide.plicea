/* What the tool says of itself to both sides (src/tools/kind.ts, ToolShared): gathered by tools.mjs. Collaboration
   hosts and joins the sharing of a document (spec 102) and holds the helpers a tool says how its document is shared
   with (etalii.adp spec 113, C4). It has no kind: it cannot be placed in the hierarchy (FR-007, FR-017). */
import type { ToolNeed, ToolShared } from '../../kind';

/* the tools it depends on (src/tools/kind.ts, ToolNeed): the sharing engine is the IDE's collaboration's
   (etalii.adp spec 116, part C) */
export const needs = [
  { tool: 'ide-collaboration', min: '0.0.1', max: '1.0.0' },
  { tool: 'ide-hierarchy', min: '0.0.1', max: '1.0.0' },
] as const satisfies readonly ToolNeed[];

export const tool = { needs } satisfies ToolShared;
