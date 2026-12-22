/* What each function of the Python project's agent statement tells the agent beside its name, description and parameters
   (src/core/platform/service/agent.ts, AgentFunctionMeta): its title, what calling it does, and when to use it, all of
   them library-python's. */
import type { AgentFunctionMeta } from '../../../../../../core/platform/service/agent';
import { projectMeta } from '../../../../../libraries/library-python/0.0.1/public';

export const meta: Readonly<Record<string, AgentFunctionMeta>> = projectMeta;
