/* What each function of the hype cycle graph's agent statement tells the agent beside its name, description and parameters
   (src/core/platform/service/agent.ts, AgentFunctionMeta): its title, what calling it does, and when to use it. */
import type { AgentFunctionMeta } from '../../../../../../core/platform/service/agent';

export const meta: Readonly<Record<string, AgentFunctionMeta>> = {
  add_trends: {
    title: 'Add trends to a hype cycle graph',
    effect: { does: 'adds' },
    examples: [{ trends: [{ name: 'Smart meters', start: '2012-01', stop: '2024-12', phases: 4, tags: ['grid'] }] }],
  },
  change_trend: { title: 'Change a trend of a hype cycle graph', effect: { does: 'changes' } },
  remove_trend: { title: 'Remove a trend from a hype cycle graph', effect: { does: 'removes' } },
  add_trigger: { title: 'Add a trigger to a hype cycle graph', effect: { does: 'adds' } },
  change_trigger: { title: 'Change a trigger of a hype cycle graph', effect: { does: 'changes' } },
  remove_trigger: { title: 'Remove a trigger from a hype cycle graph', effect: { does: 'removes' } },
  add_influences: {
    title: 'Add influences to a hype cycle graph',
    effect: { does: 'adds' },
    examples: [{ influences: [{ from: 'Smart meters', to: 'Dynamic tariffs' }] }],
  },
  remove_influence: { title: 'Remove an influence from a hype cycle graph', effect: { does: 'removes' } },
};
