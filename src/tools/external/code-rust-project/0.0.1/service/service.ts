/* What the tool says of itself to the service (src/core/platform/service/statement.ts, ToolService): gathered by tools.mjs. */
import type { ToolService } from '../../../../../core/platform/service/statement';
import { cargoCalls } from '../../../../libraries/library-rust/0.0.1/public';
import { tool as declared } from '../tool';
import { form as collaborate } from './collaborate/collaborate';
import { checks } from './checks/checks';
import { agent } from './agent/agent';

/* building, checking and testing the crate and running a program of it with cargo, as its page asks */
const calls = cargoCalls(declared, { solution: false });

export const tool = { collaborate, checks, agent, calls } satisfies ToolService;
