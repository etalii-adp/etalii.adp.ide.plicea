/* What the tool says of itself to the pages (src/tools/client/statement.ts, ToolClient): gathered by tools.mjs. */
import type { ToolClient } from '../../../client/statement';
import { view, shows, settings, properties } from './view';

export const tool = { view, shows, settings, properties } satisfies ToolClient;
