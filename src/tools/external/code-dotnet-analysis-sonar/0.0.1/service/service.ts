/* What the tool says of itself to the service (src/core/platform/service/statement.ts, ToolService): gathered by
   tools.mjs. Its calls are answered for the solutions and projects the analysis was added to. */
import type { ToolService } from '../../../../../core/platform/service/statement';
import { found } from '../settings';
import { calls } from './calls/calls';
import { dispose } from './calls/run';

export const tool = { calls, found, dispose } satisfies ToolService;
