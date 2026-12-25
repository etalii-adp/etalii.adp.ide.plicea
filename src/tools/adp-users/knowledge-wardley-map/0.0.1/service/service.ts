/* What the tool says of itself to the service (src/core/platform/service/statement.ts, ToolService): gathered by tools.mjs. */
import type { ToolService } from '../../../../../core/platform/service/statement';
import { form as collaborate } from './collaborate/collaborate';
import { checks } from './checks/checks';
import { items } from './items/items';
import { agent } from './agent/agent';

export const tool = { agent, collaborate, checks, items } satisfies ToolService;
