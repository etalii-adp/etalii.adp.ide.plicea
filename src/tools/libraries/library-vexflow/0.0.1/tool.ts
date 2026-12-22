/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared): gathered by tools.mjs. VexFlow is what a
   tool draws music with: the staves, clefs, keys, times, notes, rests, accidentals, dots, stems, beams, tuplets, ties,
   slurs, articulations, dynamics and words of one system of a score, at the places an engraver gives, in the SMuFL font
   Bravura, by VexFlow 5 (vexflow, MIT; Bravura, SIL Open Font Licence 1.1), loaded the first time a page asks (etalii.adp
   spec 120, FR-022, FR-056, research R2). It knows no format of music and has no kind: it cannot be placed in the
   hierarchy (etalii.adp spec 113, FR-007). The tools that use it depend on it as on any tool, and take its public faces
   from the version of it that runs (src/core/loader/loaded.ts, lendFaces). */
import type { ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

/* the tools it depends on (src/core/platform/kind.ts, ToolNeed): none */
export const needs = [] as const satisfies readonly ToolNeed[];

/* what Settings > Tools call it */
export const label = 'VexFlow library';

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

export const tool = { needs, label, runsOn } satisfies ToolShared;
