/* What the tool says of itself to the pages (src/core/platform/client/statement.ts, ToolClient): gathered by tools.mjs. */
import type { ToolClient } from '../../../../../core/platform/client/statement';
import { shows } from './view';
import { view } from './view.tsx';
import { properties } from './properties';

export const tool = { view, shows, properties } satisfies ToolClient;
