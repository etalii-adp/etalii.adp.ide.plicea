/* What the tool says of itself to both sides (src/tools/kind.ts, ToolShared): gathered by tools.mjs. Graph query is what
   the tools of a knowledge graph share: the graph, its query language and grammar, its layout and its drawing. It has
   no kind: it cannot be placed in the hierarchy (etalii.adp spec 113, FR-007). The tools that use it depend on it as on
   any tool, and take its public faces from the version of it that runs (src/tools/loaded.ts, lendFaces). */
import type { ToolNeed, ToolShared } from '../../kind';

/* the tools it depends on (src/tools/kind.ts, ToolNeed): none */
export const needs = [] as const satisfies readonly ToolNeed[];

export const tool = { needs } satisfies ToolShared;
