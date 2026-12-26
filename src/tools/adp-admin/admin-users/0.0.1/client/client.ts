/* What the tool says of itself to the pages (src/core/client/contract/statement.ts, ToolClient): gathered by tools.mjs. */
import type { ToolClient } from '../../../../../core/client/contract/statement';
import { view } from './view.tsx';

/* a level names its table alone: it shows as that and as Text */
export const tool = { view, shows: [] } satisfies ToolClient;
