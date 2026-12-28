/* What Rubics Cube solver says of itself to the service (src/core/platform/service/statement.ts, ToolService). */
import type { ToolService } from '../../../../../core/platform/service/statement';
import { agent } from './agent/agent';
import { checks } from './checks/checks';
import { form as collaborate } from './collaborate/collaborate';

export const tool = { collaborate, checks, agent } satisfies ToolService;
