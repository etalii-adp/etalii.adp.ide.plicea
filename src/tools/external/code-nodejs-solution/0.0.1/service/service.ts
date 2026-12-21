/* What the tool says of itself to the service (src/core/platform/service/statement.ts, ToolService): gathered by tools.mjs. */
import type { ToolService } from '../../../../../core/platform/service/statement';
import { nodeCalls } from '../../../../libraries/library-nodejs/0.0.1/public';
import { tool as declared } from '../tool';
import { form as collaborate } from './collaborate/collaborate';
import { checks } from './checks/checks';
import { agent } from './agent/agent';

/* installing, building and testing the solution and running a script of it or of its packages with Node.js, as its
   page asks */
const calls = nodeCalls(declared, { solution: true });

export const tool = { collaborate, checks, agent, calls } satisfies ToolService;
