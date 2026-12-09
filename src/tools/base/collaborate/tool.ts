/* What the tool says of itself to both sides (src/tools/kind.ts, ToolShared): gathered by tools.mjs. Collaboration
   hosts and joins the sharing of a document (spec 102) and holds the helpers a tool says how its document is shared
   with (etalii.adp spec 113, C4). It has no kind: it cannot be placed in the hierarchy (FR-007, FR-017). */
import type { ToolShared } from '../../kind';

export const tool = {} satisfies ToolShared;
