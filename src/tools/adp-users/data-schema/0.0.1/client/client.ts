/* What the tool says of itself to the pages (src/core/client/contract/statement.ts, ToolClient): gathered by tools.mjs. */
import type { ToolClient } from '../../../../../core/client/contract/statement';
import { view, thumb, shows, ownText } from './view';

export const tool = { view, shows, ownText, thumb } satisfies ToolClient;
