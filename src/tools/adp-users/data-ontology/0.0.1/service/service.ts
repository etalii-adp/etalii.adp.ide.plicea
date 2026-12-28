/* What the tool says of itself to the service (src/core/platform/service/statement.ts, ToolService): gathered by tools.mjs. */
import type { ToolService } from '../../../../../core/platform/service/statement';
import { checks } from './checks/checks';
import { form as inside } from './inside/inside';

export const tool = { checks, inside } satisfies ToolService;
