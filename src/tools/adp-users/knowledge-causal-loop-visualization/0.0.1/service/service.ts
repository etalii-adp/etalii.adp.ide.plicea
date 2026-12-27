/* What the tool says of itself to the service (src/core/platform/service/statement.ts, ToolService): saving the
   visualization of a diagram, for the agent. */
import type { ToolService } from '../../../../../core/platform/service/statement';
import { calls } from './calls/calls';

export const tool = { calls } satisfies ToolService;
