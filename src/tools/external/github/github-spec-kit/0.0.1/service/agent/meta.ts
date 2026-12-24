/* What each function of the Spec Kit's agent statement tells the agent beside its name, description and parameters
   (src/core/platform/service/agent.ts, AgentFunctionMeta): its title, what calling it does, and when to use it. */
import type { AgentFunctionMeta } from '../../../../../../../core/platform/service/agent';

export const meta: Readonly<Record<string, AgentFunctionMeta>> = {
  list_features: { title: 'List the features of a Spec Kit project', effect: { does: 'reads' } },
  read_feature: {
    title: 'Read a document of a Spec Kit feature',
    effect: { does: 'reads' },
    examples: [{ feature: '012', document: 'spec.md' }, { document: 'constitution.md' }],
  },
  list_tasks: {
    title: 'List the tasks of a Spec Kit feature',
    effect: { does: 'reads' },
    examples: [{ feature: '012', open: true }],
  },
};
