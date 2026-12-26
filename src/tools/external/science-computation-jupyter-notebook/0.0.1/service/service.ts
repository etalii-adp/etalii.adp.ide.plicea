/* What the tool says of itself to the service (src/core/platform/service/statement.ts, ToolService): gathered by tools.mjs. */
import type { ToolService } from '../../../../../core/platform/service/statement';
import { form as collaborate } from './collaborate/collaborate';
import { checks } from './checks/checks';
import { agent } from './agent/agent';
import { items } from './items/items';
import { calls } from './calls/calls';

export const tool = { collaborate, checks, agent, items, calls } satisfies ToolService;
