/* What the tool says of itself to the pages (src/core/tools/client/statement.ts, ToolClient): gathered by tools.mjs. */
import type { ToolClient } from '../../../client/statement';
import { view, shows, settings } from './tools-view';

export const tool = { view, shows, settings } satisfies ToolClient;
