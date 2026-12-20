/* What the tool says of itself to the pages (src/core/platform/client/statement.ts, ToolClient): gathered by tools.mjs. */
import type { ToolClient } from '../../../../../core/platform/client/statement';
import { view } from './view.tsx';

/* a level names its table alone: it shows as that and as Text */
export const tool = { view, shows: [] } satisfies ToolClient;
