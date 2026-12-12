/* What the test note says of itself to the service (src/tools/_service/statement.ts, ToolService). */
import type { ToolService } from '../../../../../src/tools/_service/statement';
import { form as collaborate } from './collaborate/collaborate';

export const tool = { collaborate } satisfies ToolService;
