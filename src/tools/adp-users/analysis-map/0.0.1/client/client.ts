/* What the tool says of itself to the pages (src/core/client/contract/statement.ts, ToolClient): gathered by tools.mjs. */
import type { ToolClient } from '../../../../../core/client/contract/statement';
import { shows, kept } from './view';
import { properties } from './edit-of';
import { view } from './view.tsx';

export const tool = { view, shows, kept, properties } satisfies ToolClient;
