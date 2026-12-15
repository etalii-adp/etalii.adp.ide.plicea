/* What each function of the Claude project item's agent statement tells the agent beside its name, description and
   parameters (src/tools/_service/agent.ts, AgentFunctionMeta): its title, what calling it does, and examples. */
import type { AgentFunctionMeta } from '../../../../_service/agent';

export const meta: Readonly<Record<string, AgentFunctionMeta>> = {
  choose_project: {
    title: 'Choose the Claude project',
    effect: { does: 'changes' },
    when: 'Use it when the person names the Claude project the item is to show.',
    examples: [{ project: 'agent_011CQ9xyz', name: 'Quarterly planning' }],
  },
  clear_project: { title: 'Clear the Claude project', effect: { does: 'changes' } },
};
