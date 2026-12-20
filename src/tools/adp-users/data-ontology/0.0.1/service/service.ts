/* What the tool says of itself to the service (src/core/platform/service/statement.ts, ToolService): gathered by tools.mjs. */
import type { ToolService } from '../../../../../core/platform/service/statement';
import { form as inside } from './inside/inside';

export const tool = { inside } satisfies ToolService;
