/* What the tool says of itself to the pages (src/core/tools/client/statement.ts, ToolClient): gathered by tools.mjs. */
import type { ToolClient } from '../../../client/statement';
import { view, shows, textFile, thumb } from './tools-view';

export const tool = { view, shows, textFile, thumb } satisfies ToolClient;
