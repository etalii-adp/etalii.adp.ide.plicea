/* What the tool says of itself to both sides (src/tools/kind.ts, ToolShared): gathered by tools.mjs. Git storage
   answers the Git service of the storage contract, which the IDE's Git and Commit tool windows (ide-git, ide-commit) show (etalii.adp spec 113, C1). It has no
   kind: it cannot be placed in the hierarchy (FR-007, FR-009). */
import type { ToolNeed, ToolShared } from '../../kind';

/* the tools it depends on (src/tools/kind.ts, ToolNeed): the IDE's git, its hierarchy and its files
   (etalii.adp spec 116, part E) */
export const needs = [
  { tool: 'ide-git', min: '0.0.1', max: '1.0.0' },
  { tool: 'ide-hierarchy', min: '0.0.1', max: '1.0.0' },
  { tool: 'ide-io', min: '0.0.1', max: '1.0.0' },
] as const satisfies readonly ToolNeed[];

export const tool = { needs } satisfies ToolShared;
