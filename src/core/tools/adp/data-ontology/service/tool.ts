/* What the tool says of itself to the service (src/core/tools/service/statement.ts, ToolService): gathered by tools.mjs. */
import type { ToolService } from '../../../service/statement';
import { form as inside } from './inside/tools-inside';

export const tool = { inside } satisfies ToolService;
