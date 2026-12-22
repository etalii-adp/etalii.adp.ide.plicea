/* What the tool says of itself to the service (src/core/platform/service/statement.ts, ToolService): gathered by tools.mjs. */
import type { ToolService } from '../../../../../core/platform/service/statement';
import { pythonCalls } from '../../../../libraries/library-python/0.0.1/public';
import { tool as declared } from '../tool';
import { form as collaborate } from './collaborate/collaborate';
import { checks } from './checks/checks';
import { agent } from './agent/agent';

/* installing, compiling, testing, running and debugging the solution with Python, as its page and the agent ask */
const calls = pythonCalls(declared, { solution: true });

export const tool = { collaborate, checks, agent, calls } satisfies ToolService;
