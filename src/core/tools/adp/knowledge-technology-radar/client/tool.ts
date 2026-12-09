/* What the tool says of itself to the pages (src/core/tools/client/statement.ts, ToolClient): gathered by tools.mjs. */
import type { ToolClient } from '../../../client/statement';
import { view, shows, thumb } from './tools-view';

export const tool = { view, shows, thumb } satisfies ToolClient;
