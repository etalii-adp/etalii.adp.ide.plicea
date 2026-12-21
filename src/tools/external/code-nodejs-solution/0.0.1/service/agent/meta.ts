/* What each function of the Node.js solution's agent statement tells the agent beside its name, description and
   parameters (src/core/platform/service/agent.ts, AgentFunctionMeta): its title, what calling it does, and when to use
   it; those of its package, scripts and dependencies are library-nodejs's, which the Node.js project tells the same. */
import type { AgentFunctionMeta } from '../../../../../../core/platform/service/agent';
import { packageMeta } from '../../../../../libraries/library-nodejs/0.0.1/public';

export const meta: Readonly<Record<string, AgentFunctionMeta>> = {
  add_workspace: {
    title: 'Add a workspace to a Node.js solution',
    effect: { does: 'adds' },
    when: 'Use it for a package in a folder its workspaces do not take yet; packages/* takes every folder in packages.',
    examples: [{ workspace: 'packages/outage-library' }],
  },
  remove_workspace: { title: 'Remove a workspace from a Node.js solution', effect: { does: 'removes' } },
  ...packageMeta,
};
