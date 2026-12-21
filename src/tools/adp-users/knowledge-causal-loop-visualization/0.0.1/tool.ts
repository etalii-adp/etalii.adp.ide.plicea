/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared): gathered by tools.mjs. It has no kind of
   its own: it adds the way Visualize to the causal loop diagram (client/client.ts), which it is made of, and it goes
   with it. */
import type { ToolShared, ToolNeed } from '../../../../core/platform/kind';

export const needs = [
  { tool: 'knowledge-causal-loop', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-shell', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-hierarchy', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-problems', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-symbols', range: '>=0.0.1 <1.0.0' },
] as const satisfies readonly ToolNeed[];

/* what Settings > Tools call it */
export const label = 'Causal loop visualization';

export const tool = { needs, label } satisfies ToolShared;
