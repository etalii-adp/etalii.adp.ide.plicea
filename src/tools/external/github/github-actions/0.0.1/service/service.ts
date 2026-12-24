/* What the tool says of itself to the service (src/core/platform/service/statement.ts, ToolService): gathered by tools.mjs. */
import type { ToolService } from '../../../../../../core/platform/service/statement';
import { form as collaborate } from './collaborate/collaborate';
import { agent } from './agent/agent';
import { checks } from './checks/checks';
import { items } from './items/items';

export const tool = { collaborate, agent, checks, items } satisfies ToolService;
