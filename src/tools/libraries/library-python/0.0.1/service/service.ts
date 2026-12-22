/* What the tool says of itself to the service (src/core/platform/service/statement.ts, ToolService): gathered by tools.mjs.
   It answers what its settings come to on the computer the program runs on, as which Python it is. */
import type { ToolService } from '../../../../../core/platform/service/statement';
import { found } from '../settings';

export const tool = { found } satisfies ToolService;
