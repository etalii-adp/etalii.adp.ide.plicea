/* What the tool says of itself to the service (src/core/platform/service/statement.ts, ToolService). */
import type { ToolService } from '../../../../../core/platform/service/statement';
import { calls } from './calls/calls';

export const tool = { calls } satisfies ToolService;
