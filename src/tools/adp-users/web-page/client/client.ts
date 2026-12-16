/* What the tool says of itself to the pages (src/core/platform/client/statement.ts, ToolClient): gathered by tools.mjs. */
import type { ToolClient } from '../../../../core/platform/client/statement';
import { view, shows, textFile, thumb } from './view';

export const tool = { view, shows, textFile, thumb } satisfies ToolClient;
