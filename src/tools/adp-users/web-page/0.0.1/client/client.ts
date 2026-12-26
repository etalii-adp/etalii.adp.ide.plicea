/* What the tool says of itself to the pages (src/core/client/contract/statement.ts, ToolClient): gathered by tools.mjs. */
import type { ToolClient } from '../../../../../core/client/contract/statement';
import { shows, textFile } from './view';
import { view, thumb } from './view.tsx';

export const tool = { view, shows, textFile, thumb } satisfies ToolClient;
