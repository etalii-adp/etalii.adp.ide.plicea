/* What the tool says of itself to the service (src/core/tools/service/statement.ts, ToolService): gathered by tools.mjs. */
import type { ToolService } from '../../../service/statement';
import { form as collaborate } from './collaborate/tools-collaborate';

export const tool = { collaborate } satisfies ToolService;
