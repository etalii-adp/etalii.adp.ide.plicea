/* What the tool says of itself to the pages (src/tools/client/statement.ts, ToolClient): gathered by tools.mjs. */
import type { ToolClient } from '../../../client/statement';
import { view, shows } from './view';
import { properties } from './properties';

export const tool = { view, shows, properties } satisfies ToolClient;
