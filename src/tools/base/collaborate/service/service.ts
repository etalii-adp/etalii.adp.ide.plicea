/* What the tool says of itself to the service (src/tools/service/statement.ts, ToolService): gathered by tools.mjs. It
   shares the levels of the hierarchy (structure.ts). */
import type { ToolService } from '../../../service/statement';
import { LEVELS as collaborate } from './structure';

export const tool = { collaborate } satisfies ToolService;
