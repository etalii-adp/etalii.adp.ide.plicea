/* What the tool says of itself to the pages (src/core/platform/client/statement.ts, ToolClient): gathered by tools.mjs. */
import type { ToolClient } from '../../../../../core/platform/client/statement';
import { shows, textFile } from './view';
import { view, thumb } from './view.tsx';

export const tool = { view, shows, textFile, thumb } satisfies ToolClient;
