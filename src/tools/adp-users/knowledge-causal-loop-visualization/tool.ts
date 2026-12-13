/* What the tool says of itself to both sides (src/tools/kind.ts, ToolShared): gathered by tools.mjs. It has no kind of
   its own: it adds the way Visualize to the causal loop diagram (client/client.ts), which it is made of, and it goes
   with it. */
import type { ToolShared, ToolNeed } from '../../kind';

export const needs = [
  { tool: 'knowledge-causal-loop', min: '0.0.1', max: '1.0.0' },
  { tool: 'ide-shell', min: '0.0.1', max: '1.0.0' },
  { tool: 'ide-hierarchy', min: '0.0.1', max: '1.0.0' },
  { tool: 'ide-problems', min: '0.0.1', max: '1.0.0' },
  { tool: 'ide-symbols', min: '0.0.1', max: '1.0.0' },
] as const satisfies readonly ToolNeed[];

export const tool = { needs } satisfies ToolShared;
