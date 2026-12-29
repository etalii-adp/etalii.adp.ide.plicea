/* What the tool says of itself to the service (src/core/platform/service/statement.ts, ToolService): gathered by tools.mjs. */
import type { ToolService } from '../../../../../core/platform/service/statement';
import { checks } from './checks/checks';
import { form as collaborate } from './collaborate/collaborate';
import { agent } from './agent/agent';

export const tool = { checks, collaborate, agent } satisfies ToolService;
