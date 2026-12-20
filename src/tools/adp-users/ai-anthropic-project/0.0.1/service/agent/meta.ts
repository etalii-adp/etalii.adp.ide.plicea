/* What each function of the Claude project item's agent statement tells the agent beside its name, description and
   parameters (src/core/platform/service/agent.ts, AgentFunctionMeta): its title, what calling it does, and examples. */
import type { AgentFunctionMeta } from '../../../../../../core/platform/service/agent';

export const meta: Readonly<Record<string, AgentFunctionMeta>> = {
  choose_project: {
    title: 'Choose the Claude project',
    effect: { does: 'changes' },
    when: 'Use it when the person names the Claude project the item is to show.',
    examples: [{ project: 'agent_011CQ9xyz', name: 'Quarterly planning' }],
  },
  clear_project: { title: 'Clear the Claude project', effect: { does: 'changes' } },
  list_threads: {
    title: 'List the threads of the Claude project',
    effect: { does: 'reads' },
    when: 'Use it to see which threads the project has, or which are still at work.',
    examples: [{ state: 'running' }, { limit: 10 }],
  },
  read_thread: {
    title: 'Read a thread of the Claude project',
    effect: { does: 'reads' },
    when: 'Use it to read what was said in a thread, by its id from list_threads.',
    examples: [{ thread: '0b1c2d3e-aaaa-bbbb-cccc-1234567890ab', last: 10 }],
  },
};
