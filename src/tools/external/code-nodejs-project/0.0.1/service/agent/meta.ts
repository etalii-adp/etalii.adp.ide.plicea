/* What each function of the Node.js project's agent statement tells the agent beside its name, description and
   parameters (src/core/platform/service/agent.ts, AgentFunctionMeta): its title, what calling it does, and when to use
   it, as library-nodejs tells them of the functions it shares with the Node.js solution. */
import type { AgentFunctionMeta } from '../../../../../../core/platform/service/agent';
import { packageMeta } from '../../../../../libraries/library-nodejs/0.0.1/public';

export const meta: Readonly<Record<string, AgentFunctionMeta>> = { ...packageMeta };
