/* What each function of the Python solution's agent statement tells the agent beside its name, description and parameters
   (src/core/platform/service/agent.ts, AgentFunctionMeta): its title, what calling it does, and when to use it; those of
   its dependencies are library-python's. */
import type { AgentFunctionMeta } from '../../../../../../core/platform/service/agent';
import { projectMeta } from '../../../../../libraries/library-python/0.0.1/public';

export const meta: Readonly<Record<string, AgentFunctionMeta>> = {
  add_member: {
    title: 'Add a project to a Python solution',
    effect: { does: 'adds' },
    when: 'Use it for a project in a folder its members do not take yet; packages/* takes every folder in packages.',
    examples: [{ folder: 'packages/atlas-readings' }],
  },
  remove_member: { title: 'Take a project out of a Python solution', effect: { does: 'removes' } },
  set_dependency: projectMeta.set_dependency,
  move_dependency: projectMeta.move_dependency,
  remove_dependency: projectMeta.remove_dependency,
};
