/* What each function of the technology radar's agent statement tells the agent beside its name, description and parameters
   (src/core/platform/service/agent.ts, AgentFunctionMeta): its title, what calling it does, and when to use it. */
import type { AgentFunctionMeta } from '../../../../../../core/platform/service/agent';

export const meta: Readonly<Record<string, AgentFunctionMeta>> = {
  add_trends: {
    title: 'Add trends to a technology radar',
    effect: { does: 'adds' },
    examples: [{ trends: [{ name: 'Solid-state batteries', at: 20, plateau: '5 to 10 years' }] }],
  },
  change_trend: {
    title: 'Change a trend of a technology radar',
    effect: { does: 'changes' },
    when: 'Use it to rename a trend, to move it along the curve, or to say when it reaches the plateau.',
  },
  remove_trend: { title: 'Remove a trend from a technology radar', effect: { does: 'removes' } },
};
