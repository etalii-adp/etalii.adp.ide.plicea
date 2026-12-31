/* What the test note says of itself to the service (src/core/platform/service/statement.ts, ToolService). */
import type { ToolService } from '../../../../../../src/core/platform/service/statement';
import { form as collaborate } from './collaborate/collaborate';
import { calls } from './calls/calls';

export const tool = { collaborate, calls } satisfies ToolService;
