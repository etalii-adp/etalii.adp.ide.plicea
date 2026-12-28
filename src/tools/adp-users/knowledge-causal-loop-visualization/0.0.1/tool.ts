/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared): gathered by tools.mjs. It has no kind of
   its own: it adds the way Visualize to the causal loop diagram (client/client.ts), which it is made of, and it goes
   with it. The agent saves the same page beside a diagram (service/). */
import type { ToolDiscovery, ToolNamed, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

export const needs = [
  { tool: 'knowledge-causal-loop', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-shell', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-hierarchy', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-problems', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-symbols', range: '>=0.0.1 <1.0.0' },
] as const satisfies readonly ToolNeed[];

/* what Settings > Tools call it, what its function of the agent begins with, and the kind it works on */
export const label = 'Causal loop visualization';
export const named = {
  name: 'knowledge-causal-loop-visualization',
  formerly: ['causalloopvisualization'],
  says: 'causalloopvisualization',
  label,
  answers: ['adp/knowledge-causal-loop'],
} as const satisfies ToolNamed;

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'think',
  about: 'Animate a causal loop diagram, to see its loops and bottlenecks at work.',
  keywords: ['systems thinking', 'simulation', 'animation', 'feedback', 'bottleneck', 'flow'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

export const tool = { needs, label, named, runsOn, discovery } satisfies ToolShared;
