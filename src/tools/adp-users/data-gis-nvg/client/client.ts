/* What the tool says of itself to the pages (src/tools/_client/statement.ts, ToolClient): gathered by tools.mjs. */
import type { ToolClient } from '../../../_client/statement';
import { settings } from './symbol-set';
import { view, shows } from './view';

export const tool = { view, shows, settings } satisfies ToolClient;
