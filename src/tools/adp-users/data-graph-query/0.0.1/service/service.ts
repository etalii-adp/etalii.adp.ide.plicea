/* What the tool says of itself to the service (src/core/platform/service/statement.ts, ToolService): gathered by tools.mjs. */
import type { ToolService } from '../../../../../core/platform/service/statement';
import { checks } from './checks/checks';
import { agent } from './agent/agent';

export const tool = { agent, checks } satisfies ToolService;
