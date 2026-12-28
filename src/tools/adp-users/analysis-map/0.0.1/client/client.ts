/* What the tool says of itself to the pages (src/core/client/contract/statement.ts, ToolClient): gathered by tools.mjs. */
import type { ToolClient } from '../../../../../core/client/contract/statement';
import { properties } from './edit-of';
import { view, shows, kept } from './view';

export const tool = { view, shows, kept, properties } satisfies ToolClient;
