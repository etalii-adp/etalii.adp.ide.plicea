/* What the tool says of itself to the pages (src/core/tools/client/statement.ts, ToolClient): gathered by tools.mjs. */
import type { ToolClient } from '../../../client/statement';
import { view, shows } from './tools-view';
import { properties } from './tools-properties';

export const tool = { view, shows, properties } satisfies ToolClient;
