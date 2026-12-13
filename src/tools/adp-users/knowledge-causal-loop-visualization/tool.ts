/* What the tool says of itself to both sides (src/tools/kind.ts, ToolShared): gathered by tools.mjs. It has no kind of
   its own: it adds the way Visualize to the causal loop diagram (client/client.ts), which it is made of, and it goes
   with it. */
import type { ToolShared } from '../../kind';

export const needs = ['knowledge-causal-loop', 'ide-shell', 'ide-hierarchy', 'ide-problems', 'ide-symbols'];

export const tool = { needs } satisfies ToolShared;
