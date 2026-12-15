/* What the tool says of itself to the service (src/tools/_service/statement.ts, ToolService): gathered by tools.mjs. */
import type { ToolService } from '../../../_service/statement';
import { form as collaborate } from './collaborate/collaborate';
import { checks } from './checks/checks';

export const tool = { collaborate, checks } satisfies ToolService;
