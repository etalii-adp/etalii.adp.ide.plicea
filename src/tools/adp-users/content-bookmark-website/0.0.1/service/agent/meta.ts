/* What each function of the website bookmark's agent statement tells the agent beside its name, description and
   parameters (src/core/platform/service/agent.ts, AgentFunctionMeta): its title, what calling it does, when to use it,
   and examples. */
import type { AgentFunctionMeta } from '../../../../../../core/platform/service/agent';

export const meta: Readonly<Record<string, AgentFunctionMeta>> = {
  set_url: {
    title: 'Set the address of the website bookmark',
    effect: { does: 'changes' },
    when: 'Use it when the person names the website the bookmark is to show.',
    examples: [{ url: 'https://en.wikipedia.org/wiki/Smart_grid' }],
  },
  clear_url: {
    title: 'Clear the address of the website bookmark',
    effect: { does: 'changes' },
    when: 'Use it when the bookmark is to show no website until another address is entered.',
  },
};
