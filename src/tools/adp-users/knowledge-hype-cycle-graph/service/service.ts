/* What the tool says of itself to the service (src/tools/_service/statement.ts, ToolService): gathered by tools.mjs. */
import type { ToolService } from '../../../_service/statement';
import { checks } from './checks/checks';
import { items } from './items/items';

export const tool = { checks, items } satisfies ToolService;
