/* What the tool says of itself to the pages (src/core/platform/client/statement.ts, ToolClient): gathered by tools.mjs. */
import type { ToolClient } from '../../../../../core/platform/client/statement';
import { shows, ownText } from './view';
import { view, thumb } from './view.tsx';

export const tool = { view, shows, ownText, thumb } satisfies ToolClient;
