/* What the test note says of itself to the service (src/core/tools/service/statement.ts, ToolService). */
import type { ToolService } from '../../../../../src/core/tools/service/statement';
import { form as collaborate } from './collaborate/tools-collaborate';

export const tool = { collaborate } satisfies ToolService;
