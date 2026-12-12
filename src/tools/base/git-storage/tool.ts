/* What the tool says of itself to both sides (src/tools/kind.ts, ToolShared): gathered by tools.mjs. Git storage
   answers the Git service of the storage contract, which the IDE's Git and Commit tool windows (ide-git, ide-commit) show (etalii.adp spec 113, C1). It has no
   kind: it cannot be placed in the hierarchy (FR-007, FR-009). */
import type { ToolShared } from '../../kind';

export const tool = {} satisfies ToolShared;
