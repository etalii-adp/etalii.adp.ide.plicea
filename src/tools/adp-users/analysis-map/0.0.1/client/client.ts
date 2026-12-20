/* What the tool says of itself to the pages (src/core/platform/client/statement.ts, ToolClient): gathered by tools.mjs. */
import type { ToolClient } from '../../../../../core/platform/client/statement';
import { shows, kept, properties } from './view';
import { view } from './view.tsx';

export const tool = { view, shows, kept, properties } satisfies ToolClient;
