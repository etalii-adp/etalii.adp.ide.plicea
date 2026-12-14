/* What the tool says of itself to the pages (src/tools/_client/statement.ts, ToolClient): gathered by tools.mjs. */
import type { ToolClient } from '../../../_client/statement';
import { view, shows, settings, properties } from './view';

export const tool = { view, shows, settings, properties } satisfies ToolClient;
